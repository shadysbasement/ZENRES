package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/ProtonMail/gopenpgp/v3/crypto"
	"github.com/shadysbasement/zevra/services/auth-api/internal/auth"
)

type failingMailer struct{}

func (failingMailer) Send(context.Context, string, string, string, *crypto.Key) error {
	return errors.New("delivery rejected")
}

func TestMailCapabilitiesAndUnavailableRoutes(t *testing.T) {
	t.Setenv("BANK_TRANSFER_DETAILS", "Test bank, account 123")
	s, h, _ := newMFAServer(t)
	if out := decode(t, do(t, h, "GET", "/api/v1/auth/providers", nil, nil, nil)); out["email_delivery"] != true || out["bank_transfer"] != true {
		t.Fatalf("configured mailer and bank details should enable capabilities: %v", out)
	}
	s.Mail = auth.LogMailer{}
	if out := decode(t, do(t, h, "GET", "/api/v1/auth/providers", nil, nil, nil)); out["email_delivery"] != false || out["bank_transfer"] != false {
		t.Fatalf("log mailer must disable capabilities: %v", out)
	}
	for _, tc := range []struct {
		path string
		body any
	}{
		{"/api/v1/auth/register", map[string]string{"full_name": "Ananya", "email": "ananya@example.com", "password": pw}},
		{"/api/v1/auth/password/forgot", map[string]string{"email": "ananya@example.com"}},
		{"/api/v1/auth/proton/magic-link", map[string]string{"email": "ananya@proton.me"}},
	} {
		rec := do(t, h, "POST", tc.path, tc.body, nil, nil)
		if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "email_delivery_unavailable") {
			t.Fatalf("%s without delivery: %d %s", tc.path, rec.Code, rec.Body)
		}
	}
}

func TestMFAStatusReflectsEmailDelivery(t *testing.T) {
	s, h, mail := newMFAServer(t)
	sess := signUp(t, h, mail, "status@deccanalloy.in")
	for _, tc := range []struct {
		mailer auth.Mailer
		want   bool
	}{
		{mail, true},
		{auth.LogMailer{}, false},
	} {
		s.Mail = tc.mailer
		rec := do(t, h, "GET", "/api/v1/auth/mfa", nil, sess, nil)
		if rec.Code != http.StatusOK || decode(t, rec)["email_otp"] != tc.want {
			t.Fatalf("email OTP status with mailer %T: %d %s", tc.mailer, rec.Code, rec.Body)
		}
	}
}

func TestMailSendFailuresReachAuthClient(t *testing.T) {
	s, h, mail := newMFAServer(t)
	signUp(t, h, mail, "ananya@deccanalloy.in")
	s.Mail = failingMailer{}
	for _, tc := range []struct {
		path string
		body any
	}{
		{"/api/v1/auth/login", map[string]string{"email": "ananya@deccanalloy.in", "password": pw}},
		{"/api/v1/auth/proton/magic-link", map[string]string{"email": "ananya@proton.me"}},
		{"/api/v1/auth/register", map[string]string{"full_name": "Ravi", "email": "ravi@deccanalloy.in", "password": pw}},
	} {
		rec := do(t, h, "POST", tc.path, tc.body, nil, nil)
		if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "email_send_failed") {
			t.Fatalf("%s after send failure: %d %s", tc.path, rec.Code, rec.Body)
		}
	}
}

func TestForgotPasswordDoesNotRevealAccountsWhenSendFails(t *testing.T) {
	s, h, mail := newMFAServer(t)
	signUp(t, h, mail, "ananya@deccanalloy.in")
	s.Mail = failingMailer{}
	for _, email := range []string{"ananya@deccanalloy.in", "unknown@deccanalloy.in"} {
		rec := do(t, h, "POST", "/api/v1/auth/password/forgot", map[string]string{"email": email}, nil, nil)
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "if_exists_sent") {
			t.Fatalf("forgot response for %s: %d %s", email, rec.Code, rec.Body)
		}
	}
}

func TestMFAResendFailureDoesNotClaimSent(t *testing.T) {
	s, h, mail := newMFAServer(t)
	signUp(t, h, mail, "resend@deccanalloy.in")
	login := do(t, h, "POST", "/api/v1/auth/login", map[string]string{"email": "resend@deccanalloy.in", "password": pw}, nil, nil)
	challenge := decode(t, login)["challenge"].(string)
	current := time.Now().Add(31 * time.Second)
	s.Now = func() time.Time { return current }
	s.Mail = failingMailer{}
	rec := do(t, h, "POST", "/api/v1/auth/mfa/email", map[string]string{"challenge": challenge}, nil, nil)
	if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "email_send_failed") {
		t.Fatalf("resend after send failure: %d %s", rec.Code, rec.Body)
	}
}

func TestBankTransferRequiresDetailsAndReportsMailFailure(t *testing.T) {
	t.Setenv("BANK_TRANSFER_DETAILS", "")
	s, h, mail := newMFAServer(t)
	sess := onboard(t, h, signUp(t, h, mail, "cfo@deccanalloy.in"), "growth")
	request := map[string]any{"plan": "growth", "cycle": "annual", "currency": "USD", "method": "bank_transfer"}
	rec := do(t, h, "POST", "/api/v1/billing/checkout", request, sess, csrfHdr(sess))
	if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "bank_transfer_unavailable") {
		t.Fatalf("checkout without bank details: %d %s", rec.Code, rec.Body)
	}
	t.Setenv("BANK_TRANSFER_DETAILS", "Test bank, account 123")
	s.Mail = auth.LogMailer{}
	rec = do(t, h, "POST", "/api/v1/billing/checkout", request, sess, csrfHdr(sess))
	if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "bank_transfer_unavailable") {
		t.Fatalf("checkout without delivery: %d %s", rec.Code, rec.Body)
	}
	s.Mail = failingMailer{}
	rec = do(t, h, "POST", "/api/v1/billing/checkout", request, sess, csrfHdr(sess))
	if rec.Code != http.StatusCreated || decode(t, rec)["email_sent"] != false {
		t.Fatalf("created invoice must disclose send failure: %d %s", rec.Code, rec.Body)
	}
}

func TestSharedDomainSessionAndLogoutCookies(t *testing.T) {
	s, h, mail := newMFAServer(t)
	s.Cfg.CookieDomain = ".zenres.in"
	cookies := signUp(t, h, mail, "shared@deccanalloy.in")
	for _, cookie := range cookies {
		if strings.TrimPrefix(cookie.Domain, ".") != "zenres.in" || !cookie.Secure || cookie.SameSite != http.SameSiteLaxMode {
			t.Fatalf("shared-domain cookie flags: %+v", cookie)
		}
	}
	rec := do(t, h, "POST", "/api/v1/auth/logout", nil, cookies, csrfHdr(cookies))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("logout: %d %s", rec.Code, rec.Body)
	}
	for _, cookie := range rec.Result().Cookies() {
		if cookie.Name == SessionCookie || cookie.Name == CSRFCookie {
			if strings.TrimPrefix(cookie.Domain, ".") != "zenres.in" || cookie.MaxAge != -1 || !cookie.Secure {
				t.Fatalf("expired shared-domain cookie flags: %+v", cookie)
			}
		}
	}
}
