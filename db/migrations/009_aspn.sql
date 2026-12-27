-- Staged only. Set both authenticated identities transaction-locally before access.
BEGIN;
CREATE TABLE aspn_campaigns (
    org_id uuid NOT NULL,
    user_id uuid NOT NULL,
    token uuid NOT NULL DEFAULT gen_random_uuid(),
    local_id uuid NOT NULL,
    title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 100),
    price_paise bigint NOT NULL CHECK (price_paise BETWEEN 1 AND 99999999900),
    layout text NOT NULL CHECK (layout IN ('Classic','Dark poster')),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (org_id,user_id,token),
    UNIQUE(org_id,user_id,local_id),
    FOREIGN KEY (org_id,user_id) REFERENCES org_memberships(org_id,user_id)
);
CREATE TABLE aspn_events (
    org_id uuid NOT NULL,
    user_id uuid NOT NULL,
    token uuid NOT NULL,
    event_kind text NOT NULL CHECK (event_kind IN ('capture','refund')),
    provider_id text NOT NULL CHECK (length(provider_id) BETWEEN 1 AND 100),
    payment_id text NOT NULL,
    order_id text NOT NULL,
    amount_paise bigint NOT NULL CHECK (amount_paise>0),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (org_id,event_kind,provider_id),
    FOREIGN KEY (org_id,user_id,token) REFERENCES aspn_campaigns(org_id,user_id,token),
    CHECK (event_kind <> 'capture' OR provider_id=payment_id)
);
CREATE UNIQUE INDEX aspn_one_capture ON aspn_events(org_id,order_id) WHERE event_kind='capture';
CREATE INDEX aspn_history ON aspn_events(org_id,user_id,token,payment_id);
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['aspn_campaigns','aspn_events'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format($policy$CREATE POLICY account_only ON %I
          USING (org_id=current_org() AND user_id=nullif(current_setting('app.current_user_id',true),'')::uuid)
          WITH CHECK (org_id=current_org() AND user_id=nullif(current_setting('app.current_user_id',true),'')::uuid)$policy$,t);
    END LOOP;
END $$;
COMMIT;
