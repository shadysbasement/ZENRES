package store

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Postgres implementation of MFA and Billing (db/migrations/008_mfa_and_billing.sql).

func (p *Postgres) MFAFor(ctx context.Context, userID uuid.UUID) (*MFAState, error) {
	var s MFAState
	err := p.DB.QueryRow(ctx, `SELECT totp_secret_enc, totp_pending_enc, totp_enabled_at, totp_last_step,
		(SELECT COUNT(*) FROM user_backup_codes b WHERE b.user_id = u.id AND b.used_at IS NULL)
		FROM users u WHERE u.id = $1`, userID).Scan(&s.TOTPSecretEnc, &s.TOTPPendingEnc, &s.TOTPEnabledAt, &s.TOTPLastStep, &s.BackupRemaining)
	if err != nil {
		return nil, notFound(err)
	}
	return &s, nil
}

func (p *Postgres) SetTOTPPending(ctx context.Context, userID uuid.UUID, sealed []byte) error {
	_, err := p.DB.Exec(ctx, `UPDATE users SET totp_pending_enc=$2, updated_at=NOW() WHERE id=$1`, userID, sealed)
	return err
}

func (p *Postgres) EnableTOTP(ctx context.Context, userID uuid.UUID, sealed []byte, hashes [][]byte, now time.Time) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `UPDATE users SET totp_secret_enc=$2, totp_pending_enc=NULL, totp_enabled_at=$3, updated_at=NOW() WHERE id=$1`, userID, sealed, now); err != nil {
		return err
	}
	if err := replaceBackup(ctx, tx, userID, hashes); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func replaceBackup(ctx context.Context, tx pgx.Tx, userID uuid.UUID, hashes [][]byte) error {
	if _, err := tx.Exec(ctx, `DELETE FROM user_backup_codes WHERE user_id=$1`, userID); err != nil {
		return err
	}
	for _, h := range hashes {
		if _, err := tx.Exec(ctx, `INSERT INTO user_backup_codes (user_id, code_hash) VALUES ($1,$2)`, userID, h); err != nil {
			return err
		}
	}
	return nil
}

func (p *Postgres) DisableTOTP(ctx context.Context, userID uuid.UUID) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `UPDATE users SET totp_secret_enc=NULL, totp_pending_enc=NULL, totp_enabled_at=NULL, updated_at=NOW() WHERE id=$1`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM user_backup_codes WHERE user_id=$1`, userID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (p *Postgres) AdvanceTOTPStep(ctx context.Context, userID uuid.UUID, step int64) (bool, error) {
	tag, err := p.DB.Exec(ctx, `UPDATE users SET totp_last_step=$2 WHERE id=$1 AND totp_last_step < $2`, userID, step)
	return tag.RowsAffected() == 1, err
}

func (p *Postgres) ReplaceBackupCodes(ctx context.Context, userID uuid.UUID, hashes [][]byte) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := replaceBackup(ctx, tx, userID, hashes); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (p *Postgres) UseBackupCode(ctx context.Context, userID uuid.UUID, hash []byte, now time.Time) (bool, error) {
	tag, err := p.DB.Exec(ctx, `UPDATE user_backup_codes SET used_at=$3 WHERE user_id=$1 AND code_hash=$2 AND used_at IS NULL`, userID, hash, now)
	return tag.RowsAffected() == 1, err
}

func (p *Postgres) CreateMFAChallenge(ctx context.Context, c *MFAChallenge) error {
	return p.DB.QueryRow(ctx, `INSERT INTO mfa_challenges (user_id, token_hash, purpose, expires_at) VALUES ($1,$2,$3,$4) RETURNING id`,
		c.UserID, c.TokenHash, c.Purpose, c.ExpiresAt).Scan(&c.ID)
}

func (p *Postgres) MFAChallengeByHash(ctx context.Context, hash []byte, now time.Time) (*MFAChallenge, error) {
	var c MFAChallenge
	err := p.DB.QueryRow(ctx, `SELECT id, user_id, token_hash, purpose, email_code_hash, email_sent_at, email_sends, attempts, expires_at, consumed_at
		FROM mfa_challenges WHERE token_hash=$1`, hash).
		Scan(&c.ID, &c.UserID, &c.TokenHash, &c.Purpose, &c.EmailCodeHash, &c.EmailSentAt, &c.EmailSends, &c.Attempts, &c.ExpiresAt, &c.ConsumedAt)
	if err != nil {
		return nil, notFound(err)
	}
	if c.ConsumedAt != nil {
		return nil, ErrConsumed
	}
	if !now.Before(c.ExpiresAt) {
		return nil, ErrExpired
	}
	return &c, nil
}

func (p *Postgres) SetMFAEmailCode(ctx context.Context, id uuid.UUID, codeHash []byte, now time.Time) error {
	_, err := p.DB.Exec(ctx, `UPDATE mfa_challenges SET email_code_hash=$2, email_sent_at=$3, email_sends=email_sends+1 WHERE id=$1`, id, codeHash, now)
	return err
}

func (p *Postgres) BumpMFAAttempt(ctx context.Context, id uuid.UUID) (int, error) {
	var n int
	err := p.DB.QueryRow(ctx, `UPDATE mfa_challenges SET attempts=attempts+1 WHERE id=$1 RETURNING attempts`, id).Scan(&n)
	return n, notFound(err)
}

func (p *Postgres) ConsumeMFAChallenge(ctx context.Context, id uuid.UUID, now time.Time) (bool, error) {
	tag, err := p.DB.Exec(ctx, `UPDATE mfa_challenges SET consumed_at=$2 WHERE id=$1 AND consumed_at IS NULL`, id, now)
	return tag.RowsAffected() == 1, err
}

/* ---------------- billing ---------------- */

func (p *Postgres) SubscriptionFor(ctx context.Context, orgID uuid.UUID) (*Subscription, error) {
	var s Subscription
	var sub *string
	err := p.DB.QueryRow(ctx, `SELECT id, subscription_tier, billing_cycle, subscription_status, trial_ends_at, current_period_end, provider_subscription_id
		FROM organizations WHERE id=$1`, orgID).Scan(&s.OrgID, &s.Tier, &s.Cycle, &s.Status, &s.TrialEndsAt, &s.CurrentPeriodEnd, &sub)
	if err != nil {
		return nil, notFound(err)
	}
	if sub != nil {
		s.ProviderSubscriptionID = *sub
	}
	return &s, nil
}

func (p *Postgres) SetSubscription(ctx context.Context, s *Subscription) error {
	_, err := p.DB.Exec(ctx, `UPDATE organizations SET subscription_tier=$2, billing_cycle=$3, subscription_status=$4, trial_ends_at=$5,
		current_period_end=$6, provider_subscription_id=NULLIF($7,'') WHERE id=$1`,
		s.OrgID, s.Tier, s.Cycle, s.Status, s.TrialEndsAt, s.CurrentPeriodEnd, s.ProviderSubscriptionID)
	return err
}

const paymentCols = `id, org_id, user_id, provider, kind, provider_ref, COALESCE(provider_payment_id,''), plan, cycle, currency, amount_minor, tax_minor,
	COALESCE(method,''), status, COALESCE(failure_reason,''), COALESCE(gstin,''), COALESCE(billing_name,''), created_at, paid_at`

func scanPayment(row pgx.Row) (*Payment, error) {
	var x Payment
	err := row.Scan(&x.ID, &x.OrgID, &x.UserID, &x.Provider, &x.Kind, &x.ProviderRef, &x.ProviderPaymentID, &x.Plan, &x.Cycle, &x.Currency,
		&x.AmountMinor, &x.TaxMinor, &x.Method, &x.Status, &x.FailureReason, &x.GSTIN, &x.BillingName, &x.CreatedAt, &x.PaidAt)
	if err != nil {
		return nil, notFound(err)
	}
	return &x, nil
}

func (p *Postgres) CreatePayment(ctx context.Context, x *Payment) error {
	if x.Status == "" {
		x.Status = "created"
	}
	err := p.DB.QueryRow(ctx, `INSERT INTO billing_payments (org_id, user_id, provider, kind, provider_ref, plan, cycle, currency, amount_minor, tax_minor, method, status, gstin, billing_name)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NULLIF($11,''),$12,NULLIF($13,''),NULLIF($14,'')) RETURNING id, created_at`,
		x.OrgID, x.UserID, x.Provider, x.Kind, x.ProviderRef, x.Plan, x.Cycle, x.Currency, x.AmountMinor, x.TaxMinor, x.Method, x.Status, x.GSTIN, x.BillingName).
		Scan(&x.ID, &x.CreatedAt)
	if isUnique(err) {
		return ErrConflict
	}
	return err
}

func (p *Postgres) PaymentByRef(ctx context.Context, provider, ref string) (*Payment, error) {
	return scanPayment(p.DB.QueryRow(ctx, `SELECT `+paymentCols+` FROM billing_payments WHERE provider=$1 AND provider_ref=$2`, provider, ref))
}

func (p *Postgres) MarkPaymentPaid(ctx context.Context, id uuid.UUID, providerPaymentID, method string, now time.Time) (bool, error) {
	tag, err := p.DB.Exec(ctx, `UPDATE billing_payments SET status='paid', provider_payment_id=$2, method=COALESCE(NULLIF($3,''),method), paid_at=$4
		WHERE id=$1 AND status <> 'paid'`, id, providerPaymentID, method, now)
	if err != nil {
		return false, err
	}
	if tag.RowsAffected() == 0 {
		var exists bool
		if err := p.DB.QueryRow(ctx, `SELECT TRUE FROM billing_payments WHERE id=$1`, id).Scan(&exists); errors.Is(err, pgx.ErrNoRows) {
			return false, ErrNotFound
		}
		return false, nil
	}
	return true, nil
}

func (p *Postgres) MarkPaymentFailed(ctx context.Context, id uuid.UUID, reason string) error {
	_, err := p.DB.Exec(ctx, `UPDATE billing_payments SET status='failed', failure_reason=$2 WHERE id=$1 AND status <> 'paid'`, id, reason)
	return err
}

func (p *Postgres) PaymentsForOrg(ctx context.Context, orgID uuid.UUID, limit int) ([]Payment, error) {
	if limit <= 0 {
		limit = 50
	}
	rows, err := p.DB.Query(ctx, `SELECT `+paymentCols+` FROM billing_payments WHERE org_id=$1 ORDER BY created_at DESC LIMIT $2`, orgID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Payment
	for rows.Next() {
		x, err := scanPayment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *x)
	}
	return out, rows.Err()
}
