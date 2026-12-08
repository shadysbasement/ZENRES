-- ZENRES // 008 — email one-time codes, authenticator-app (TOTP) 2FA, backup codes and membership billing.
-- Additive and idempotent so it can be applied to the live Neon database without downtime.

/* ---------------- multi-factor authentication ---------------- */

-- users.totp_secret_enc already exists (001). It now holds the AES-256-GCM sealed TOTP secret once 2FA is on.
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_enc BYTEA;      -- secret shown during setup, not yet confirmed
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled_at  TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step   BIGINT NOT NULL DEFAULT 0; -- replay guard: a code works once

CREATE TABLE IF NOT EXISTS user_backup_codes (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash  BYTEA NOT NULL,             -- SHA-256 of the normalised code
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, code_hash)
);

-- A pending second step: created after the password (or signup) and finished by a code.
CREATE TABLE IF NOT EXISTS mfa_challenges (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      BYTEA NOT NULL UNIQUE, -- SHA-256 of the opaque challenge token held by the browser
    purpose         TEXT NOT NULL CHECK (purpose IN ('login','verify_email')),
    email_code_hash BYTEA,                 -- SHA-256(token || code) of the last emailed 6-digit code
    email_sent_at   TIMESTAMPTZ,
    email_sends     INT NOT NULL DEFAULT 0,
    attempts        INT NOT NULL DEFAULT 0,
    expires_at      TIMESTAMPTZ NOT NULL,
    consumed_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS mfa_challenges_user_idx ON mfa_challenges (user_id, created_at DESC);

/* ---------------- membership billing ---------------- */

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'trialing';
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS trial_ends_at       TIMESTAMPTZ;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS current_period_end  TIMESTAMPTZ;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS provider_subscription_id TEXT;
DO $$ BEGIN
    ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_status_check
        CHECK (subscription_status IN ('trialing','active','past_due','cancelled','expired'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- Existing workspaces were created before billing existed: give them a fresh 14-day trial.
UPDATE organizations SET trial_ends_at = NOW() + INTERVAL '14 days' WHERE trial_ends_at IS NULL AND subscription_status = 'trialing';

CREATE TABLE IF NOT EXISTS billing_payments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id              UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    provider            TEXT NOT NULL CHECK (provider IN ('razorpay','sandbox','bank_transfer')),
    kind                TEXT NOT NULL CHECK (kind IN ('order','subscription','invoice')),
    provider_ref        TEXT NOT NULL,      -- Razorpay order_… / sub_… id, or our invoice number
    provider_payment_id TEXT,
    plan                TEXT NOT NULL CHECK (plan IN ('starter','growth','importer_hub')),
    cycle               TEXT NOT NULL CHECK (cycle IN ('monthly','annual')),
    currency            CHAR(3) NOT NULL,
    amount_minor        BIGINT NOT NULL CHECK (amount_minor > 0), -- paise / cents, tax-inclusive total
    tax_minor           BIGINT NOT NULL DEFAULT 0,
    method              TEXT,               -- card | upi | netbanking | wallet | emi | paylater | bank_transfer
    status              TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','failed','refunded','awaiting_transfer')),
    failure_reason      TEXT,
    gstin               TEXT,
    billing_name        TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at             TIMESTAMPTZ,
    UNIQUE (provider, provider_ref)
);
CREATE INDEX IF NOT EXISTS billing_payments_org_idx ON billing_payments (org_id, created_at DESC);
