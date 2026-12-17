-- Public pilot intake. Also created by auth-api at startup on serverless deployments.
CREATE TABLE IF NOT EXISTS pilot_requests (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    name TEXT NOT NULL,
    work_email TEXT NOT NULL,
    company TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    segment TEXT NOT NULL CHECK (segment IN ('critical-cooling', 'export', 'other')),
    plant_location TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL,
    consent_at TIMESTAMPTZ NOT NULL,
    consent_text_version TEXT NOT NULL,
    owner TEXT NOT NULL DEFAULT 'founder',
    status TEXT NOT NULL DEFAULT 'new',
    ip_hash TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT ''
);
