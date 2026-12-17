// Command server runs the ZENRES auth and identity API.
package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/go-webauthn/webauthn/webauthn"

	"github.com/shadysbasement/zevra/services/auth-api/internal/auth"
	"github.com/shadysbasement/zevra/services/auth-api/internal/httpapi"
	"github.com/shadysbasement/zevra/services/auth-api/internal/pgp"
	"github.com/shadysbasement/zevra/services/auth-api/internal/store"
	"github.com/shadysbasement/zevra/services/internal/platform"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	publicURL := platform.Env("PUBLIC_SITE_URL", "http://localhost:5173")
	appURL := platform.Env("PUBLIC_APP_URL", "http://localhost:5174")

	var users store.Users
	var vaultStore store.Vault
	var mfaStore store.MFA
	var billingStore store.Billing
	var supportDB *store.Postgres
	var pilotRequests store.PilotRequests
	mem := store.NewMemory()
	var kv store.KV = mem
	if dsn := os.Getenv("DATABASE_URL"); dsn != "" && platform.Env("STORE", "postgres") == "postgres" {
		pg, err := store.NewPostgres(ctx, dsn)
		if err != nil {
			slog.Error("postgres", "err", err)
			os.Exit(1)
		}
		users, vaultStore, supportDB, mfaStore, billingStore = pg, pg, pg, pg, pg
		if pilotRequests, err = store.NewPostgresPilotRequests(ctx, pg); err != nil {
			slog.Error("pilot requests unavailable", "err", err)
		}
		// Serverless instances don't share memory, so OAuth and passkey state must live in Postgres.
		if pkv, err := store.NewPostgresKV(ctx, pg); err == nil {
			kv = pkv
		} else {
			slog.Error("auth kv unavailable, falling back to memory (OAuth and passkeys may fail across instances)", "err", err)
		}
	} else {
		slog.Warn("STORE=memory — data is ephemeral (development only)")
		users, vaultStore, mfaStore, billingStore = mem, mem, mem, mem
		// Development convenience: preload one admin public key so the hidden vault can be tested locally.
		if f := os.Getenv("ADMIN_DEV_KEY_FILE"); f != "" {
			if raw, err := os.ReadFile(f); err == nil {
				if fpr, k, err := pgp.FingerprintOf(string(raw)); err == nil {
					pub, _ := k.GetArmoredPublicKey()
					_ = mem.InsertAdminKey(ctx, &store.AdminKey{Handle: "zv-dev-admin", Fingerprint: fpr, ArmoredPublicKey: pub, Role: "super_admin", Status: "active"})
					slog.Info("dev admin key loaded", "fingerprint", fpr)
				}
			}
		}
	}

	vault, err := pgp.New(vaultStore, platform.Env("VAULT_DOMAIN", "zenres.example"))
	if err != nil {
		slog.Error("vault", "err", err)
		os.Exit(1)
	}

	rpID := platform.Env("WEBAUTHN_RP_ID", "localhost")
	wa, err := webauthn.New(&webauthn.Config{RPID: rpID, RPDisplayName: "ZENRES", RPOrigins: strings.Split(platform.Env("WEBAUTHN_ORIGINS", publicURL+","+appURL), ",")})
	if err != nil {
		slog.Error("webauthn", "err", err)
		os.Exit(1)
	}

	var mailer auth.Mailer = auth.LogMailer{}
	if key := os.Getenv("RESEND_API_KEY"); key != "" {
		mailer = auth.ResendMailer{APIKey: key, From: platform.Env("MAIL_FROM", "ZENRES <no-reply@zenres.in>")}
	} else if addr := os.Getenv("SMTP_ADDR"); addr != "" {
		mailer = auth.SMTPMailer{Addr: addr, From: platform.Env("SMTP_FROM", "no-reply@zenres.in"), User: os.Getenv("SMTP_USER"), Pass: os.Getenv("SMTP_PASS")}
	} else {
		slog.Warn("no RESEND_API_KEY or SMTP_ADDR — one-time codes are only written to the server log")
	}

	// Authenticator-app secrets are sealed with AES-256-GCM. Generate with: openssl rand -base64 32
	var sealer *auth.Sealer
	if raw := os.Getenv("MFA_ENCRYPTION_KEY"); raw != "" {
		key, err := base64.StdEncoding.DecodeString(raw)
		if err == nil {
			sealer, err = auth.NewSealer(key)
		}
		if err != nil {
			slog.Error("MFA_ENCRYPTION_KEY", "err", err)
			os.Exit(1)
		}
	} else if supportDB == nil {
		k := make([]byte, 32)
		_, _ = rand.Read(k)
		sealer, _ = auth.NewSealer(k)
		slog.Warn("MFA_ENCRYPTION_KEY unset — using an ephemeral key (memory store only)")
	} else {
		slog.Warn("MFA_ENCRYPTION_KEY unset — authenticator-app 2FA disabled; emailed codes still work")
	}

	var pay auth.PaymentProvider
	if id := os.Getenv("RAZORPAY_KEY_ID"); id != "" {
		pay = &auth.Razorpay{KeyID: id, KeySecret: os.Getenv("RAZORPAY_KEY_SECRET"), WebhookSecret: os.Getenv("RAZORPAY_WEBHOOK_SECRET")}
	} else if os.Getenv("BILLING_SANDBOX") == "true" && supportDB == nil {
		pay = &auth.Sandbox{Secret: platform.RandomToken(32)}
		slog.Warn("BILLING_SANDBOX — payments are simulated (memory store only)")
	}

	providers := map[string]auth.IdentityProvider{}
	callback := platform.Env("AUTH_PUBLIC_CALLBACK_BASE", publicURL+"/api/auth/oauth")
	if id := os.Getenv("GOOGLE_CLIENT_ID"); id != "" {
		if g, err := auth.NewGoogle(ctx, id, os.Getenv("GOOGLE_CLIENT_SECRET"), callback+"/google/callback"); err == nil {
			providers["google"] = g
		} else {
			slog.Warn("google oidc disabled", "err", err)
		}
	}
	if id := os.Getenv("APPLE_CLIENT_ID"); id != "" {
		if a, err := auth.NewApple(ctx, id, os.Getenv("APPLE_TEAM_ID"), os.Getenv("APPLE_KEY_ID"), os.Getenv("APPLE_PRIVATE_KEY"), callback+"/apple/callback"); err == nil {
			providers["apple"] = a
		} else {
			slog.Warn("apple oidc disabled", "err", err)
		}
	}
	if os.Getenv("ENABLE_PROTON_OIDC") == "true" {
		providers["proton_oidc"] = auth.ProtonOIDCStub{Enabled: true}
	}

	srv := &httpapi.Server{
		Cfg: httpapi.Config{
			PublicURL:          publicURL,
			AppURL:             appURL,
			CookieDomain:       os.Getenv("COOKIE_DOMAIN"),
			CookieSecure:       platform.Env("COOKIE_SECURE", "true") != "false",
			GateSecret:         os.Getenv("ADMIN_GATE_SECRET"),
			InternalSecret:     os.Getenv("INTERNAL_API_SECRET"),
			LegalApproved:      os.Getenv("ZENRES_LEGAL_APPROVED") == "true",
			TermsVersion:       os.Getenv("ZENRES_LEGAL_TERMS_VERSION"),
			PrivacyVersion:     os.Getenv("ZENRES_LEGAL_PRIVACY_VERSION"),
			SupportNotify:      supportNotificationsEnabled(os.Getenv("SUPPORT_EMAIL_NOTIFICATIONS"), mailer),
			SupportPlanEnforce: os.Getenv("SUPPORT_PLAN_ENTITLEMENTS_ENFORCED") == "true",
			PilotNotifyEmail:   strings.TrimSpace(os.Getenv("PILOT_REQUEST_NOTIFY_EMAIL")),
		},
		MFA: mfaStore, Billing: billingStore, PilotRequests: pilotRequests, Sealer: sealer, Pay: pay,
		Users: users, KV: kv, Vault: vault, Limiter: platform.NewMemLimiter(), Mail: mailer, Providers: providers, WebAuthn: wa, Now: time.Now,
	}
	if supportDB != nil {
		srv.SupportDB = supportDB.DB
	}

	addr := platform.Env("AUTH_API_ADDR", ":8081")
	if port := os.Getenv("PORT"); port != "" {
		addr = ":" + port
	}
	httpSrv := &http.Server{Addr: addr, Handler: srv.Routes(), ReadHeaderTimeout: 5 * time.Second}
	go func() {
		slog.Info("zenres-auth-api listening", "addr", addr)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("listen", "err", err)
			os.Exit(1)
		}
	}()
	<-ctx.Done()
	shut, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = httpSrv.Shutdown(shut)
}

func supportNotificationsEnabled(optIn string, mailer auth.Mailer) bool {
	return optIn == "true" && auth.HasDelivery(mailer)
}
