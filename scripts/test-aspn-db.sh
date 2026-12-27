#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d)
trap 'pg_ctl -D "$root/db" -m fast stop >/dev/null || true; rm -rf -- "$root"' EXIT
initdb -D "$root/db" -A trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$root/db" -o "-k $root -c listen_addresses=''" -l "$root/server.log" start
psql -X -h "$root" -d postgres -v ON_ERROR_STOP=1 -q <<'SQL'
\i db/migrations/001_auth_and_pgp_vault.sql
\i db/migrations/002_zevra_core_platform.sql
\i db/migrations/009_aspn.sql
INSERT INTO users(email,full_name,auth_origin) VALUES ('a@example.invalid','Example','manual') RETURNING id AS uid \gset
INSERT INTO organizations(name,org_type,inbound_mail_slug) VALUES ('Example','buyer','local') RETURNING id AS oid \gset
INSERT INTO org_memberships(org_id,user_id,role) VALUES (:'oid',:'uid','owner');
CREATE ROLE aspn_test;
GRANT SELECT,INSERT ON aspn_campaigns,aspn_events TO aspn_test;
SET ROLE aspn_test;
BEGIN;
SET LOCAL app.current_org_id=:'oid';
SET LOCAL app.current_user_id=:'uid';
INSERT INTO aspn_campaigns(org_id,user_id,local_id,title,price_paise,layout)
VALUES (:'oid',:'uid',gen_random_uuid(),'Sample',500,'Classic') RETURNING token \gset
INSERT INTO aspn_events(org_id,user_id,token,event_kind,provider_id,payment_id,order_id,amount_paise)
VALUES (:'oid',:'uid',:'token','capture','p','p','o',500);
SELECT 1/(count(*)=1)::int FROM aspn_events;
SET LOCAL app.current_user_id='00000000-0000-0000-0000-000000000001';
SELECT 1/(count(*)=0)::int FROM aspn_campaigns;
SET LOCAL app.current_user_id=:'uid';
SET LOCAL app.current_org_id='00000000-0000-0000-0000-000000000002';
SELECT 1/(count(*)=0)::int FROM aspn_events;
COMMIT;
SELECT 1/(count(*)=0)::int FROM aspn_campaigns;
SQL
