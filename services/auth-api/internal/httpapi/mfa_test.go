package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/shadysbasement/zevra/services/auth-api/internal/auth"
)

// newMFAServer is newServer with emailed codes, authenticator apps and the billing sandbox switched on.
func newMFAServer(t *testing.T) (*Server, http.Handler, *capture) {
	t.Helper()
	s, mem, mail := newServer(t)
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i)
	}
	sealer, err := auth.NewSealer(key)
	if err != nil {
		t.Fatal(err)
	}
	s.MFA, s.Billing, s.Sealer, s.Pay = mem, mem, sealer, &auth.Sandbox{Secret: "sbx"}
	return s, s.Routes(), mail
}

func (c *capture) code() string {
	c.mu.Lock()
	defer c.mu.Unlock()
	m := regexp.MustCompile(`(?m)^\d{6}$`).FindString(c.last)
	if m == "" {
		return ""
	}
	return m
}

func decode(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var out map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("bad json %q: %v", rec.Body, err)
	}
	return out
}

func session(t *testing.T, rec *httptest.ResponseRecorder) []*http.Cookie {
	t.Helper()
	sc, cc := cookieNamed(rec, SessionCookie), cookieNamed(rec, CSRFCookie)
	if sc == nil || cc == nil {
		t.Fatalf("expected session cookies, got %d %s", rec.Code, rec.Body)
	}
	return []*http.Cookie{sc, cc}
}

func csrfHdr(c []*http.Cookie) map[string]string {
	return map[string]string{"X-CSRF-Token": c[1].Value}
}

const pw = "Deccan-Alloy-2026!"

// signUp registers and verifies with the emailed code, returning a live session.
func signUp(t *testing.T, h http.Handler, mail *capture, email string) []*http.Cookie {
	t.Helper()
	rec := do(t, h, "POST", "/api/v1/auth/register", map[string]string{"full_name": "Ananya Deshpande", "email": email, "password": pw}, nil, nil)
	if rec.Code != 201 {
		t.Fatalf("register: %d %s", rec.Code, rec.Body)
	}
	ch := decode(t, rec)["challenge"].(string)
	if !strings.Contains(mail.last, "verification code") {
		t.Fatalf("expected a verification code email, got %q", mail.last)
	}
	if !strings.HasPrefix(mail.subject, mail.code()+" is your ZENRES verification code") || !strings.Contains(mail.html, mail.code()) {
		t.Fatalf("verification subject or HTML missing code: %q", mail.subject)
	}
	rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "email", "code": mail.code()}, nil, nil)
	if rec.Code != 200 {
		t.Fatalf("verify signup code: %d %s", rec.Code, rec.Body)
	}
	return session(t, rec)
}

func TestSignupCodeThenLoginNeedsEmailOTP(t *testing.T) {
	_, h, mail := newMFAServer(t)
	signUp(t, h, mail, "ananya@deccanalloy.in")

	rec := do(t, h, "POST", "/api/v1/auth/login", map[string]string{"email": "ananya@deccanalloy.in", "password": pw}, nil, nil)
	if rec.Code != 200 || cookieNamed(rec, SessionCookie) != nil {
		t.Fatalf("password alone must not create a session: %d %s", rec.Code, rec.Body)
	}
	out := decode(t, rec)
	if out["mfa_required"] != true || out["email_sent"] != true {
		t.Fatalf("expected emailed second factor, got %v", out)
	}
	if !strings.HasPrefix(mail.subject, mail.code()+" is your ZENRES sign-in code") {
		t.Fatalf("sign-in subject must start with unspaced code: %q", mail.subject)
	}
	if hint := out["email_hint"].(string); strings.Contains(hint, "ananya@") {
		t.Fatalf("email hint should be masked: %s", hint)
	}
	ch := out["challenge"].(string)

	// Wrong codes burn attempts; the fifth failure locks the challenge.
	for i := 0; i < 5; i++ {
		rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "email", "code": "000000"}, nil, nil)
		if rec.Code != 401 {
			t.Fatalf("wrong code #%d: %d", i, rec.Code)
		}
	}
	good := mail.code()
	if rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "email", "code": good}, nil, nil); rec.Code != 429 {
		t.Fatalf("locked challenge should refuse even the right code, got %d", rec.Code)
	}

	// Fresh login, right code → session; the challenge is single-use.
	rec = do(t, h, "POST", "/api/v1/auth/login", map[string]string{"email": "ananya@deccanalloy.in", "password": pw}, nil, nil)
	ch = decode(t, rec)["challenge"].(string)
	code := mail.code()
	rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "email", "code": code[:3] + " " + code[3:]}, nil, nil)
	session(t, rec)
	if rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "email", "code": code}, nil, nil); rec.Code != 410 {
		t.Fatalf("replayed challenge should be gone, got %d", rec.Code)
	}
}

func TestResendCooldown(t *testing.T) {
	_, h, mail := newMFAServer(t)
	signUp(t, h, mail, "ravi@deccanalloy.in")
	rec := do(t, h, "POST", "/api/v1/auth/login", map[string]string{"email": "ravi@deccanalloy.in", "password": pw}, nil, nil)
	ch := decode(t, rec)["challenge"].(string)
	if rec = do(t, h, "POST", "/api/v1/auth/mfa/email", map[string]string{"challenge": ch}, nil, nil); rec.Code != 429 {
		t.Fatalf("immediate resend should hit the cooldown, got %d", rec.Code)
	}
}

func TestAuthenticatorAppEnrolAndLogin(t *testing.T) {
	s, h, mail := newMFAServer(t)
	now := time.Date(2026, 12, 3, 10, 0, 0, 0, time.UTC)
	s.Now = func() time.Time { return now }
	sess := signUp(t, h, mail, "meera@deccanalloy.in")

	rec := do(t, h, "POST", "/api/v1/auth/mfa/totp/setup", nil, sess, csrfHdr(sess))
	if rec.Code != 200 {
		t.Fatalf("setup: %d %s", rec.Code, rec.Body)
	}
	setup := decode(t, rec)
	secret := strings.ReplaceAll(setup["secret"].(string), " ", "")
	if !strings.HasPrefix(setup["otpauth_uri"].(string), "otpauth://totp/ZENRES:") {
		t.Fatalf("bad otpauth uri %v", setup["otpauth_uri"])
	}
	step := now.Unix() / auth.TOTPPeriod
	code, _ := auth.TOTPCode(secret, step)
	if rec = do(t, h, "POST", "/api/v1/auth/mfa/totp/enable", map[string]string{"code": "123456"}, sess, csrfHdr(sess)); rec.Code != 401 {
		t.Fatalf("wrong enable code accepted: %d", rec.Code)
	}
	rec = do(t, h, "POST", "/api/v1/auth/mfa/totp/enable", map[string]string{"code": code}, sess, csrfHdr(sess))
	if rec.Code != 200 {
		t.Fatalf("enable: %d %s", rec.Code, rec.Body)
	}
	backups := decode(t, rec)["backup_codes"].([]any)
	if len(backups) != 10 {
		t.Fatalf("want 10 backup codes, got %d", len(backups))
	}

	login := func() string {
		rec := do(t, h, "POST", "/api/v1/auth/login", map[string]string{"email": "meera@deccanalloy.in", "password": pw}, nil, nil)
		out := decode(t, rec)
		if out["email_sent"] == true {
			t.Fatal("with an authenticator enrolled, no email code should be sent up front")
		}
		if m := out["methods"].([]any); m[0] != "totp" {
			t.Fatalf("authenticator should be the first method: %v", m)
		}
		return out["challenge"].(string)
	}

	// The enrolment code was consumed — replaying it in the same window must fail.
	ch := login()
	if rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "totp", "code": code}, nil, nil); rec.Code != 401 {
		t.Fatalf("replayed TOTP accepted: %d", rec.Code)
	}
	now = now.Add(30 * time.Second)
	next, _ := auth.TOTPCode(secret, step+1)
	rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "totp", "code": next}, nil, nil)
	session(t, rec)

	// Backup code works exactly once.
	ch = login()
	bc := backups[0].(string)
	rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "backup", "code": strings.ToLower(bc)}, nil, nil)
	if decode(t, rec)["backup_remaining"].(float64) != 9 {
		t.Fatalf("backup login: %d %s", rec.Code, rec.Body)
	}
	ch = login()
	if rec = do(t, h, "POST", "/api/v1/auth/mfa/verify", map[string]string{"challenge": ch, "method": "backup", "code": bc}, nil, nil); rec.Code != 401 {
		t.Fatalf("used backup code accepted again: %d", rec.Code)
	}

	// Disabling needs a current factor.
	if rec = do(t, h, "POST", "/api/v1/auth/mfa/totp/disable", map[string]string{"code": "000000"}, sess, csrfHdr(sess)); rec.Code != 401 {
		t.Fatalf("disable without a valid code: %d", rec.Code)
	}
	if rec = do(t, h, "POST", "/api/v1/auth/mfa/totp/disable", map[string]string{"code": backups[1].(string)}, sess, csrfHdr(sess)); rec.Code != 200 {
		t.Fatalf("disable with backup code: %d %s", rec.Code, rec.Body)
	}
}

func TestTOTPKnownVector(t *testing.T) {
	// RFC 6238 appendix B, SHA-1, T=59 → 94287082 (8 digits); 6-digit truncation is 287082.
	secret := "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" // base32("12345678901234567890")
	if c, _ := auth.TOTPCode(secret, 59/30); c != "287082" {
		t.Fatalf("RFC 6238 vector: got %s", c)
	}
}

func onboard(t *testing.T, h http.Handler, sess []*http.Cookie, plan string) []*http.Cookie {
	t.Helper()
	rec := do(t, h, "POST", "/api/v1/onboarding/complete", map[string]string{"role": "msme", "org_name": "Deccan Alloy Works", "country_code": "IN", "plan": plan}, sess, csrfHdr(sess))
	if rec.Code != 201 {
		t.Fatalf("onboarding: %d %s", rec.Code, rec.Body)
	}
	return session(t, rec)
}

func TestBillingCheckoutConfirmActivatesPlan(t *testing.T) {
	_, h, mail := newMFAServer(t)
	sess := onboard(t, h, signUp(t, h, mail, "owner@deccanalloy.in"), "growth")

	rec := do(t, h, "GET", "/api/v1/billing/summary", nil, sess, nil)
	sum := decode(t, rec)["subscription"].(map[string]any)
	if sum["status"] != "trialing" {
		t.Fatalf("new workspace should be on a trial: %v", sum)
	}

	if rec = do(t, h, "POST", "/api/v1/billing/checkout", map[string]any{"plan": "growth", "cycle": "annual", "currency": "USD", "method": "upi"}, sess, csrfHdr(sess)); rec.Code != 400 {
		t.Fatalf("UPI in USD must be refused: %d", rec.Code)
	}
	rec = do(t, h, "POST", "/api/v1/billing/checkout", map[string]any{"plan": "growth", "cycle": "annual", "currency": "INR", "method": "upi", "gstin": "27AAACD1234F1Z5"}, sess, csrfHdr(sess))
	if rec.Code != 201 {
		t.Fatalf("checkout: %d %s", rec.Code, rec.Body)
	}
	co := decode(t, rec)
	// ₹2,490 × 88 = ₹2,19,120 + 18% GST = ₹2,58,561.60
	if co["subtotal_minor"].(float64) != 21912000 || co["amount_minor"].(float64) != 25856160 {
		t.Fatalf("server-side price wrong: %v", co)
	}
	order := co["order_id"].(string)

	rec = do(t, h, "POST", "/api/v1/billing/sandbox/pay", map[string]string{"ref": order}, sess, csrfHdr(sess))
	paid := decode(t, rec)
	// A forged signature is rejected and never activates the plan.
	if rec = do(t, h, "POST", "/api/v1/billing/confirm", map[string]string{"razorpay_order_id": order, "razorpay_payment_id": paid["razorpay_payment_id"].(string), "razorpay_signature": "deadbeef"}, sess, csrfHdr(sess)); rec.Code != 400 {
		t.Fatalf("forged signature: %d", rec.Code)
	}
	rec = do(t, h, "POST", "/api/v1/billing/confirm", map[string]string{"razorpay_order_id": order, "razorpay_payment_id": paid["razorpay_payment_id"].(string), "razorpay_signature": paid["razorpay_signature"].(string), "method": "upi"}, sess, csrfHdr(sess))
	if rec.Code != 200 || decode(t, rec)["tier"] != "growth" {
		t.Fatalf("confirm: %d %s", rec.Code, rec.Body)
	}
	if got := decode(t, rec)["redirect"]; got != "https://app.zevra.io/settings?paid=1" {
		t.Fatalf("confirmation must point to an existing app route, got %v", got)
	}
	if !strings.Contains(mail.last, "Payment received") {
		t.Fatalf("receipt email missing: %q", mail.last)
	}
	rec = do(t, h, "GET", "/api/v1/billing/summary", nil, sess, nil)
	out := decode(t, rec)
	if s := out["subscription"].(map[string]any); s["status"] != "active" || s["cycle"] != "annual" {
		t.Fatalf("subscription not active: %v", s)
	}
	if p := out["payments"].([]any)[0].(map[string]any); p["status"] != "paid" || p["method"] != "upi" {
		t.Fatalf("payment not recorded: %v", p)
	}
}

func TestBankTransferInvoiceDoesNotActivate(t *testing.T) {
	t.Setenv("BANK_TRANSFER_DETAILS", "Test bank, account 123, IFSC TEST0001")
	_, h, mail := newMFAServer(t)
	sess := onboard(t, h, signUp(t, h, mail, "cfo@deccanalloy.in"), "importer_hub")
	rec := do(t, h, "POST", "/api/v1/billing/checkout", map[string]any{"plan": "importer_hub", "cycle": "annual", "currency": "USD", "method": "bank_transfer"}, sess, csrfHdr(sess))
	if rec.Code != 201 || decode(t, rec)["status"] != "awaiting_transfer" {
		t.Fatalf("bank transfer: %d %s", rec.Code, rec.Body)
	}
	rec = do(t, h, "GET", "/api/v1/billing/summary", nil, sess, nil)
	if s := decode(t, rec)["subscription"].(map[string]any); s["status"] != "trialing" {
		t.Fatalf("an unpaid invoice must not activate the plan: %v", s)
	}
}

func TestWebhookRejectsUnsigned(t *testing.T) {
	s, h, _ := newMFAServer(t)
	s.Pay = &auth.Razorpay{KeyID: "rzp_test_x", KeySecret: "k", WebhookSecret: "whsec"}
	if rec := do(t, h, "POST", "/api/v1/billing/webhook", map[string]string{"event": "order.paid"}, nil, map[string]string{"X-Razorpay-Signature": "nope"}); rec.Code != 401 {
		t.Fatalf("unsigned webhook accepted: %d", rec.Code)
	}
}
