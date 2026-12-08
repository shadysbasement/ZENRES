-- ZENRES // 009 — shared short-lived auth state (OAuth PKCE state, passkey ceremonies, account-link tokens).
-- The auth service runs as several serverless instances, so this state can't live in process memory.
-- Additive and idempotent. The auth service also creates this table on start-up if it is missing.

CREATE TABLE IF NOT EXISTS auth_kv (
    k          TEXT PRIMARY KEY,
    v          BYTEA NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_kv_expires_at ON auth_kv (expires_at);
