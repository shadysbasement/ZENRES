BEGIN;
CREATE TABLE IF NOT EXISTS aspn_products (
 owner_id text NOT NULL DEFAULT current_setting('aspn.owner'),
 id uuid NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 data jsonb NOT NULL CHECK ((data->>'stock')::int>=0 AND data->>'id'=id::text),
 updated timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,id)
);
CREATE TABLE IF NOT EXISTS aspn_sales (
 owner_id text NOT NULL DEFAULT current_setting('aspn.owner'),
 order_ref text NOT NULL,
 product uuid NOT NULL,
 price bigint NOT NULL CHECK(price>0),
 sold_at date NOT NULL DEFAULT current_date,
 PRIMARY KEY(owner_id,order_ref),
 FOREIGN KEY(owner_id,product) REFERENCES aspn_products(owner_id,id) ON DELETE CASCADE
);
ALTER TABLE aspn_sales ADD COLUMN IF NOT EXISTS campaign_id uuid;
CREATE INDEX IF NOT EXISTS product_orders ON aspn_sales(owner_id,product,sold_at);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['aspn_products','aspn_sales'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('DROP POLICY IF EXISTS owner_access ON %I',t);
 EXECUTE format($p$CREATE POLICY owner_access ON %I USING (owner_id=current_setting('aspn.owner',true)) WITH CHECK (owner_id=current_setting('aspn.owner',true))$p$,t);
 END LOOP;
END $$;
COMMIT;
