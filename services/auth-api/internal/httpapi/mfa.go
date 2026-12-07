package httpapi

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/shadysbasement/zevra/services/auth-api/internal/auth"
	"github.com/shadysbasement/zevra/services/auth-api/internal/emails"
	"github.com/shadysbasement/zevra/services/auth-api/internal/store"
	"github.com/shadysbasement/zevra/services/internal/platform"
)

// Second-factor flows:
//
//   signup   → register → 6-digit code emailed (plus a fallback link) → POST /verify-email {challenge, code} → session
//   login    → password ok → challenge → authenticator code (if enrolled) or emailed code → POST /mfa/verify → session
//   settings → /mfa/totp/setup (QR) → /mfa/totp/enable {code} → 10 backup codes shown once
//
// Codes are stored only as SHA-256 hashes bound to their challenge, expire after 10 minutes and allow 5 attempts.

const (
	mfaMaxAttempts   = 5
	mfaEmailMaxSends = 5
	mfaEmailCooldown = 30 * time.Second
	mfaEmailCodeTTL  = 10 * time.Minute
	mfaLoginTTL      = 15 * time.Minute
	mfaVerifyTTL     = 24 * time.Hour
	backupCodeCount  = 10
)

func (s *Server) mfaReady() bool { return s.MFA != nil }

// maskEmail turns ananya.deshpande@company.in into an•••••••••••e@company.in for "we sent a code to …".
func maskEmail(e string) string {
	at := strings.LastIndexByte(e, '@')
	if at < 2 {
		return e
	}
	local := e[:at]
	keep := 2
	if len(local) <= 3 {
		keep = 1
	}
	return local[:keep] + strings.Repeat("•", max(1, len(local)-keep-1)) + local[len(local)-1:] + e[at:]
}

// startChallenge opens a pending second step and returns the opaque token the browser keeps.
func (s *Server) startChallenge(ctx context.Context, u *store.User, purpose string) (string, *store.MFAChallenge, error) {
	tok := platform.RandomToken(32)
	ttl := mfaLoginTTL
	if purpose == "verify_email" {
		ttl = mfaVerifyTTL
	}
	c := &store.MFAChallenge{UserID: u.ID, TokenHash: platform.SHA256(tok), Purpose: purpose, ExpiresAt: s.Now().Add(ttl)}
	if err := s.MFA.CreateMFAChallenge(ctx, c); err != nil {
		return "", nil, err
	}
	return tok, c, nil
}

var errCooldown = errors.New("cooldown")

// sendEmailCode emails a fresh 6-digit code for the challenge (replacing any earlier code).
func (s *Server) sendEmailCode(ctx context.Context, u *store.User, c *store.MFAChallenge, tok string) error {
	if !auth.HasDelivery(s.Mail) {
		return errMailUnavailable
	}
	if c.EmailSends >= mfaEmailMaxSends {
		return errCooldown
	}
	if c.EmailSentAt != nil && s.Now().Sub(*c.EmailSentAt) < mfaEmailCooldown {
		return errCooldown
	}
	code := auth.NewNumericCode(6)
	if err := s.MFA.SetMFAEmailCode(ctx, c.ID, auth.HashCode(tok, code), s.Now()); err != nil {
		return err
	}
	var subject string
	view := emails.View{Code: code, CodeNote: "This code expires in 10 minutes.", Greeting: "Hi " + u.FullName + ","}
	if c.Purpose == "verify_email" {
		subject = code + " is your ZENRES verification code"
		view.Title = "Verify your email"
		view.Preheader = "Your ZENRES verification code expires in 10 minutes."
		view.Lines = []string{"Your ZENRES verification code is below. Enter it on the sign-up screen to verify your email."}
		view.SecurityNote = "If you did not create a ZENRES account, you can ignore this email."
	} else {
		subject = code + " is your ZENRES sign-in code"
		view.Title = "Sign in to ZENRES"
		view.Preheader = "Your one-time sign-in code expires in 10 minutes."
		view.Lines = []string{"Use this one-time code to finish signing in to ZENRES."}
		if line := locationLine(ctx); line != "" {
			view.Lines = append(view.Lines, line)
		}
		view.SecurityNote = "If you didn't request this, change your password and contact support. ZENRES will never ask for this code by phone, chat or email."
	}
	if err := s.sendView(ctx, u.Email, subject, view, nil); err != nil {
		return fmt.Errorf("%w: %v", errMailSend, err)
	}
	return nil
}

// beginSecondFactor is called once the first factor (password, OAuth, magic link) succeeded.
// It returns the JSON the client needs to show the code screen.
func (s *Server) beginSecondFactor(ctx context.Context, u *store.User, forceEmail bool) (map[string]any, error) {
	tok, c, err := s.startChallenge(ctx, u, "login")
	if err != nil {
		return nil, err
	}
	methods := []string{"email"}
	st, _ := s.MFA.MFAFor(ctx, u.ID)
	if st.TOTPEnabled() {
		methods = []string{"totp", "email"}
		if st.BackupRemaining > 0 {
			methods = append(methods, "backup")
		}
	}
	emailed := false
	if methods[0] == "email" || forceEmail {
		if err := s.sendEmailCode(ctx, u, c, tok); err != nil {
			return nil, err
		}
		emailed = true
	}
	return map[string]any{"mfa_required": true, "challenge": tok, "methods": methods, "email_hint": maskEmail(u.Email), "email_sent": emailed}, nil
}

/* ------------------------------------------------------------------ */
/* unauthenticated: finish a challenge                                 */
/* ------------------------------------------------------------------ */

type mfaVerifyIn struct {
	Challenge string `json:"challenge"`
	Method    string `json:"method"` // email | totp | backup
	Code      string `json:"code"`
}

func (s *Server) loadChallenge(w http.ResponseWriter, r *http.Request, tok string) (*store.MFAChallenge, *store.User, bool) {
	if tok == "" {
		platform.Error(w, 400, "invalid_input")
		return nil, nil, false
	}
	c, err := s.MFA.MFAChallengeByHash(r.Context(), platform.SHA256(tok), s.Now())
	switch {
	case errors.Is(err, store.ErrExpired), errors.Is(err, store.ErrConsumed):
		platform.Error(w, 410, "challenge_expired")
		return nil, nil, false
	case err != nil:
		platform.Error(w, 400, "challenge_invalid")
		return nil, nil, false
	}
	if c.Attempts >= mfaMaxAttempts {
		platform.Error(w, 429, "too_many_attempts")
		return nil, nil, false
	}
	u, err := s.Users.UserByID(r.Context(), c.UserID)
	if err != nil {
		s.fail(w, err)
		return nil, nil, false
	}
	return c, u, true
}

// checkCode validates a code of the given method against a challenge. It never consumes the challenge.
func (s *Server) checkCode(ctx context.Context, c *store.MFAChallenge, u *store.User, tok, method, code string) bool {
	switch method {
	case "email":
		if c.EmailCodeHash == nil || c.EmailSentAt == nil || s.Now().Sub(*c.EmailSentAt) > mfaEmailCodeTTL {
			return false
		}
		return subtle.ConstantTimeCompare(c.EmailCodeHash, auth.HashCode(tok, code)) == 1
	case "totp":
		return s.checkTOTP(ctx, u, code)
	case "backup":
		ok, err := s.MFA.UseBackupCode(ctx, u.ID, auth.HashCode(u.ID.String(), code), s.Now())
		return err == nil && ok
	}
	return false
}

func (s *Server) checkTOTP(ctx context.Context, u *store.User, code string) bool {
	if s.Sealer == nil {
		return false
	}
	st, err := s.MFA.MFAFor(ctx, u.ID)
	if err != nil || !st.TOTPEnabled() {
		return false
	}
	secret, err := s.Sealer.Open(st.TOTPSecretEnc)
	if err != nil {
		return false
	}
	step := auth.VerifyTOTP(secret, code, s.Now())
	if step < 0 {
		return false
	}
	fresh, err := s.MFA.AdvanceTOTPStep(ctx, u.ID, step) // a code can be used only once
	return err == nil && fresh
}

func (s *Server) mfaVerify(w http.ResponseWriter, r *http.Request) {
	if !s.mfaReady() {
		platform.Error(w, 503, "mfa_unavailable")
		return
	}
	var in mfaVerifyIn
	if platform.DecodeLoose(r, &in) != nil {
		platform.Error(w, 400, "invalid_input")
		return
	}
	if !s.Limiter.Allow("mfa-ip:"+platform.ClientIP(r), 30, 15*time.Minute) {
		platform.Error(w, 429, "rate_limited")
		return
	}
	c, u, ok := s.loadChallenge(w, r, in.Challenge)
	if !ok {
		return
	}
	if in.Method == "" {
		in.Method = "email"
	}
	if c.Purpose == "verify_email" && in.Method != "email" {
		platform.Error(w, 400, "invalid_method")
		return
	}
	if !s.checkCode(r.Context(), c, u, in.Challenge, in.Method, in.Code) {
		n, _ := s.MFA.BumpMFAAttempt(r.Context(), c.ID)
		platform.JSON(w, 401, map[string]any{"error": "invalid_code", "attempts_left": max(0, mfaMaxAttempts-n)})
		return
	}
	if fresh, err := s.MFA.ConsumeMFAChallenge(r.Context(), c.ID, s.Now()); err != nil || !fresh {
		platform.Error(w, 410, "challenge_expired")
		return
	}
	if c.Purpose == "verify_email" || !u.EmailVerified {
		u.EmailVerified, u.Status = true, "active"
		_ = s.Users.UpdateUser(r.Context(), u)
	}
	if err := s.issueSession(r.Context(), w, r, u); err != nil {
		s.fail(w, err)
		return
	}
	out := map[string]any{"status": "ok", "onboarded": false}
	if _, err := s.Users.OrgForUser(r.Context(), u.ID); err == nil {
		out["onboarded"] = true
	}
	if in.Method == "backup" {
		st, _ := s.MFA.MFAFor(r.Context(), u.ID)
		out["backup_remaining"] = st.BackupRemaining
	}
	platform.JSON(w, 200, out)
}

func (s *Server) mfaResendEmail(w http.ResponseWriter, r *http.Request) {
	if !s.mfaReady() {
		platform.Error(w, 503, "mfa_unavailable")
		return
	}
	var in struct {
		Challenge string `json:"challenge"`
	}
	_ = platform.DecodeLoose(r, &in)
	if !s.Limiter.Allow("mfa-mail:"+platform.ClientIP(r), 10, time.Hour) {
		platform.Error(w, 429, "rate_limited")
		return
	}
	c, u, ok := s.loadChallenge(w, r, in.Challenge)
	if !ok {
		return
	}
	if err := s.sendEmailCode(r.Context(), u, c, in.Challenge); err != nil {
		if errors.Is(err, errCooldown) {
			platform.Error(w, 429, "resend_cooldown")
			return
		}
		s.mailError(w, err)
		return
	}
	platform.JSON(w, 200, map[string]any{"status": "sent", "email_hint": maskEmail(u.Email), "cooldown_seconds": int(mfaEmailCooldown.Seconds())})
}

/* ------------------------------------------------------------------ */
/* authenticated: manage authenticator app + backup codes              */
/* ------------------------------------------------------------------ */

func (s *Server) mfaStatus(w http.ResponseWriter, r *http.Request) {
	u, _, err := s.currentUser(r)
	if err != nil {
		platform.Error(w, 401, "unauthenticated")
		return
	}
	st, err := s.MFA.MFAFor(r.Context(), u.ID)
	if err != nil {
		s.fail(w, err)
		return
	}
	pks, _ := s.Users.PasskeysForUser(r.Context(), u.ID)
	platform.JSON(w, 200, map[string]any{
		"email": u.Email, "email_otp": auth.HasDelivery(s.Mail), "totp_enabled": st.TOTPEnabled(), "totp_enabled_at": st.TOTPEnabledAt,
		"backup_remaining": st.BackupRemaining, "passkeys": len(pks), "totp_available": s.Sealer != nil, "has_password": u.PasswordHash != "",
	})
}

func (s *Server) totpSetup(w http.ResponseWriter, r *http.Request) {
	u, _, err := s.currentUser(r)
	if err != nil {
		platform.Error(w, 401, "unauthenticated")
		return
	}
	if s.Sealer == nil {
		platform.Error(w, 503, "mfa_unavailable")
		return
	}
	secret := auth.NewTOTPSecret()
	if err := s.MFA.SetTOTPPending(r.Context(), u.ID, s.Sealer.Seal(secret)); err != nil {
		s.fail(w, err)
		return
	}
	// Spaced for manual entry: JBSW Y3DP EHPK 3PXP …
	var spaced strings.Builder
	for i, ch := range secret {
		if i > 0 && i%4 == 0 {
			spaced.WriteByte(' ')
		}
		spaced.WriteRune(ch)
	}
	platform.JSON(w, 200, map[string]any{"secret": spaced.String(), "otpauth_uri": auth.TOTPURI("ZENRES", u.Email, secret), "issuer": "ZENRES", "account": u.Email})
}

func (s *Server) issueBackupCodes(ctx context.Context, u *store.User) ([]string, [][]byte) {
	codes := auth.NewBackupCodes(backupCodeCount)
	hashes := make([][]byte, len(codes))
	for i, c := range codes {
		hashes[i] = auth.HashCode(u.ID.String(), c)
	}
	return codes, hashes
}

func (s *Server) totpEnable(w http.ResponseWriter, r *http.Request) {
	u, _, err := s.currentUser(r)
	if err != nil {
		platform.Error(w, 401, "unauthenticated")
		return
	}
	var in struct {
		Code string `json:"code"`
	}
	if platform.DecodeLoose(r, &in) != nil || s.Sealer == nil {
		platform.Error(w, 400, "invalid_input")
		return
	}
	if !s.Limiter.Allow("totp-enable:"+u.ID.String(), 10, 15*time.Minute) {
		platform.Error(w, 429, "rate_limited")
		return
	}
	st, err := s.MFA.MFAFor(r.Context(), u.ID)
	if err != nil || len(st.TOTPPendingEnc) == 0 {
		platform.Error(w, 400, "setup_not_started")
		return
	}
	secret, err := s.Sealer.Open(st.TOTPPendingEnc)
	if err != nil {
		platform.Error(w, 400, "setup_not_started")
		return
	}
	step := auth.VerifyTOTP(secret, in.Code, s.Now())
	if step < 0 {
		platform.Error(w, 401, "invalid_code")
		return
	}
	codes, hashes := s.issueBackupCodes(r.Context(), u)
	if err := s.MFA.EnableTOTP(r.Context(), u.ID, st.TOTPPendingEnc, hashes, s.Now()); err != nil {
		s.fail(w, err)
		return
	}
	_, _ = s.MFA.AdvanceTOTPStep(r.Context(), u.ID, step)
	_ = s.sendView(r.Context(), u.Email, "Two-factor authentication is on", emails.View{
		Title: "Authenticator app enabled", Greeting: "Hi " + u.FullName + ",",
		Lines:        []string{"An authenticator app was connected to your ZENRES account. You can use it as a second step when signing in."},
		SecurityNote: "If this was not you, contact support immediately.",
	}, nil)
	platform.JSON(w, 200, map[string]any{"status": "enabled", "backup_codes": codes})
}

// requireFreshFactor checks a current authenticator or backup code before sensitive changes.
func (s *Server) requireFreshFactor(ctx context.Context, u *store.User, code string) bool {
	if s.checkTOTP(ctx, u, code) {
		return true
	}
	ok, err := s.MFA.UseBackupCode(ctx, u.ID, auth.HashCode(u.ID.String(), code), s.Now())
	return err == nil && ok
}

func (s *Server) totpDisable(w http.ResponseWriter, r *http.Request) {
	u, _, err := s.currentUser(r)
	if err != nil {
		platform.Error(w, 401, "unauthenticated")
		return
	}
	var in struct {
		Code string `json:"code"`
	}
	_ = platform.DecodeLoose(r, &in)
	if !s.Limiter.Allow("totp-disable:"+u.ID.String(), 5, 15*time.Minute) {
		platform.Error(w, 429, "rate_limited")
		return
	}
	if !s.requireFreshFactor(r.Context(), u, in.Code) {
		platform.Error(w, 401, "invalid_code")
		return
	}
	if err := s.MFA.DisableTOTP(r.Context(), u.ID); err != nil {
		s.fail(w, err)
		return
	}
	_ = s.sendView(r.Context(), u.Email, "Two-factor authentication was turned off", emails.View{
		Title: "Authenticator app removed", Greeting: "Hi " + u.FullName + ",",
		Lines:        []string{"The authenticator app was removed from your ZENRES account. From now on, we'll email you a one-time code when you sign in with your password."},
		SecurityNote: "If this was not you, reset your password and contact support.",
	}, nil)
	platform.JSON(w, 200, map[string]string{"status": "disabled"})
}

func (s *Server) backupRegenerate(w http.ResponseWriter, r *http.Request) {
	u, _, err := s.currentUser(r)
	if err != nil {
		platform.Error(w, 401, "unauthenticated")
		return
	}
	var in struct {
		Code string `json:"code"`
	}
	_ = platform.DecodeLoose(r, &in)
	if !s.Limiter.Allow("backup-regen:"+u.ID.String(), 5, 15*time.Minute) {
		platform.Error(w, 429, "rate_limited")
		return
	}
	if !s.checkTOTP(r.Context(), u, in.Code) {
		platform.Error(w, 401, "invalid_code")
		return
	}
	codes, hashes := s.issueBackupCodes(r.Context(), u)
	if err := s.MFA.ReplaceBackupCodes(r.Context(), u.ID, hashes); err != nil {
		s.fail(w, err)
		return
	}
	platform.JSON(w, 200, map[string]any{"backup_codes": codes})
}

// providers tells the sign-in page which buttons can actually work, so unconfigured ones are hidden.
func (s *Server) providersInfo(w http.ResponseWriter, _ *http.Request) {
	out := map[string]any{"google": false, "apple": false, "proton": true, "passkeys": s.WebAuthn != nil, "totp": s.Sealer != nil, "email_delivery": auth.HasDelivery(s.Mail), "billing": s.Pay != nil, "bank_transfer": s.bankTransferAvailable()}
	for name := range s.Providers {
		out[name] = true
	}
	if s.Pay != nil {
		out["billing_provider"] = s.Pay.Name()
	}
	platform.JSON(w, 200, out)
}

// mfaRedirect is used by redirect-based logins (OAuth): when an authenticator app is enrolled,
// the browser is sent to the code screen instead of receiving a session.
func (s *Server) mfaRedirect(ctx context.Context, u *store.User) (string, bool) {
	if !s.mfaReady() {
		return "", false
	}
	st, err := s.MFA.MFAFor(ctx, u.ID)
	if err != nil || !st.TOTPEnabled() {
		return "", false
	}
	tok, _, err := s.startChallenge(ctx, u, "login")
	if err != nil {
		return "", false
	}
	// Fragment, not query: the token never reaches server logs or Referer headers.
	return s.Cfg.PublicURL + "/login#challenge=" + url.QueryEscape(tok) + "&methods=totp,email,backup", true
}
