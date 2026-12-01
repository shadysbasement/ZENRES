-- Digital twin v2: the full reference plant (17 zones) with per-machine state for the owner's dashboard twin.
-- See docs/MVP_IMPLEMENTATION_PLAN.md §6.

-- Zones gain quality / utility / logistics types; geometry_3d.kind carries the 3D equipment preset.
ALTER TABLE factory_zones DROP CONSTRAINT IF EXISTS factory_zones_zone_type_check;
ALTER TABLE factory_zones ADD CONSTRAINT factory_zones_zone_type_check
    CHECK (zone_type IN ('production','packaging','office','warehouse','quality','utility','logistics'));
ALTER TABLE factory_zones ADD COLUMN alerts TEXT[] NOT NULL DEFAULT '{}';

-- Roads, boundary, gate and parking for the twin's site layer.
ALTER TABLE plants ADD COLUMN site_plan JSONB;

CREATE TABLE plant_assets (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id       UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    plant_id     UUID NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    zone_id      UUID NOT NULL REFERENCES factory_zones(id) ON DELETE CASCADE,
    asset_code   TEXT NOT NULL CHECK (length(asset_code) BETWEEN 1 AND 24),
    name         TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    asset_class  TEXT NOT NULL,
    make         TEXT,
    model        TEXT,
    rated_kw     NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (rated_kw >= 0),
    state        TEXT NOT NULL DEFAULT 'idle' CHECK (state IN ('run','idle','setup','down','off')),
    state_since  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    detail       TEXT CHECK (length(detail) <= 200),
    oee_pct      NUMERIC(5,2) CHECK (oee_pct BETWEEN 0 AND 100),
    meter_id     TEXT,
    meta         JSONB NOT NULL DEFAULT '{}'::jsonb,
    UNIQUE (plant_id, asset_code)
);
CREATE INDEX ON plant_assets (zone_id);

-- Append-only history of machine states (manual, floorbot, meter CSV, later an edge gateway).
CREATE TABLE asset_state_events (
    id           BIGSERIAL PRIMARY KEY,
    org_id       UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    asset_id     UUID NOT NULL REFERENCES plant_assets(id) ON DELETE CASCADE,
    state        TEXT NOT NULL CHECK (state IN ('run','idle','setup','down','off')),
    reason_code  TEXT CHECK (length(reason_code) <= 40),
    source       TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','floorbot','meter','gateway')),
    actor_user_id UUID,
    at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON asset_state_events (asset_id, at DESC);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['plant_assets','asset_state_events']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (org_id = current_org()) WITH CHECK (org_id = current_org())', t);
    END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE ON plant_assets TO zevra_app;
GRANT SELECT, INSERT ON asset_state_events TO zevra_app;
GRANT USAGE ON SEQUENCE asset_state_events_id_seq TO zevra_app;
