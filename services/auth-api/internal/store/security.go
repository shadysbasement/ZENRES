package store

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// MFAState is a user's second-factor configuration. Secrets are sealed (AES-GCM) by the caller.
type MFAState struct {
	TOTPSecretEnc   []byte
	TOTPPendingEnc  []byte
	TOTPEnabledAt   *time.Time
	TOTPLastStep    int64
	BackupRemaining int
}

func (m *MFAState) TOTPEnabled() bool {
	return m != nil && m.TOTPEnabledAt != nil && len(m.TOTPSecretEnc) > 0
}

// MFAChallenge is a pending second step (after a password, or right after signup).
type MFAChallenge struct {
	ID            uuid.UUID
	UserID        uuid.UUID
	TokenHash     []byte
	Purpose       string // login | verify_email
	EmailCodeHash []byte
	EmailSentAt   *time.Time
	EmailSends    int
	Attempts      int
	ExpiresAt     time.Time
	ConsumedAt    *time.Time
}

// MFA persists second factors and pending challenges.
type MFA interface {
	MFAFor(ctx context.Context, userID uuid.UUID) (*MFAState, error)
	SetTOTPPending(ctx context.Context, userID uuid.UUID, sealed []byte) error
	// EnableTOTP promotes the pending secret and replaces all backup codes in one step.
	EnableTOTP(ctx context.Context, userID uuid.UUID, sealed []byte, backupHashes [][]byte, now time.Time) error
	DisableTOTP(ctx context.Context, userID uuid.UUID) error
	// AdvanceTOTPStep records step only if it is newer than the last accepted one (false => replay).
	AdvanceTOTPStep(ctx context.Context, userID uuid.UUID, step int64) (bool, error)
	ReplaceBackupCodes(ctx context.Context, userID uuid.UUID, hashes [][]byte) error
	// UseBackupCode marks an unused code used (false => unknown or already used).
	UseBackupCode(ctx context.Context, userID uuid.UUID, hash []byte, now time.Time) (bool, error)

	CreateMFAChallenge(ctx context.Context, c *MFAChallenge) error
	MFAChallengeByHash(ctx context.Context, hash []byte, now time.Time) (*MFAChallenge, error)
	SetMFAEmailCode(ctx context.Context, id uuid.UUID, codeHash []byte, now time.Time) error
	// BumpMFAAttempt increments and returns the failed-attempt count.
	BumpMFAAttempt(ctx context.Context, id uuid.UUID) (int, error)
	// ConsumeMFAChallenge succeeds once (false => already used).
	ConsumeMFAChallenge(ctx context.Context, id uuid.UUID, now time.Time) (bool, error)
}

// Subscription is the billing view of an organisation.
type Subscription struct {
	OrgID                  uuid.UUID
	Tier                   string
	Cycle                  string
	Status                 string // trialing | active | past_due | cancelled | expired
	TrialEndsAt            *time.Time
	CurrentPeriodEnd       *time.Time
	ProviderSubscriptionID string
}

type Payment struct {
	ID                uuid.UUID
	OrgID             uuid.UUID
	UserID            *uuid.UUID
	Provider          string // razorpay | sandbox | bank_transfer
	Kind              string // order | subscription | invoice
	ProviderRef       string
	ProviderPaymentID string
	Plan              string
	Cycle             string
	Currency          string
	AmountMinor       int64
	TaxMinor          int64
	Method            string
	Status            string // created | paid | failed | refunded | awaiting_transfer
	FailureReason     string
	GSTIN             string
	BillingName       string
	CreatedAt         time.Time
	PaidAt            *time.Time
}

// Billing persists payments and the org's subscription state.
type Billing interface {
	SubscriptionFor(ctx context.Context, orgID uuid.UUID) (*Subscription, error)
	SetSubscription(ctx context.Context, s *Subscription) error
	CreatePayment(ctx context.Context, p *Payment) error
	PaymentByRef(ctx context.Context, provider, ref string) (*Payment, error)
	// MarkPaymentPaid transitions created -> paid once; false means it was already paid (idempotent webhooks).
	MarkPaymentPaid(ctx context.Context, id uuid.UUID, providerPaymentID, method string, now time.Time) (bool, error)
	MarkPaymentFailed(ctx context.Context, id uuid.UUID, reason string) error
	PaymentsForOrg(ctx context.Context, orgID uuid.UUID, limit int) ([]Payment, error)
}
