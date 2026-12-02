package auth

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"
)

// PaymentProvider creates hosted checkouts and verifies their results.
// Razorpay Checkout covers every Indian method (UPI intent/QR/collect, cards incl. RuPay, net banking,
// wallets, card & cardless EMI, pay-later) plus international cards and PayPal when enabled on the account.
type PaymentProvider interface {
	Name() string
	PublicKey() string
	CreateOrder(ctx context.Context, amountMinor int64, currency, receipt string, notes map[string]string) (string, error)
	// CreateSubscription starts recurring billing (card mandate, UPI AutoPay or e-NACH) on a provider plan.
	CreateSubscription(ctx context.Context, planID string, totalCount int, notes map[string]string) (string, error)
	VerifyPayment(orderID, paymentID, signature string) bool
	VerifySubscription(subscriptionID, paymentID, signature string) bool
	VerifyWebhook(body []byte, signature string) bool
	// FetchPaymentMethod returns how a payment was made (card, upi, netbanking, wallet, emi, paylater).
	FetchPaymentMethod(ctx context.Context, paymentID string) string
}

func hmacHex(secret, msg string) string {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(msg))
	return hex.EncodeToString(m.Sum(nil))
}

func hmacEqual(secret, msg, sig string) bool {
	return sig != "" && hmac.Equal([]byte(hmacHex(secret, msg)), []byte(sig))
}

/* ---------------- Razorpay ---------------- */

type Razorpay struct {
	KeyID, KeySecret, WebhookSecret string
	BaseURL                         string
	Client                          *http.Client
}

func (r *Razorpay) Name() string      { return "razorpay" }
func (r *Razorpay) PublicKey() string { return r.KeyID }

func (r *Razorpay) call(ctx context.Context, method, path string, in any, out any) error {
	base := r.BaseURL
	if base == "" {
		base = "https://api.razorpay.com/v1"
	}
	var body io.Reader
	if in != nil {
		b, _ := json.Marshal(in)
		body = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, base+path, body)
	if err != nil {
		return err
	}
	req.SetBasicAuth(r.KeyID, r.KeySecret)
	req.Header.Set("Content-Type", "application/json")
	c := r.Client
	if c == nil {
		c = &http.Client{Timeout: 12 * time.Second}
	}
	res, err := c.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if res.StatusCode >= 300 {
		var e struct {
			Error struct {
				Description string `json:"description"`
			} `json:"error"`
		}
		_ = json.Unmarshal(raw, &e)
		return fmt.Errorf("razorpay %s %s: %d %s", method, path, res.StatusCode, e.Error.Description)
	}
	if out != nil {
		return json.Unmarshal(raw, out)
	}
	return nil
}

func (r *Razorpay) CreateOrder(ctx context.Context, amount int64, currency, receipt string, notes map[string]string) (string, error) {
	var out struct {
		ID string `json:"id"`
	}
	err := r.call(ctx, http.MethodPost, "/orders", map[string]any{"amount": amount, "currency": currency, "receipt": receipt, "notes": notes, "payment_capture": 1}, &out)
	return out.ID, err
}

func (r *Razorpay) CreateSubscription(ctx context.Context, planID string, totalCount int, notes map[string]string) (string, error) {
	if planID == "" {
		return "", errors.New("no provider plan configured")
	}
	var out struct {
		ID string `json:"id"`
	}
	err := r.call(ctx, http.MethodPost, "/subscriptions", map[string]any{"plan_id": planID, "total_count": totalCount, "customer_notify": 1, "notes": notes}, &out)
	return out.ID, err
}

// VerifyPayment: signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret).
func (r *Razorpay) VerifyPayment(orderID, paymentID, sig string) bool {
	return hmacEqual(r.KeySecret, orderID+"|"+paymentID, sig)
}

// VerifySubscription: signature = HMAC_SHA256(payment_id + "|" + subscription_id, key_secret).
func (r *Razorpay) VerifySubscription(subID, paymentID, sig string) bool {
	return hmacEqual(r.KeySecret, paymentID+"|"+subID, sig)
}

func (r *Razorpay) VerifyWebhook(body []byte, sig string) bool {
	return r.WebhookSecret != "" && hmacEqual(r.WebhookSecret, string(body), sig)
}

func (r *Razorpay) FetchPaymentMethod(ctx context.Context, paymentID string) string {
	var out struct {
		Method string `json:"method"`
	}
	if err := r.call(ctx, http.MethodGet, "/payments/"+paymentID, nil, &out); err != nil {
		return ""
	}
	return out.Method
}

/* ---------------- Sandbox (local development only) ---------------- */

// Sandbox simulates a payment gateway so the whole membership flow can be exercised locally
// without provider keys. It signs like Razorpay, with a per-process secret.
type Sandbox struct{ Secret string }

func (s *Sandbox) Name() string      { return "sandbox" }
func (s *Sandbox) PublicKey() string { return "sandbox" }
func (s *Sandbox) CreateOrder(_ context.Context, _ int64, _, receipt string, _ map[string]string) (string, error) {
	return "order_sbx_" + receipt, nil
}
func (s *Sandbox) CreateSubscription(_ context.Context, _ string, _ int, notes map[string]string) (string, error) {
	return "sub_sbx_" + notes["receipt"], nil
}
func (s *Sandbox) Sign(ref, paymentID string) string { return hmacHex(s.Secret, ref+"|"+paymentID) }
func (s *Sandbox) VerifyPayment(orderID, paymentID, sig string) bool {
	return hmacEqual(s.Secret, orderID+"|"+paymentID, sig)
}
func (s *Sandbox) VerifySubscription(subID, paymentID, sig string) bool {
	return hmacEqual(s.Secret, subID+"|"+paymentID, sig)
}
func (s *Sandbox) VerifyWebhook([]byte, string) bool                 { return false }
func (s *Sandbox) FetchPaymentMethod(context.Context, string) string { return "" }
