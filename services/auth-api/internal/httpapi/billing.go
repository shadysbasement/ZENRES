package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/shadysbasement/zevra/services/auth-api/internal/auth"
	"github.com/shadysbasement/zevra/services/auth-api/internal/emails"
	"github.com/shadysbasement/zevra/services/auth-api/internal/store"
	"github.com/shadysbasement/zevra/services/internal/platform"
)

/* ------------------------------------------------------------------ */
/* catalogue — the server is the only source of truth for prices        */
/* ------------------------------------------------------------------ */

type planPrice struct{ Monthly, Annual float64 }

// USD list prices (see apps/web-public/src/lib/content.ts TIERS).
var planUSD = map[string]planPrice{
	"starter":      {99, 990},
	"growth":       {249, 2490},
	"importer_hub": {499, 4990},
}

var planLabel = map[string]string{"starter": "MSME Starter", "growth": "MSME Growth", "importer_hub": "Export Enterprise"}

// Indicative conversions used on the pricing page; INR also carries 18% GST.
var fxRate = map[string]float64{"USD": 1, "INR": 88, "EUR": 0.86}

const gstRate = 0.18

type quote struct {
	Plan, Cycle, Currency string
	SubtotalMinor         int64
	TaxMinor              int64
	TotalMinor            int64
}

func priceQuote(plan, cycle, ccy string) (quote, bool) {
	p, ok := planUSD[plan]
	rate, ok2 := fxRate[ccy]
	if !ok || !ok2 || (cycle != "monthly" && cycle != "annual") {
		return quote{}, false
	}
	usd := p.Monthly
	if cycle == "annual" {
		usd = p.Annual
	}
	sub := int64(math.Round(usd*rate)) * 100
	var tax int64
	if ccy == "INR" {
		tax = int64(math.Round(float64(sub) * gstRate))
	}
	return quote{plan, cycle, ccy, sub, tax, sub + tax}, true
}

// Methods offered at checkout. Domestic rails need INR; "international" is cards/PayPal in USD or EUR.
var methodCurrencies = map[string][]string{
	"upi":           {"INR"},
	"card":          {"INR", "USD", "EUR"},
	"netbanking":    {"INR"},
	"wallet":        {"INR"},
	"emi":           {"INR"},
	"paylater":      {"INR"},
	"international": {"USD", "EUR"},
	"bank_transfer": {"INR", "USD", "EUR"},
}

func methodAllows(method, ccy string) bool {
	for _, c := range methodCurrencies[method] {
		if c == ccy {
			return true
		}
	}
	return false
}

func (s *Server) billingPlans(w http.ResponseWriter, _ *http.Request) {
	out := map[string]any{}
	for plan := range planUSD {
		row := map[string]any{"label": planLabel[plan]}
		for ccy := range fxRate {
			for _, cyc := range []string{"monthly", "annual"} {
				q, _ := priceQuote(plan, cyc, ccy)
				row[ccy+"_"+cyc] = map[string]int64{"subtotal": q.SubtotalMinor, "tax": q.TaxMinor, "total": q.TotalMinor}
			}
		}
		out[plan] = row
	}
	platform.JSON(w, 200, map[string]any{"plans": out, "methods": methodCurrencies, "gst_rate": gstRate, "trial_days": int(store.TrialLength.Hours() / 24)})
}

/* ------------------------------------------------------------------ */
/* subscription state                                                   */
/* ------------------------------------------------------------------ */

// effective resolves time-based transitions (trial ended, paid period lapsed) without a cron.
func (s *Server) effective(sub *store.Subscription) *store.Subscription {
	cp := *sub
	now := s.Now()
	switch {
	case cp.Status == "trialing" && cp.TrialEndsAt != nil && now.After(*cp.TrialEndsAt):
		cp.Status = "expired"
	case cp.Status == "active" && cp.CurrentPeriodEnd != nil && now.After(cp.CurrentPeriodEnd.Add(3*24*time.Hour)):
		cp.Status = "past_due" // 3-day grace after the paid period
	}
	return &cp
}

func (s *Server) billingOrg(w http.ResponseWriter, r *http.Request) (*store.User, *store.Org, bool) {
	if s.Billing == nil {
		platform.Error(w, 503, "billing_unavailable")
		return nil, nil, false
	}
	u, _, err := s.currentUser(r)
	if err != nil {
		platform.Error(w, 401, "unauthenticated")
		return nil, nil, false
	}
	org, err := s.Users.OrgForUser(r.Context(), u.ID)
	if err != nil {
		platform.Error(w, 409, "onboarding_required")
		return nil, nil, false
	}
	return u, org, true
}

func paymentJSON(p store.Payment) map[string]any {
	return map[string]any{
		"id": p.ID, "provider": p.Provider, "reference": p.ProviderRef, "payment_id": p.ProviderPaymentID, "plan": p.Plan, "plan_label": planLabel[p.Plan],
		"cycle": p.Cycle, "currency": p.Currency, "amount_minor": p.AmountMinor, "tax_minor": p.TaxMinor, "method": p.Method, "status": p.Status,
		"failure_reason": p.FailureReason, "created_at": p.CreatedAt, "paid_at": p.PaidAt,
	}
}

func (s *Server) billingSummary(w http.ResponseWriter, r *http.Request) {
	_, org, ok := s.billingOrg(w, r)
	if !ok {
		return
	}
	sub, err := s.Billing.SubscriptionFor(r.Context(), org.ID)
	if err != nil {
		s.fail(w, err)
		return
	}
	eff := s.effective(sub)
	pays, _ := s.Billing.PaymentsForOrg(r.Context(), org.ID, 25)
	list := make([]map[string]any, 0, len(pays))
	for _, p := range pays {
		list = append(list, paymentJSON(p))
	}
	platform.JSON(w, 200, map[string]any{
		"org":          map[string]any{"id": org.ID, "name": org.Name, "country": org.CountryCode},
		"subscription": map[string]any{"tier": eff.Tier, "tier_label": planLabel[eff.Tier], "cycle": eff.Cycle, "status": eff.Status, "trial_ends_at": eff.TrialEndsAt, "current_period_end": eff.CurrentPeriodEnd, "autopay": eff.ProviderSubscriptionID != ""},
		"payments":     list,
		"provider":     s.payName(),
	})
}

func (s *Server) payName() string {
	if s.Pay == nil {
		return ""
	}
	return s.Pay.Name()
}

/* ------------------------------------------------------------------ */
/* checkout                                                             */
/* ------------------------------------------------------------------ */

var gstinRe = regexp.MustCompile(`^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$`)

type checkoutIn struct {
	Plan        string `json:"plan"`
	Cycle       string `json:"cycle"`
	Currency    string `json:"currency"`
	Method      string `json:"method"`
	Autopay     bool   `json:"autopay"`
	GSTIN       string `json:"gstin"`
	BillingName string `json:"billing_name"`
}

func (s *Server) bankTransferAvailable() bool {
	return s.Pay != nil && s.Billing != nil && auth.HasDelivery(s.Mail) && strings.TrimSpace(os.Getenv("BANK_TRANSFER_DETAILS")) != ""
}

func (s *Server) billingCheckout(w http.ResponseWriter, r *http.Request) {
	u, org, ok := s.billingOrg(w, r)
	if !ok {
		return
	}
	var in checkoutIn
	if platform.DecodeLoose(r, &in) != nil {
		platform.Error(w, 400, "invalid_input")
		return
	}
	in.Currency = strings.ToUpper(in.Currency)
	in.GSTIN = strings.ToUpper(strings.TrimSpace(in.GSTIN))
	q, ok := priceQuote(in.Plan, in.Cycle, in.Currency)
	if !ok {
		platform.Error(w, 400, "invalid_plan")
		return
	}
	if !methodAllows(in.Method, in.Currency) {
		platform.Error(w, 400, "method_currency_mismatch")
		return
	}
	if in.GSTIN != "" && !gstinRe.MatchString(in.GSTIN) {
		platform.Error(w, 400, "invalid_gstin")
		return
	}
	if !s.Limiter.Allow("checkout:"+org.ID.String(), 20, time.Hour) {
		platform.Error(w, 429, "rate_limited")
		return
	}
	receipt := "ZR" + strings.ToUpper(platform.RandomHex(6))
	billingName := strings.TrimSpace(in.BillingName)
	if billingName == "" {
		billingName = org.Name
	}
	uid := u.ID
	pay := &store.Payment{OrgID: org.ID, UserID: &uid, Plan: in.Plan, Cycle: in.Cycle, Currency: in.Currency, AmountMinor: q.TotalMinor, TaxMinor: q.TaxMinor, Method: in.Method, GSTIN: in.GSTIN, BillingName: billingName}

	// Bank transfer (NEFT / RTGS / IMPS / SWIFT): an invoice is issued and the plan activates on reconciliation.
	if in.Method == "bank_transfer" {
		if !s.bankTransferAvailable() {
			platform.Error(w, 503, "bank_transfer_unavailable")
			return
		}
		pay.Provider, pay.Kind, pay.ProviderRef, pay.Status = "bank_transfer", "invoice", "ZR-INV-"+receipt[2:], "awaiting_transfer"
		if err := s.Billing.CreatePayment(r.Context(), pay); err != nil {
			s.fail(w, err)
			return
		}
		details := strings.TrimSpace(os.Getenv("BANK_TRANSFER_DETAILS"))
		view := emails.View{
			Preheader: "Bank transfer details for invoice " + pay.ProviderRef, Title: "Your ZENRES invoice", Greeting: "Hi " + u.FullName + ",",
			Lines: []string{
				"Invoice " + pay.ProviderRef + " for " + planLabel[in.Plan] + " (" + in.Cycle + "): " + in.Currency + " " + formatMinor(q.TotalMinor) + ".",
				"Pay by NEFT, RTGS, IMPS or SWIFT using the invoice number as your payment reference.",
			},
			AfterLines:   append(strings.Split(details, "\n"), "Your workspace stays on its current plan until the transfer is reconciled."),
			SecurityNote: "If you did not request this invoice, contact support.",
		}
		emailErr := s.sendView(r.Context(), u.Email, "ZENRES invoice "+pay.ProviderRef, view, nil)
		if emailErr != nil {
			slog.Error("bank transfer invoice email failed", "err", emailErr)
		}
		platform.JSON(w, 201, map[string]any{"provider": "bank_transfer", "invoice": pay.ProviderRef, "amount_minor": q.TotalMinor, "tax_minor": q.TaxMinor, "currency": in.Currency, "bank_details": details, "status": "awaiting_transfer", "email_sent": emailErr == nil})
		return
	}

	if s.Pay == nil {
		platform.Error(w, 503, "billing_unavailable")
		return
	}
	notes := map[string]string{"org_id": org.ID.String(), "plan": in.Plan, "cycle": in.Cycle, "receipt": receipt}
	pay.Provider = s.Pay.Name()
	kind := "order"
	var ref string
	var err error
	if in.Autopay {
		// Recurring: card mandate, UPI AutoPay or e-NACH, on a plan created in the Razorpay dashboard.
		planID := os.Getenv(fmt.Sprintf("RAZORPAY_PLAN_%s_%s_%s", strings.ToUpper(in.Plan), strings.ToUpper(in.Cycle), in.Currency))
		if planID != "" || pay.Provider == "sandbox" {
			count := 120
			if in.Cycle == "annual" {
				count = 10
			}
			kind = "subscription"
			ref, err = s.Pay.CreateSubscription(r.Context(), planID, count, notes)
		}
	}
	if kind == "order" {
		ref, err = s.Pay.CreateOrder(r.Context(), q.TotalMinor, in.Currency, receipt, notes)
	}
	if err != nil {
		slog.Error("billing: create checkout", "err", err)
		platform.Error(w, 502, "provider_error")
		return
	}
	pay.Kind, pay.ProviderRef = kind, ref
	if err := s.Billing.CreatePayment(r.Context(), pay); err != nil {
		s.fail(w, err)
		return
	}
	out := map[string]any{
		"provider": pay.Provider, "key": s.Pay.PublicKey(), "kind": kind, "amount_minor": q.TotalMinor, "subtotal_minor": q.SubtotalMinor, "tax_minor": q.TaxMinor,
		"currency": in.Currency, "name": "ZENRES", "description": planLabel[in.Plan] + " · " + in.Cycle, "method": in.Method,
		"prefill": map[string]string{"name": u.FullName, "email": u.Email}, "notes": notes, "autopay": kind == "subscription",
	}
	if kind == "subscription" {
		out["subscription_id"] = ref
	} else {
		out["order_id"] = ref
	}
	platform.JSON(w, 201, out)
}

func formatMinor(v int64) string { return fmt.Sprintf("%d.%02d", v/100, v%100) }

/* ------------------------------------------------------------------ */
/* confirmation (browser) and webhooks (server-to-server)               */
/* ------------------------------------------------------------------ */

type confirmIn struct {
	OrderID        string `json:"razorpay_order_id"`
	SubscriptionID string `json:"razorpay_subscription_id"`
	PaymentID      string `json:"razorpay_payment_id"`
	Signature      string `json:"razorpay_signature"`
	Method         string `json:"method"`
}

func (s *Server) billingConfirm(w http.ResponseWriter, r *http.Request) {
	_, org, ok := s.billingOrg(w, r)
	if !ok {
		return
	}
	if s.Pay == nil {
		platform.Error(w, 503, "billing_unavailable")
		return
	}
	var in confirmIn
	if platform.DecodeLoose(r, &in) != nil || in.PaymentID == "" {
		platform.Error(w, 400, "invalid_input")
		return
	}
	ref := in.OrderID
	valid := false
	if in.SubscriptionID != "" {
		ref = in.SubscriptionID
		valid = s.Pay.VerifySubscription(in.SubscriptionID, in.PaymentID, in.Signature)
	} else {
		valid = s.Pay.VerifyPayment(in.OrderID, in.PaymentID, in.Signature)
	}
	pay, err := s.Billing.PaymentByRef(r.Context(), s.Pay.Name(), ref)
	if err != nil || pay.OrgID != org.ID {
		platform.Error(w, 404, "payment_not_found")
		return
	}
	if !valid {
		_ = s.Billing.MarkPaymentFailed(r.Context(), pay.ID, "signature_mismatch")
		platform.Error(w, 400, "signature_invalid")
		return
	}
	method := s.Pay.FetchPaymentMethod(r.Context(), in.PaymentID)
	if method == "" {
		method = in.Method
	}
	sub, err := s.markPaid(r.Context(), pay, in.PaymentID, method)
	if err != nil {
		s.fail(w, err)
		return
	}
	platform.JSON(w, 200, map[string]any{"status": "active", "tier": sub.Tier, "tier_label": planLabel[sub.Tier], "current_period_end": sub.CurrentPeriodEnd, "redirect": s.Cfg.AppURL + "/settings?paid=1"})
}

// markPaid is idempotent: the browser confirmation and the webhook may both arrive.
func (s *Server) markPaid(ctx context.Context, pay *store.Payment, providerPaymentID, method string) (*store.Subscription, error) {
	fresh, err := s.Billing.MarkPaymentPaid(ctx, pay.ID, providerPaymentID, method, s.Now())
	if err != nil {
		return nil, err
	}
	sub, err := s.Billing.SubscriptionFor(ctx, pay.OrgID)
	if err != nil {
		return nil, err
	}
	if !fresh {
		return sub, nil
	}
	start := s.Now()
	// Renewing the same plan before it lapses extends from the current period end.
	if sub.Status == "active" && sub.Tier == pay.Plan && sub.CurrentPeriodEnd != nil && sub.CurrentPeriodEnd.After(start) {
		start = *sub.CurrentPeriodEnd
	}
	end := start.AddDate(0, 1, 0)
	if pay.Cycle == "annual" {
		end = start.AddDate(1, 0, 0)
	}
	sub.Tier, sub.Cycle, sub.Status, sub.CurrentPeriodEnd = pay.Plan, pay.Cycle, "active", &end
	if pay.Kind == "subscription" {
		sub.ProviderSubscriptionID = pay.ProviderRef
	}
	if err := s.Billing.SetSubscription(ctx, sub); err != nil {
		return nil, err
	}
	if u, err := s.userForPayment(ctx, pay); err == nil {
		view := emails.View{
			Preheader: "Payment received for " + planLabel[pay.Plan], Title: "Payment received", Greeting: "Hi " + u.FullName + ",",
			Lines:        []string{"Thank you for your payment.", "Plan: " + planLabel[pay.Plan] + " (" + pay.Cycle + ")", "Amount: " + pay.Currency + " " + formatMinor(pay.AmountMinor) + " (including " + pay.Currency + " " + formatMinor(pay.TaxMinor) + " tax)", "Method: " + method, "Reference: " + providerPaymentID, "Paid until: " + end.Format("2 Jan 2006")},
			SecurityNote: "Keep this receipt for your records. Contact support if you need help with an invoice.",
		}
		_ = s.sendView(ctx, u.Email, "ZENRES receipt — "+planLabel[pay.Plan], view, nil)
	}
	return sub, nil
}

func (s *Server) userForPayment(ctx context.Context, p *store.Payment) (*store.User, error) {
	if p.UserID == nil {
		return nil, store.ErrNotFound
	}
	return s.Users.UserByID(ctx, *p.UserID)
}

type rzpWebhook struct {
	Event   string `json:"event"`
	Payload struct {
		Payment struct {
			Entity struct {
				ID             string `json:"id"`
				OrderID        string `json:"order_id"`
				Method         string `json:"method"`
				ErrDescription string `json:"error_description"`
			} `json:"entity"`
		} `json:"payment"`
		Subscription struct {
			Entity struct {
				ID     string `json:"id"`
				Status string `json:"status"`
			} `json:"entity"`
		} `json:"subscription"`
	} `json:"payload"`
}

// billingWebhook handles Razorpay events. Configure https://<auth-host>/api/v1/billing/webhook with
// payment.captured, payment.failed, order.paid, subscription.charged, subscription.halted, subscription.cancelled.
func (s *Server) billingWebhook(w http.ResponseWriter, r *http.Request) {
	if s.Pay == nil || s.Billing == nil {
		notFound(w)
		return
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil || !s.Pay.VerifyWebhook(body, r.Header.Get("X-Razorpay-Signature")) {
		platform.Error(w, 401, "signature_invalid")
		return
	}
	var ev rzpWebhook
	if json.Unmarshal(body, &ev) != nil {
		platform.Error(w, 400, "invalid_input")
		return
	}
	ctx := r.Context()
	pe, se := ev.Payload.Payment.Entity, ev.Payload.Subscription.Entity
	switch ev.Event {
	case "payment.captured", "order.paid":
		if p, err := s.Billing.PaymentByRef(ctx, s.Pay.Name(), pe.OrderID); err == nil && p.Kind == "order" {
			_, err = s.markPaid(ctx, p, pe.ID, pe.Method)
			if err != nil {
				s.fail(w, err)
				return
			}
		}
	case "subscription.charged":
		if p, err := s.Billing.PaymentByRef(ctx, s.Pay.Name(), se.ID); err == nil {
			if p.Status == "paid" && p.ProviderPaymentID != pe.ID {
				// A renewal: record it as its own payment and extend the period.
				renew := *p
				renew.ID, renew.Kind, renew.ProviderRef, renew.Status, renew.PaidAt = uuid.Nil, "subscription", se.ID+":"+pe.ID, "created", nil
				if err := s.Billing.CreatePayment(ctx, &renew); err == nil || errors.Is(err, store.ErrConflict) {
					if fresh, err := s.Billing.PaymentByRef(ctx, s.Pay.Name(), renew.ProviderRef); err == nil {
						_, _ = s.markPaid(ctx, fresh, pe.ID, pe.Method)
					}
				}
			} else {
				_, _ = s.markPaid(ctx, p, pe.ID, pe.Method)
			}
		}
	case "subscription.halted", "subscription.cancelled", "subscription.completed":
		if p, err := s.Billing.PaymentByRef(ctx, s.Pay.Name(), se.ID); err == nil {
			if sub, err := s.Billing.SubscriptionFor(ctx, p.OrgID); err == nil {
				sub.Status = map[string]string{"subscription.halted": "past_due", "subscription.cancelled": "cancelled", "subscription.completed": "cancelled"}[ev.Event]
				_ = s.Billing.SetSubscription(ctx, sub)
			}
		}
	case "payment.failed":
		if p, err := s.Billing.PaymentByRef(ctx, s.Pay.Name(), pe.OrderID); err == nil {
			_ = s.Billing.MarkPaymentFailed(ctx, p.ID, pe.ErrDescription)
		}
	}
	platform.JSON(w, 200, map[string]string{"status": "ok"})
}

// billingSandboxPay completes a sandbox checkout (local development only — 404 unless the sandbox provider is active).
func (s *Server) billingSandboxPay(w http.ResponseWriter, r *http.Request) {
	sbx, ok := s.Pay.(*auth.Sandbox)
	if !ok {
		notFound(w)
		return
	}
	if _, _, ok := s.billingOrg(w, r); !ok {
		return
	}
	var in struct {
		Ref     string `json:"ref"`
		Outcome string `json:"outcome"`
	}
	_ = platform.DecodeLoose(r, &in)
	if in.Outcome == "fail" {
		if p, err := s.Billing.PaymentByRef(r.Context(), "sandbox", in.Ref); err == nil {
			_ = s.Billing.MarkPaymentFailed(r.Context(), p.ID, "Payment declined by the sandbox bank")
		}
		platform.Error(w, 402, "payment_failed")
		return
	}
	pid := "pay_sbx_" + platform.RandomHex(7)
	platform.JSON(w, 200, map[string]string{"razorpay_payment_id": pid, "razorpay_signature": sbx.Sign(in.Ref, pid)})
}
