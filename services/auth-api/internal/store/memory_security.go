package store

import (
	"bytes"
	"context"
	"sort"
	"time"

	"github.com/google/uuid"
)

// TrialLength is the no-card sandbox every new workspace starts with.
const TrialLength = 14 * 24 * time.Hour

type memBackup struct {
	hash []byte
	used bool
}

func (m *Memory) mfaLocked(id uuid.UUID) *MFAState {
	s, ok := m.mfa[id]
	if !ok {
		s = &MFAState{}
		m.mfa[id] = s
	}
	return s
}

func (m *Memory) MFAFor(_ context.Context, userID uuid.UUID) (*MFAState, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	cp := *m.mfaLocked(userID)
	cp.BackupRemaining = 0
	for _, b := range m.backup[userID] {
		if !b.used {
			cp.BackupRemaining++
		}
	}
	return &cp, nil
}

func (m *Memory) SetTOTPPending(_ context.Context, userID uuid.UUID, sealed []byte) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.mfaLocked(userID).TOTPPendingEnc = sealed
	return nil
}

func (m *Memory) EnableTOTP(_ context.Context, userID uuid.UUID, sealed []byte, hashes [][]byte, now time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	s := m.mfaLocked(userID)
	s.TOTPSecretEnc, s.TOTPPendingEnc, s.TOTPEnabledAt = sealed, nil, &now
	m.backup[userID] = toMemBackup(hashes)
	return nil
}

func (m *Memory) DisableTOTP(_ context.Context, userID uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.mfa[userID] = &MFAState{}
	delete(m.backup, userID)
	return nil
}

func (m *Memory) AdvanceTOTPStep(_ context.Context, userID uuid.UUID, step int64) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s := m.mfaLocked(userID)
	if step <= s.TOTPLastStep {
		return false, nil
	}
	s.TOTPLastStep = step
	return true, nil
}

func toMemBackup(hashes [][]byte) []memBackup {
	out := make([]memBackup, len(hashes))
	for i, h := range hashes {
		out[i] = memBackup{hash: h}
	}
	return out
}

func (m *Memory) ReplaceBackupCodes(_ context.Context, userID uuid.UUID, hashes [][]byte) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.backup[userID] = toMemBackup(hashes)
	return nil
}

func (m *Memory) UseBackupCode(_ context.Context, userID uuid.UUID, hash []byte, _ time.Time) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	codes := m.backup[userID]
	for i := range codes {
		if !codes[i].used && bytes.Equal(codes[i].hash, hash) {
			codes[i].used = true
			return true, nil
		}
	}
	return false, nil
}

func (m *Memory) CreateMFAChallenge(_ context.Context, c *MFAChallenge) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	c.ID = uuid.New()
	cp := *c
	m.mfaChall = append(m.mfaChall, &cp)
	return nil
}

func (m *Memory) MFAChallengeByHash(_ context.Context, hash []byte, now time.Time) (*MFAChallenge, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, c := range m.mfaChall {
		if bytes.Equal(c.TokenHash, hash) {
			if c.ConsumedAt != nil {
				return nil, ErrConsumed
			}
			if !now.Before(c.ExpiresAt) {
				return nil, ErrExpired
			}
			cp := *c
			return &cp, nil
		}
	}
	return nil, ErrNotFound
}

func (m *Memory) challenge(id uuid.UUID) *MFAChallenge {
	for _, c := range m.mfaChall {
		if c.ID == id {
			return c
		}
	}
	return nil
}

func (m *Memory) SetMFAEmailCode(_ context.Context, id uuid.UUID, codeHash []byte, now time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	c := m.challenge(id)
	if c == nil {
		return ErrNotFound
	}
	c.EmailCodeHash, c.EmailSentAt = codeHash, &now
	c.EmailSends++
	return nil
}

func (m *Memory) BumpMFAAttempt(_ context.Context, id uuid.UUID) (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c := m.challenge(id)
	if c == nil {
		return 0, ErrNotFound
	}
	c.Attempts++
	return c.Attempts, nil
}

func (m *Memory) ConsumeMFAChallenge(_ context.Context, id uuid.UUID, now time.Time) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c := m.challenge(id)
	if c == nil || c.ConsumedAt != nil {
		return false, nil
	}
	c.ConsumedAt = &now
	return true, nil
}

/* ---------------- billing ---------------- */

func (m *Memory) SubscriptionFor(_ context.Context, orgID uuid.UUID) (*Subscription, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.subs[orgID]
	if !ok {
		return nil, ErrNotFound
	}
	cp := *s
	return &cp, nil
}

func (m *Memory) SetSubscription(_ context.Context, s *Subscription) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	cp := *s
	m.subs[s.OrgID] = &cp
	if o, ok := m.orgs[s.OrgID]; ok {
		o.Tier = s.Tier
	}
	return nil
}

func (m *Memory) CreatePayment(_ context.Context, p *Payment) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, x := range m.payments {
		if x.Provider == p.Provider && x.ProviderRef == p.ProviderRef {
			return ErrConflict
		}
	}
	p.ID, p.CreatedAt = uuid.New(), time.Now()
	if p.Status == "" {
		p.Status = "created"
	}
	cp := *p
	m.payments = append(m.payments, &cp)
	return nil
}

func (m *Memory) PaymentByRef(_ context.Context, provider, ref string) (*Payment, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, p := range m.payments {
		if p.Provider == provider && p.ProviderRef == ref {
			cp := *p
			return &cp, nil
		}
	}
	return nil, ErrNotFound
}

func (m *Memory) MarkPaymentPaid(_ context.Context, id uuid.UUID, providerPaymentID, method string, now time.Time) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, p := range m.payments {
		if p.ID == id {
			if p.Status == "paid" {
				return false, nil
			}
			p.Status, p.ProviderPaymentID, p.Method, p.PaidAt = "paid", providerPaymentID, method, &now
			return true, nil
		}
	}
	return false, ErrNotFound
}

func (m *Memory) MarkPaymentFailed(_ context.Context, id uuid.UUID, reason string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, p := range m.payments {
		if p.ID == id && p.Status != "paid" {
			p.Status, p.FailureReason = "failed", reason
		}
	}
	return nil
}

func (m *Memory) PaymentsForOrg(_ context.Context, orgID uuid.UUID, limit int) ([]Payment, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []Payment
	for _, p := range m.payments {
		if p.OrgID == orgID {
			out = append(out, *p)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt.After(out[j].CreatedAt) })
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}
