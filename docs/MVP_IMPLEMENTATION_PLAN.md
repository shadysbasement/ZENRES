# ZENRES Web App — MVP Implementation Plan

**Scope:** the authenticated web application (`apps/web-app`) and the services behind it (`services/auth-api`, `services/core-api`, `services/intel-worker`, `db/migrations`, `templates`).

It covers every product line the public site sells:

- **ZENRES Business** — the export operating system: costing, CAD and samples, production, inspections, compliance, customs, shipment and payment, plus ERP basics.
- **ZENRES Trace & FreightLink** — batch and container QR identities, the product passport and the backhaul network.
- **ZENRES Connect** — the verified supplier directory, RFQs and the Export Enterprise multi-plant hub.
- **ZENRES Carbon** — CBAM. It is already the deepest module, so this plan only hardens it.
- **Factory Digital Twin** — the 3D model of the plant that the owner sees on the dashboard.

**Date:** 1 December 2026. **Target:** a pilot-ready MVP in **16 weeks** (8 two-week sprints) with one design partner (the "Deccan Alloy Works" demo persona becomes a real pilot plant).

---

## 0. How to read this plan

| Section | What it answers |
|---|---|
| 1. MVP definition | What "done" means and what is deliberately out of scope |
| 2. Current state | What already exists in the repo, so nothing is rebuilt |
| 3. Architecture | How the pieces fit, and the rules every module follows |
| 4. Data model | Every new table and migration, in order |
| 5. Module specs | Screens, APIs, jobs and acceptance criteria for each module |
| 6. Digital twin | The reference factory, the 3D model and the live-data contract |
| 7. Cross-cutting | Auth, tenancy, entitlements, notifications, files, i18n, a11y, perf, security |
| 8. Integrations | Tally, ICEGATE, GST e-invoice / e-way bill, DGFT, banks, WhatsApp, mail |
| 9. Delivery | Sprint-by-sprint schedule, team, dependencies |
| 10. Quality | Test strategy, CI gates, demo-data parity |
| 11. Launch | Pilot onboarding, success metrics, risks |
| Appendix | Research sources for the factory layout |

Every module spec has the same parts: **Goal → Screens → Data → API → Jobs → Gating → Acceptance**.

---

## 1. MVP definition

### 1.1 The one-sentence MVP

> An Indian manufacturer-exporter can take one export order from **buyer enquiry → FOB quote → sample approval → production with a live Time & Action plan → inspections → compliance-checked documents → container dispatch with QR traceability → payment realised with e-BRC, RoDTEP and drawback claimed** inside ZENRES. While they do it, they see their factory live in the digital twin, the order's CBAM data is ready for the EU importer, and the freed truck is offered to the FreightLink network.

### 1.2 In scope for the MVP

| Line | MVP capability |
|---|---|
| Business | Buyers (light CRM), enquiries, costing sheets and FOB quotes, export orders, CAD and sample approvals, Time & Action plans, production batches, inspections (inline / midline / final / lab), compliance vault with renewals, export document generation (commercial invoice, packing list, certificate of origin draft, shipping-bill data sheet), shipment milestones, payment and realisation tracker (e-BRC, RoDTEP, drawback), inventory, finance (Tally sync), team and roles, inbox |
| Trace | Batch, container and shipment QR identities; scan events; product passport with public, partner and private views; label PDFs; revoke; hash-chained audit |
| FreightLink | Release a freed vehicle to the network; post loads; match (hard filters → ranking); itemised quote; explicit acceptance; pickup and delivery QR scans; digital POD; freight invoice to Tally |
| Connect | Verified supplier profile (from real data), searchable directory, RFQs in and out, quote response, RFQ → enquiry conversion; Export Enterprise multi-plant and multi-supplier hub |
| Carbon | Keep the existing modules. Add order-level and shipment-level CBAM packs, and import supplier data through Connect |
| Twin | A detailed 3D plant (section 6) with live zone and machine state, overlays, the 2D fallback, and manual and WhatsApp updates |
| Platform | Email/OTP auth, orgs, plants, roles, RLS tenancy, entitlements (Starter / Growth / Export Enterprise), billing via Razorpay subscriptions, notifications, audit log, file storage |

### 1.3 Explicitly out of scope (post-MVP)

- **Direct ICEGATE filing.** The MVP produces the shipping-bill data sheet and checklist; the customs broker (CHA) files the bill. Filing over an API needs ICEGATE registration and comes after the pilot.
- **Direct GST e-invoice / e-way bill API calls.** The MVP exports the JSON in the GSTN schema for upload. GSP integration comes later.
- **Bank APIs for e-BRC and IRM.** Data is entered or uploaded manually; DGFT's e-BRC data is imported from file.
- **Machine telemetry over OPC-UA, Modbus or MQTT.** The twin takes manual, WhatsApp and meter-CSV input in the MVP; the gateway comes later (the contract is defined in §6.6 so it can plug in).
- **Mobile native apps.** The web app is responsive and the floor uses WhatsApp.
- **Blockchain anchoring.** It stays behind `EnableAnchoring` and is off.
- **Multi-currency accounting ledgers.** Tally remains the system of record for books.

### 1.4 Non-negotiables carried over from the existing product

1. **Silent tier gating.** Unentitled modules never reach the DOM (`visible_modules` drives navigation).
2. **RLS on every tenant table.** `app.current_org` is set per transaction, and no query runs without it.
3. **Demo/live parity.** `src/lib/demo/seed.ts` and `services/core-api/cmd/seed-pilot` contain the same data. Every new module ships with seed data in both.
4. **Hash-chained evidence** for anything an auditor, buyer or customs officer may rely on.
5. **No auto-booking, no auto-filing, no auto-sending.** Every external action needs explicit, authorised user acceptance.
6. **Design system.** Use `packages/design` tokens and the existing UI kit (`src/lib/components/ui`). No new colour literals.

---

## 2. Current state (audit of the repo, Dec 2026)

### 2.1 What exists and is reusable

| Area | Where | State |
|---|---|---|
| Web app shell, nav, entitlements, hints, toasts, palette, bell | `apps/web-app/src/routes/(app)`, `src/lib/stores/workspace.svelte.ts`, `src/lib/entitlements` | Solid; demo + live modes |
| Dashboard (financials, deadlines, twin toggle) | `routes/(app)/dashboard` | Solid |
| Plants, zones | `routes/(app)/plants`, `plants/[id]/zones` | Basic list views |
| Products (CN SKUs, BOM, cost) | `routes/(app)/products` | Solid |
| Inventory, stock movements | `routes/(app)/inventory` | Basic |
| Finance + Tally CSV import, connector sync (release-gated) | `routes/(app)/finance`, `integrations/tally`, `core-api/internal/tally` | Solid |
| Inbox (mail ingestion, RFQ conversion) | `routes/(app)/inbox`, `intel-worker/app/mail.py` | Solid |
| Carbon: inputs, CBAM, exports (XML), audit (hash chain), simulator | `routes/(app)/carbon/*`, `core-api/internal/cbam`, `hashchain` | Deepest module |
| Trace: QR batch / container, label PDF, public verify | `routes/(app)/trace/qr`, `/api/v1/qr/*`, `/public/verify` | Solid core |
| FreightLink: marketplace, shipments, transporters, enterprise fleet | `routes/(app)/freight/*`, `core-api/internal/freight`, `intel-worker/app/backhaul.py` | UI + matching core |
| Connect, importer hub | `routes/(app)/connect`, `importer-hub` | Thin |
| Digital twin (5 box zones, SSE broker) | `components/factory3d/*`, `core-api/internal/twin` | Prototype; replaced by §6 |
| Ops vault (PGP super-admin) | `/api/v1/ops-vault/*` | Solid |
| Floorbot (WhatsApp shift updates) | `intel-worker/app/floorbot.py` | Parses line/batch/headcount |
| OCR (bills) | `intel-worker/app/ocr.py` | Growth tier |
| Typst templates | `templates/` | QR labels, CBAM pack |

### 2.2 Gaps against what the public site promises

The public site's eight-stage journey (`apps/web-public/src/lib/content.ts → JOURNEY`) is the contract. Today the web app covers Carbon, Trace and FreightLink, but the **Business export lifecycle is missing**:

| Journey stage | Promised | In web app today | Gap |
|---|---|---|---|
| 01 Costing | BOM + wastage + finishing + packing + inland freight → FOB quote with RoDTEP / drawback | Product cost breakdown only | Costing sheets, quotes, incentive engine |
| 02 CAD & sample | Prototype vs buyer CAD, finish log | — | Samples module with drawing versions and approvals |
| 03 Production | Time & Action plan to ex-factory date, delay flags | Batches with stages | Orders, T&A templates and plans, slippage engine |
| 04 Inspections | Inline / midline / final + drop tests, stamped and attached | — | Inspections module, checklists, AQL, lab reports |
| 05 Compliance | Sedex, EC, IEC, RCMC, AD code, LUT, ISPM-15 vault + renewals | Evidence vault for carbon only | Compliance vault with expiries, renewal drafts |
| 06 Customs & docs | Invoice, packing list, e-invoice, e-way bill, shipping bill, CoO | — | Document generator (Typst) + data validation |
| 07 FOB shipment | Factory → ICD → port → vessel, freed container to FreightLink | Freight shipments (domestic leg) | Export shipment milestones, B/L, LEO |
| 08 Payment | B/L held until funds land; e-BRC, RoDTEP, drawback | — | Receivables + realisation + incentive claims |

**Naming drift to fix in Sprint 1:** `TIER_LABEL.importer_hub` is still "EU Importer Hub" in the web app, but the public site calls the $499 tier **"Export Enterprise"** (for large-scale exporters). Rename the label in the web app, auth-api and Ops-vault copy. Keep the internal key `importer_hub` to avoid a data migration.

---

## 3. Architecture

### 3.1 Runtime

```
Browser (SvelteKit 2 / Svelte 5, Threlte 8)
   │  JWT (auth-api)        SSE /stream/plant/{id}
   ▼
core-api (Go, chi, pgx)  ──►  Postgres 16 (RLS, per-org)
   │  jobs (river queue in Postgres)
   ├─►  intel-worker (FastAPI): OCR, mail parse, floorbot, backhaul ranking, doc extraction
   ├─►  Typst renderer: documents, labels, passports, CBAM packs
   └─►  Object storage (S3-compatible, R2/MinIO): files, evidence, renders
```

**New in the MVP:**

- **A job queue.** Use `riverqueue/river` on the existing Postgres, so no new infrastructure is needed. It runs T&A slippage checks, renewal reminders, document renders, FX refresh and digest emails.
- **A file service.** Add a `files` table, presigned PUT/GET, a SHA-256 on upload and an anti-virus scan (ClamAV sidecar) before a file can be linked.
- **A rules engine** for RoDTEP / drawback rates and document checklists. Rules are versioned like the existing `cbam_rule_sets` and published from Ops-vault.

### 3.2 Module boundaries (core-api packages)

New Go packages under `services/core-api/internal/`:

| Package | Owns |
|---|---|
| `crm` | buyers, contacts, enquiries |
| `costing` | costing sheets, quotes, incentive rates |
| `orders` | export orders, lines, T&A templates/plans/milestones |
| `samples` | CAD drawings, sample rounds, approvals |
| `quality` | inspection plans, inspections, findings, lab reports |
| `compliance` | certificates, licences, renewals |
| `docs` | export document sets, generation, validation |
| `shipments` | export shipments, milestones, B/L, LEO |
| `receivables` | invoices, realisations, e-BRC, RoDTEP/drawback claims |
| `files` | uploads, scanning, linking |
| `assets` | plant assets (machines) for the twin |
| `jobs` | river workers |

Existing packages are extended, not replaced: `twin`, `freight`, `cbam`, `hashchain`, `tally`, `entitlements`, `rls`.

### 3.3 Rules every module follows

1. **Handler → service → store layering.** Handlers do no SQL.
2. **One transaction per request** via `s.tx`, which sets the RLS org.
3. **Idempotency keys** (`Idempotency-Key` header) on every POST that creates an external artefact: documents, quotes, bookings and claims.
4. **Activity log.** Every state change writes an `activity_records` row, and evidence-grade changes also get a hash-chain entry.
5. **Typed client.** `apps/web-app/src/lib/api/*.ts` is generated from an OpenAPI spec in `services/core-api/openapi.yaml` with `openapi-typescript`. No hand-written fetch shapes.
6. **Demo mode.** Every store method has a demo branch that mutates seed state and broadcasts over `BroadcastChannel`, the same pattern as `workspace.svelte.ts`.

---

## 4. Data model

The existing migrations 001–006 are kept. New migrations are listed in order; each one enables RLS with the standard `org_id = current_setting('app.current_org')::uuid` policy, and each one has a matching seed in `seed-pilot`.

### 007_digital_twin_v2.sql

- **Widen `factory_zones.zone_type`.** Add the types `'quality'`, `'utility'` and `'logistics'` to the existing four.
- **Add a `kind` to zones.** `geometry_3d` gains `kind` (the equipment preset: `casthouse`, `extrusion`, `ageing`, `anodize`, `powder`, `fabrication`, `dieshop`, `qc`, `packing`, `warehouse`, `dock`, `yard`, `office`, `canteen`, `utility`, `etp`, `gate`) and an optional `floors`.
- **`plant_assets`** holds the machines: `id, org_id, plant_id, zone_id, asset_code, name, asset_class, make, model, rated_kw, state (run|idle|setup|down|off), state_since, oee_pct, meter_id, meta jsonb`.
- **`asset_state_events`** is the history of asset states: `asset_id, state, reason_code, at, source (manual|floorbot|meter|gateway)`.
- **`plants.site_plan jsonb`** stores the roads, boundary, gate and parking used by the twin's site layer.

### 008_business_crm_costing.sql

- `buyers` — `id, org_id, name, country, currency, incoterm_default, payment_terms, eori, vat_no, risk_rating, created_by`.
- `buyer_contacts`.
- `enquiries` — `buyer_id, source (mail|connect|manual), subject, items jsonb, status (new|costing|quoted|won|lost), linked_rfq_id`.
- `costing_sheets` — `enquiry_id, product_id, version, currency, fx_rate, lines jsonb` (material, wastage %, labour, energy, finishing, packing, inland freight, CHA, port, overhead, margin), `fob_unit, cif_unit, incentive jsonb` (RoDTEP %, drawback %, value), `locked_at`.
- `quotes` — `enquiry_id, number, valid_until, incoterm, items jsonb, total, status (draft|sent|accepted|rejected|expired), pdf_file_id`.
- `incentive_rates` — `hs_code, scheme (rodtep|drawback_air|drawback_aas), rate_pct, cap_per_unit, unit, valid_from, valid_to, rule_set_version`. These are global (not tenant) and published from Ops-vault.

### 009_business_orders_tna.sql

- `export_orders` — `number, buyer_id, quote_id, po_number, po_file_id, incoterm, currency, total, ex_factory_date, eta_port, status (confirmed|in_production|inspection|ready|shipped|paid|closed|cancelled), lc_or_terms`.
- `order_lines` — `order_id, product_id, sku_buyer, qty, unit, unit_price, finish, packing_spec jsonb`.
- **Link batches to order lines:** `production_batches` gains `order_line_id`.
- `tna_templates` — `org_id, name, milestones jsonb[]` (each is `{code, name, offset_days_from_po | offset_days_before_exf, owner_role, depends_on}`).
- `tna_plans` — `order_id, template_id, baseline_jsonb`.
- `tna_milestones` — `plan_id, code, name, planned_date, forecast_date, actual_date, owner_user_id, status (pending|at_risk|late|done), evidence_file_id`.

### 010_business_samples_quality.sql

- `cad_drawings` — `order_line_id | product_id, version, file_id, buyer_approved_at`.
- `sample_rounds` — `order_line_id, round_no, type (proto|fit|pp|shipment), sent_at, courier_awb, buyer_feedback, status (preparing|sent|approved|rejected|revise)`, plus `finish_log jsonb`.
- `inspection_plans` — `order_id, stages jsonb` (inline / midline / final, AQL level, sample size, checklist id).
- `inspections` — `order_id, stage, inspector (user | third_party name), scheduled_at, done_at, lot_size, sample_size, aql, major/minor/critical counts, result (pass|fail|hold), report_file_id, signature_hash`.
- `inspection_findings` — `inspection_id, defect_code, severity, qty, photo_file_ids[]`.
- `lab_reports` — `order_id, test (drop|salt_spray|coating_thickness|tensile|lead_free), lab_name, nabl_cert_no, result, file_id`.

### 011_business_compliance.sql

- `compliance_documents` — `org_id, plant_id?, kind (iec|rcmc|gst|lut|ad_code|sedex|bsci|iso9001|iso14001|ec|cte|cto|fire_noc|factory_licence|ispm15|epr|udyam|other), number, issuer, issued_on, expires_on, file_id, status (valid|expiring|expired|missing), renewal_draft_file_id`.
- `compliance_requirements` maps what each **buyer or destination** needs (for example, an EU buyer needs Sedex SMETA 4P, ISPM-15 and REACH declarations) to drive checklists.

### 012_business_docs_shipments.sql

- `document_sets` — `order_id, shipment_id, status (draft|validated|final), validation jsonb`.
- `documents` — `set_id, kind (commercial_invoice|packing_list|coo_draft|sb_datasheet|einvoice_json|ewaybill_json|insurance|bl_draft|form_sdf|annex), number, version, file_id, hash, generated_from jsonb`.
- `export_shipments` — `order_id, mode (sea|air), cha_name, container_ids[] → qr_identities, port_of_loading (UN/LOCODE), port_of_discharge, vessel, voyage, etd, eta, sb_number, sb_date, leo_date, bl_number, bl_type (original|seaway|telex), bl_released_at`.
- `shipment_milestones` — `shipment_id, code (stuffed|gate_out|icd_in|customs_cleared|leo|loaded|sailed|arrived|delivered), at, source (manual|qr_scan|carrier_api), evidence_file_id`.

### 013_business_receivables.sql

- `export_invoices` — `order_id, shipment_id, number, date, currency, amount, due_date, status (open|part_realised|realised|written_off)`.
- `realisations` — `invoice_id, irm_number, bank, date, amount_fcy, fx_rate, amount_inr, charges`.
- `ebrc` — `invoice_id, ebrc_number, date, file_id`.
- `incentive_claims` — `shipment_id, scheme, claimable_inr, status (eligible|filed|credited|rejected), scrip_or_credit_ref, filed_at, credited_at`.

### 014_connect_v2.sql

- `connect_profiles` — `org_id, slug, headline, capabilities jsonb, certifications (from compliance_documents where public=true), capacity_tpm, verified_tier (basic|documented|audited), published`.
- `connect_rfqs` (exists) gains `buyer_org_id?, target_org_ids[], attachments, status`.
- `connect_quotes` — `rfq_id, supplier_org_id, items, total, valid_until, status`.
- `connect_messages` holds the RFQ thread messages.

### 015_platform_files_billing_notifications.sql

- `files` — `id, org_id, sha256, size, mime, storage_key, scan_status (pending|clean|infected), uploaded_by, linked_entity, linked_id`.
- `subscriptions` — `org_id, tier, razorpay_sub_id, status, current_period_end, seats`.
- `notification_prefs` — `user_id, channel (in_app|email|whatsapp), event_kind, enabled`.
- `notifications_v2` is a generalisation of `mail_messages_and_notifications`: `kind, entity, entity_id, title, body, severity, read_at`.

---

## 5. Module specifications

### 5.1 ZENRES Business

#### 5.1.1 Buyers & enquiries (light CRM)

**Goal.** Every order starts from a buyer and an enquiry, whether it came in by mail, through Connect or was typed in.

**Screens.**

- `/business/buyers`: a list with filters for country, status and risk.
- `/business/buyers/[id]`: profile, contacts, orders, receivables ageing and documents.
- `/business/enquiries`: a kanban of `new → costing → quoted → won/lost`.
- `/business/enquiries/[id]`: the request, attachments, linked costing sheets and the quote timeline.

**Data.** `buyers`, `buyer_contacts`, `enquiries` (008).

**API.**

- `GET/POST /buyers`, `GET/PATCH /buyers/{id}`
- `GET/POST /enquiries`, `PATCH /enquiries/{id}`
- `POST /notifications/{id}/convert-rfq` already exists. It is extended to create an **enquiry** rather than only an RFQ.

**Jobs.** `enquiry.stale`: an enquiry in `new` for more than 48 h triggers a hint and a notification.

**Gating.** All tiers. Starter is limited to 25 open enquiries.

**Acceptance.**

1. An inbound mail with a PDF RFQ can be converted into an enquiry in two clicks.
2. The buyer is auto-matched by email domain.
3. The enquiry shows the original mail.

#### 5.1.2 Costing & FOB quotes (Journey 01)

**Goal.** Build a defensible FOB price per line from the BOM, with export incentives counted.

**Screens.**

- **`/business/costing/[id]`** is a costing sheet editor:
  - The left column holds editable cost lines, prefilled from the product BOM, current inventory cost and energy cost.
  - The right column shows a live waterfall to the FOB unit price.
  - A toggle switches to CIF using freight estimates from FreightLink corridors.
  - Incentive lines (RoDTEP %, drawback %) are pulled from `incentive_rates` by HS code (the product's CN code truncated to 8 digits ITC-HS) and shown as "money back" below the price.
  - Margin can be entered as % or as an absolute value.
  - A version history shows a diff between versions.
- **`/business/quotes/[id]`** is the quote composer:
  - It takes lines from the locked costing sheets.
  - It sets Incoterm, validity and payment terms.
  - It renders a PDF via a Typst template, `templates/quote.typ`.
  - "Send" opens a prefilled mail draft. The user confirms before anything is sent.

**Rules.**

- FX comes from a daily RBI reference-rate job, `fx.refresh`, and is overridable per sheet.
- Wastage % is taken from the product's `wastage_pct`.
- Packing cost comes from a packing-spec calculator: crate volume × timber rate + ISPM-15 heat-treatment fee.

**API.**

- `POST /costing-sheets` (from enquiry + product), `PATCH /costing-sheets/{id}`, `POST /costing-sheets/{id}/lock`
- `POST /quotes`, `POST /quotes/{id}/render`, `POST /quotes/{id}/mark-sent`
- `GET /incentives?hs=`

**Acceptance.**

1. A costing sheet for ALB-6063 reproduces the product's `cost` breakdown ±0.5%.
2. Changing the aluminium LME input recalculates everything in under 100 ms (client-side).
3. A locked sheet is immutable and the hash is stored.
4. The quote PDF matches the screen totals.

#### 5.1.3 Export orders & Time & Action (Journey 03)

**Goal.** Turn an accepted quote into an order with a live T&A plan to the ex-factory date. Flag delays while there is still buffer to absorb them.

**Screens.**

- **`/business/orders`** is the order list, with status chips, ex-factory countdown and a red/amber/green T&A health indicator.
- **`/business/orders/[id]`** is the order cockpit, with these tabs:
  - **Overview:** lines, buyer, PO, Incoterm, value.
  - **T&A:** a Gantt chart built from the milestones, with drag-to-forecast (owner and admin roles only).
  - **Production:** batches linked to lines, with a progress bar per line and a link to the twin zone where each batch is.
  - **Samples**
  - **Inspections**
  - **Documents**
  - **Shipment**
  - **Payment**
  - **CBAM:** an order-level emissions pack.
  - **Activity**
- **`/business/tna-templates`** is the template editor. Default templates are seeded for:
  - aluminium profiles (31 milestones)
  - home-décor metalware (38 milestones)
  - textiles (42 milestones)

**Slippage engine.** The `tna.recompute` job runs on every milestone change and nightly:

- Each milestone's forecast = max(planned, dependency forecasts + lead time).
- A milestone becomes `at_risk` when the forecast is later than planned and the slack to ex-factory is under 3 days.
- It becomes `late` when the forecast passes the ex-factory date.

These states raise notifications (owner, merchandiser) and a dashboard deadline card.

**Batches.** "Create batches" on the Production tab splits each order line into production batches. Those are the same `production_batches` rows the twin and Carbon already use. Batches inherit the order number for QR.

**API.**

- `POST /orders` (from quote or manual), `PATCH /orders/{id}`
- `POST /orders/{id}/tna` (apply template), `PATCH /tna-milestones/{id}`
- `POST /orders/{id}/batches`

**Acceptance.**

1. Accepting a quote creates an order with a T&A plan in one step.
2. Moving "Raw material in-house" 5 days later turns the dependent milestones amber.
3. The dashboard shows the order at risk within 1 s.

#### 5.1.4 CAD & samples (Journey 02)

**Goal.** Before bulk production starts, the prototype is checked against the buyer's approved CAD and every finish is logged.

**Screens.**

- An order line → **Samples** tab lists the drawing versions:
  - PDF and DXF preview; DXF is rendered client-side with `dxf-viewer` as a lazy chunk.
  - Approve and reject actions record the buyer's approval with their name and email.
- **Sample rounds** each have:
  - photos
  - a finish log (powder-coat RAL code, anodising thickness µm, antique finish recipe)
  - the courier AWB
  - buyer feedback
- A **"Golden sample"** flag locks the reference.

**Rule.** Bulk batches cannot move to `in_production` until a PP or approved sample exists for that line. Owners can override with a mandatory reason, and the override is logged.

**Acceptance.**

1. Uploading a DXF shows the outline and its dimensions.
2. An approval writes a hash-chain entry.
3. A batch start without an approved sample shows the gate.

#### 5.1.5 Inspections & lab tests (Journey 04)

**Goal.** Inline, midline and final inspections, plus accredited lab tests, are each stamped, timed and attached to the order.

**Screens.**

- **`/business/inspections`** is a calendar and list.
- **The inspection form** is mobile-first, because it is used on the floor on a phone:
  - It has a checklist, AQL sample size computed from ISO 2859-1 (lot size + level II), and defect counters for critical, major and minor.
  - It accepts photos.
  - It ends with a sign-off.
- **The result** is auto-computed against the AQL accept/reject numbers.
- **The report PDF** is rendered with Typst.
- **Lab reports** are uploaded with the lab's NABL certificate number. The tests are drop test (ISTA 2A for cartons), coating thickness, salt spray and tensile.

**Twin link.** A failed or held inspection puts the zone (QC-LAB or the batch's zone) in an **alert** state on the twin.

**Acceptance.**

1. Entering lot size 3,200 at AQL 2.5 gives sample size 125 and accept/reject 7/8.
2. A failed final inspection blocks the document set from being finalised.

#### 5.1.6 Compliance vault (Journey 05)

**Goal.** Every licence and certificate is in one place, and renewals are drafted before they lapse.

**Screens.**

- **`/business/compliance`** is a grid of compliance kinds with a status for each: valid, expiring in 60 days or less, expired, or missing.
- **Each kind** shows:
  - the document number, issuer, dates and file
  - the renewal checklist
  - a "Draft renewal" button that generates a cover letter and a document bundle
- **A buyer-requirement matrix** shows, for each buyer and destination, which documents are required and which are missing.

**Jobs.** `compliance.expiry` runs daily and sends notifications at 60, 30, 7 and 0 days before expiry.

**Seed.** The documents named on the public site: IEC, RCMC (EEPC), AD code, LUT (FY), Sedex SMETA, Environmental Clearance / CTO, ISPM-15 registration, Udyam, GST.

**Acceptance.**

1. A LUT that expires on 31 March shows as amber from 30 January.
2. The document set for an EU order lists ISPM-15 as required and links the file.

#### 5.1.7 Customs & export documents (Journey 06)

**Goal.** Generate the full document set from one order, and validate it before the customs broker (CHA) files.

**Documents** are Typst templates under `templates/export/`:

- commercial invoice (with the LUT declaration or IGST-paid wording)
- packing list (per container, per crate, with net and gross weights)
- certificate of origin draft (non-preferential; EEPC or FIEO format)
- shipping-bill data sheet (all fields the CHA needs: RoDTEP and drawback declarations, scheme codes, AD code, IEC, HS, FOB in INR and FCY)
- e-invoice JSON (GSTN schema v1.1, `SupTyp = EXPWOP` or `EXPWP`)
- e-way bill JSON
- insurance declaration
- annexures

**Validation** runs before a set can be finalised, and each failed rule is shown inline with a fix link:

- HS code is consistent across documents.
- Weights add up to within 0.5%.
- Invoice totals match the order and the realisation currency.
- The IEC and AD code are present and valid.
- The LUT is valid for the date.
- Each container's QR is linked to the batches being shipped.

**API.**

- `POST /document-sets` (from order + shipment), `POST /document-sets/{id}/validate`, `POST /document-sets/{id}/finalise`
- `GET /documents/{id}.pdf`

**Acceptance.**

1. Generating the set for order EO-2026-014 produces 7 PDFs and 2 JSON files in under 10 s.
2. Changing a crate weight invalidates the set.
3. The e-invoice JSON passes the GSTN JSON schema validator in CI.

#### 5.1.8 FOB shipment (Journey 07)

**Goal.** Track the shipment from factory to ICD to port to vessel, and hand the freed container or truck to FreightLink.

**Screens.** The order's Shipment tab:

- **A milestone rail** with these stages: stuffed (QR scan) → gate-out → ICD-in → customs cleared → LEO → loaded → sailed → arrived.
- **For each container:** container number, seal number, linked batch QRs and the stuffing photos.
- **B/L status:** draft → original issued → held → released, with the timestamp of the release.
- **On delivery to ICD or port**, the "Release vehicle to network" CTA is shown. It creates a FreightLink capacity listing prefilled with location, time window, vehicle type and payload. **The user confirms the listing; it is never auto-listed.**

**Sources.** Manual entry and QR scans in the MVP. Carrier and port APIs are post-MVP; the `source` column is ready for them.

**Acceptance.**

1. Scanning the container QR at stuffing time stamps the `stuffed` milestone and shows it in Trace.
2. Release-to-network creates a listing that is visible in `/freight/marketplace` for Growth+ tiers.

#### 5.1.9 Payment & realisation (Journey 08)

**Goal.** The original B/L stays with the exporter until funds land; then e-BRC, RoDTEP and drawback are filed and the order cycle closes.

**Screens.**

- **`/business/receivables`** shows ageing buckets by buyer and currency, plus a FEMA 9-month realisation deadline tracker. Realisation must happen within 9 months of shipment, and the screen flags at 6 months.
- **Invoice detail** covers:
  - realisations (IRM number, amount, FX, bank charges)
  - the e-BRC upload or import
  - the incentive claim status
- **B/L release guard.** Marking the B/L "released" with an unpaid balance on a non-LC order requires owner confirmation, with a warning that shows the exposure.

**Incentive engine.**

- Claimable RoDTEP and drawback are computed per shipping bill from `incentive_rates` × FOB.
- Claims are tracked through `eligible → filed → credited`.

**Tally.** Realisations post a receipt voucher to the Tally sync queue (existing `tally` package).

**Acceptance.**

1. An order is `closed` only when invoice realised + e-BRC present + claims filed or waived.
2. The dashboard "cash" card includes pending incentive credits.

#### 5.1.10 ERP basics (existing, extended)

- **Inventory:**
  - Add lot and heat numbers for billets.
  - Add reservations against order lines.
  - Add a reorder suggestion that uses the open orders' BOM explosion.
- **Finance:** add export vs domestic margin by order, and receivables from 5.1.9.
- **Team & roles:** see the full role list in §7.2. Roles are enforced in core-api middleware (`requireRole`) and hidden in the UI.
- **Inbox:** add classification of mail into enquiry, buyer PO, bank advice (IRM), CHA update and compliance renewal, with a suggested action on each. Parsing is done by `intel-worker/mail.py`.

### 5.2 ZENRES Trace (QR traceability + passport)

**What exists:** QR identities for batches and containers, links between them, a label PDF, revoke, public verify, and a release-gated anchor.

**MVP additions.**

1. **Shipment-level QR**, so the hierarchy runs container → shipment → order.
2. **Scan events from the field.**
   - `/s/{token}` is a mobile scan page.
   - Signed-in staff can record `stuffed`, `gate_out` or `delivered` with geo (only with consent) and a photo.
   - The public sees the passport.
3. **The product passport has three views**, defined in `PASSPORT_DEMO` on the public site:
   - **public:** manufacturer, product, CN, batch, production date, carbon badge, verification tier
   - **partner** (authenticated buyer or importer): adds the linked batches, dispatch milestones, transport docs and calculation summary
   - **private:** adds the BOM, precursor lots, meter evidence, costing and hash trail

   Field-level visibility is enforced **server-side** in `publicVerify`.
4. **Bulk label printing.** A Typst sheet of 24 labels on A4, plus a 4×6" thermal ZPL export.
5. **Audit.** Each scan appends to `qr_events` and the hash chain. `/carbon/audit/verify` is extended to cover QR events.

**Acceptance.**

1. Scanning a container QR on a phone while signed out shows only public fields.
2. Signed in as the importer, the same scan shows partner fields.
3. Tampering with a `qr_events` row fails the chain verify.

### 5.3 FreightLink (Trace & FreightLink pillar)

**What exists:** the marketplace, shipments and transporters screens, the matching core (`freight.go` and `backhaul.py`), and the enterprise fleet.

**MVP additions**, aligned to `FREIGHT_STAGES` on the public site:

1. **Release to network** from export shipments (5.1.8) and from transporter vehicles.
2. **Demand posting** by any network shipper: pickup radius, weight, dimensions and cargo type.
3. **Matching:**
   - First, **hard filters**: location radius, time window, payload, vehicle type, cargo rules, and valid documents (RC, insurance, permit, driver licence expiry pulled from the compliance-like `transporter_docs`).
   - Then **ranking** by detour km, availability, quote and reliability score.
   - Scores are shown with their reasons.
4. **An itemised quote** covering base, tolls, loading/unloading, GST and the platform fee (disclosed), plus cancellation terms. Booking needs explicit acceptance by an authorised user. **No auto-booking.**
5. **Execution:**
   - A pickup QR scan, then GPS only if the carrier opts in, then the delivery QR scan, then a digital POD (signature and photo).
6. **Invoicing.** The freight invoice is synced to the booker's Tally.
7. **Disputes:** the existing `freight_disputes` table plus a simple resolution flow, run from Ops-vault.

**Gating:** `freightlink_core` (Growth+) and `freightlink_enterprise_fleet` (Export Enterprise).

**Acceptance.** An end-to-end demo works:

1. A truck is released at JNPT.
2. A load is matched within 25 km.
3. The quote is accepted.
4. The pickup and delivery scans are recorded.
5. The POD is captured and a voucher appears in the Tally queue.

### 5.4 ZENRES Connect

**Goal.** A verified directory where EU and global buyers find suppliers by real, evidenced capability, and the supplier's RFQs flow straight into Business.

**Screens.**

- **`/connect` (supplier side):**
  - Edit the Connect profile: headline, capabilities, machines (pulled from `plant_assets`), capacity, and certifications (pulled from the compliance vault and marked public).
  - Preview the profile.
  - The RFQ inbox, quote composer and message threads.
- **`/connect/directory` (buyer side):**
  - Search by CN or HS code, process (extrusion, casting, powder coating), certification, capacity, country and carbon intensity band.
  - Profile cards with a **verification tier**:
    - **basic:** a verified IEC
    - **documented:** compliance docs on file
    - **audited:** a hash-verified Carbon and Trace history
- **RFQ flow:**
  1. The buyer posts an RFQ to one or many suppliers.
  2. Each supplier gets an enquiry in Business automatically (5.1.1).
  3. The supplier sends a quote from the costing sheet.
  4. The buyer compares quotes side by side.
- **`/importer-hub` (Export Enterprise):** a multi-supplier dashboard, consolidated CBAM XML, supplier benchmarking and bulk invite. These exist and are restyled to the new naming.

**Data.** `connect_profiles`, `connect_rfqs`, `connect_quotes` and `connect_messages` (014).

**API.**

- `GET/PUT /connect/profile`
- `GET /connect/directory?q=&cn=&process=&cert=`
- `POST /connect/rfqs`, `POST /connect/rfqs/{id}/quotes`, `GET /connect/rfqs/{id}/thread`

**Trust & safety.** Contact details stay hidden until both sides agree. Messages are rate-limited. Report and abuse handling goes to Ops-vault.

**Acceptance.**

1. Publishing a profile shows only fields marked public.
2. A buyer RFQ creates an enquiry at the supplier in under 2 s.
3. The quote PDF is the same as Business's.

### 5.5 ZENRES Carbon (hardening only)

**Order-level CBAM pack.**

- It reports emissions per order line, from batch-level direct, indirect and precursor emissions.
- It is exported as the EU CBAM XML plus a PDF summary for the importer.
- It is shared through Connect partner access.

**Supplier precursor import.**

- When a precursor supplier is also on ZENRES, the precursor emission factor is pulled through Connect, with consent.
- Data quality is marked `supplier_reported`.

**Twin link.** The emissions overlay uses `plant_assets.rated_kw` × state to estimate kW when there is no meter.

**Rule sets.** Keep publishing `cbam_rule_sets` from Ops-vault and add the 2027 definitive-period default values.

---

## 6. Factory Digital Twin (owner dashboard)

### 6.1 Purpose

The owner opens the dashboard and sees **their factory** in 3D. It shows:

- which lines are running, idle or down
- how many people are on shift in each zone
- what each zone is drawing in kW, and the CO₂ that implies
- which batches and orders are where
- which container is being stuffed at which dock
- what needs attention (a held inspection, low stock, an at-risk T&A)

One click on a zone opens the zone inspector with the operational detail and actions.

### 6.2 Research: what public layouts exist

We searched for open-source or public floor plans of export factories. The findings:

- **No public BIM/IFC model of an Indian export factory exists.**
  - Open IFC sample sets (the IfcOpenShell/FreeCAD samples, TUM's CC-BY student models, the `viktor-platform/ifc-sample-models` repo and WBDG's sample office) are offices and generic buildings, not plants.
  - Indian MSME Detailed Project Reports (NIIR, IMARC, UP MSME 1-Connect) describe the process, machinery and capacity (for example a 5.5–10 t/day extrusion unit) but keep the layout drawings in paid reports.
- **The process flow and equipment line-up are public.**
  - Light Metal Age, SMS group and Granco Clark press-line write-ups, plus the US7533552B2 patent, give the extrusion line order: billet heater → hot log shear → press → puller → lead-out (≈20 m) → run-out/cooling table (≈40–50 m) → stretcher → finish saw → stacker → ageing oven.
  - Powder-coating vendor and NIIR material gives the coating line order: pretreatment → dry-off → booth → cure oven → cool → unload, on an overhead conveyor loop.
  - Indian extruders' facility pages (Global Aluminium, JM Aluext, Hindalco, Maan, Galco) confirm the standard in-house value-add set: billet casting, 1,000–2,750 t presses, anodising, powder coating, machining and die shop.
  - The Moradabad cluster material (EPCH, MHSC) confirms the finishing, testing and coating stack that metal home-décor exporters need.

So the twin is a **reference layout synthesised from those public process sources**, sized to a typical MIDC plot, not a copy of any real plant. It is generic enough that a pilot's real layout replaces it by editing `factory_zones` and `plant_assets`. A later step adds an upload of the plant's own DXF to trace zones.

### 6.3 Reference plant: Deccan Alloy Works, Chakan MIDC

**Site.** The plot is ≈170 m × 100 m (≈1.7 ha). It is entered from the MIDC road on the south side. An internal ring road gives truck access to the raw-material yard (west) and the dispatch docks (east). The flow runs **west → east** (raw → finished) and then **south** to dispatch.

| Code | Zone | Type / kind | Key equipment modelled |
|---|---|---|---|
| YARD-RM | Ingot & scrap yard | warehouse / yard | Ingot stacks, scrap bins, weigh scale, forklift |
| PROD-A | Cast house — melting & billet casting | production / casthouse | 2 melting furnaces, holding furnace, launder, DC caster pit, homogenising oven, billet saw, billet stacks |
| EXT-1 | Extrusion hall — Press 1 (1,800 t) and Press 2 (1,100 t) | production / extrusion | Per line: billet log heater, log shear, press, puller, 40 m run-out table, cooling fans, stretcher, cooling bed, finish saw, stacker. Gantry crane |
| DIE-SHOP | Die shop | production / dieshop | Die ovens, nitriding furnace, die racks, CNC |
| AGE-1 | Ageing ovens | production / ageing | 2 ageing ovens with baskets on rails |
| SUR-AN | Anodising line | production / anodize | Tank row (degrease, etch, anodise, colour, seal, rinses), overhead hoist, rectifiers |
| SUR-PC | Powder-coating line | production / powder | Pretreatment tunnel, dry-off oven, 2 booths, cure oven, overhead conveyor loop with hanging profiles |
| PROD-B | Fabrication — CNC & wire drawing | production / fabrication | CNC machining centres, wire-drawing block, coilers |
| QC-LAB | Quality lab | quality / qc | Spectrometer, UTM, coating thickness gauge, drop-test rig |
| PACK-1 | Packing & crating | packaging / packing | Film wrappers, ISPM-15 crate build tables, strapping, crates |
| WH-MAIN | FG warehouse | warehouse / warehouse | Cantilever racks, rooftop solar |
| DOCK-1 | Dispatch docks — container stuffing | logistics / dock | 3 dock bays, 40' containers on trailers, forklifts |
| OFF-ADMIN | Admin block & buyer showroom | office / office | G+2 block, glazing, showroom |
| CANTEEN | Canteen & welfare | office / canteen | Single storey with a shaded seating area |
| UTIL | Utilities | utility / utility | 33 kV substation and transformer, 2 DG sets, compressor house, cooling tower |
| ETP | Effluent treatment plant | utility / etp | Equalisation, neutralisation, clarifier and sludge-bed tanks (anodising effluent) |
| GATE | Security gate & weighbridge | logistics / gate | Gate house, boom barrier, 60 t weighbridge |

**Site furniture:** a compound wall, internal roads, parking (cars and two-wheelers), a tree belt (a green-belt condition in the MIDC CTO), animated trucks (gate ↔ yard with ingots, gate ↔ docks with containers) and animated forklifts.

**Legacy codes:** PROD-A, PROD-B, PACK-1, WH-MAIN and OFF-ADMIN are kept. The floorbot parses "line A/B" into these codes, and existing batches, tests and the SSE broker reference them.

### 6.4 What the 3D model shows (MVP)

- **Buildings in cut-away ("dollhouse") style.** Each building is a slab with portal-frame columns, roof trusses and a translucent roof, and low walls, so the equipment inside is visible from the bird's-eye view.
- **Procedural equipment per `kind`.** It animates as follows:
  - glowing billets travel heater → press
  - profiles slide down the run-out table
  - the gantry crane traverses
  - powder-coat hangers loop on the conveyor
  - the anodising hoist dips
  - film wrappers spin
  - forklifts and trucks move along paths
  - DG exhaust smoke appears only when the DG is running
- **Machine state beacons** on each asset: run = blue, idle = grey, setup = violet, down = rose. They come from `plant_assets.state`.
- **Overlays:** Workers (headcount / target), Status (assets running / total + alerts), Energy (kW and tCO₂e/h), Orders (batches and SKUs in the zone), and Clean.
- **Camera presets:** Site, Cast house, Extrusion, Finishing, Packing & dispatch, Utilities, and Top-down CAD. Orbit, zoom and click-to-select also work.
- **Two looks:** Studio (dark) and CAD (light). The 2D blueprint fallback is used for no-WebGL2 and low-power devices, and it uses the same layout data.
- **Performance budget:**
  - ≤ 1,500 draw calls; repeated items are instanced
  - first frame in under 1.5 s on an M1 or mid-range Android
  - the 3D chunk is lazy-loaded only when the twin is opened
  - frames are capped while the canvas is out of view

### 6.5 Data contract

```ts
Zone {
  id, code, name, type, kind,          // type = business semantics, kind = 3D preset
  pos:[x,0,z], size:[w,h,d],           // metres, site-centred, +x east, +z south
  supervisor, active_workers, shift_target_workers, live_power_kw, fuel_lph,
  status: 'ok'|'attention'|'alert',    // derived server-side from assets + inspections + stock
  assets: Asset[]
}
Asset { id, code, name, class, state:'run'|'idle'|'setup'|'down'|'off', rated_kw, oee_pct?, detail? }
```

- `GET /plants/{id}/digital-twin` returns `{ plant, site_plan, zones[] }`, with the assets embedded.
- `GET /stream/plant/{id}` (SSE) sends `zone` patches, `asset` state changes, `batch` progress and `alert` events.
- `PATCH /zones/{id}/live-state` exists. `PATCH /assets/{id}/state` is new, with a reason code.

### 6.6 Delivered in this change (Sprint 1 head start)

- `apps/web-app/src/lib/components/factory3d/`: the 17-zone plant above, with:
  - site layer (`Site.svelte`, `site.ts`): roads, wall, green belt, parking, animated trucks and forklift
  - cut-away building shells (`Building.svelte`)
  - procedural equipment per kind (`equip/*.svelte`)
  - machine beacons (`Beacon.svelte`)
  - shared geometry and materials (`kit.ts`)
  - five overlays, seven camera presets, a "Needs attention" list, plant KPIs, and the 2D site-plan fallback
- The zone inspector lists each zone's machines with run / idle / setup / down controls. Changes broadcast across tabs in demo mode and go to `PATCH /api/v1/assets/{id}/state` in live mode.
- `db/migrations/007_digital_twin_v2.sql`: widened zone types, `alerts`, `plants.site_plan`, `plant_assets`, `asset_state_events` (with RLS).
- `core-api`:
  - the twin endpoint returns `kind`, `alerts` and the embedded `assets`
  - the new asset-state endpoint logs an event and publishes over SSE
  - `seed-pilot` mirrors the 17 zones and 57 machines
- The animation pauses off-screen. `?still=1` or reduced-motion freezes it for screenshot tests.

### 6.7 Live data sources (in order of rollout)

1. **Manual:** the zone inspector, which already sets headcount, plus asset state toggles.
2. **WhatsApp floorbot:**
   - Existing: "Line A batch A-104 +4.2 t, 11 people".
   - New grammar: "Press 2 down die change", "DG on", "Kiln/oven 1 idle". These map to asset state events.
3. **Meter CSV:** a daily MSEDCL HT meter export plus DG run-hours, used for zone kW apportioned by `rated_kw` × run-time.
4. **Post-MVP gateway:** an edge box (Modbus/OPC-UA → MQTT → `core-api /ingest/telemetry`) with the same event shape, so nothing changes in the UI.

---

## 7. Cross-cutting requirements

### 7.1 Auth & onboarding

- **Sign-in:** email + OTP via auth-api (exists). Google Workspace SSO is post-MVP.
- **Onboarding wizard** (`/onboarding`):
  1. Company: GSTIN lookup prefills name and address; IEC.
  2. Plant(s): address, grid region, and a zone template. "Aluminium extrusion", "Metal home décor" and "Textiles" each create the zones and assets of a reference layout.
  3. Products: CN codes; import from a Tally stock items CSV.
  4. Invite team.
  5. Connect Tally.
  6. Choose a plan.
- **Owner checklist on the dashboard**, which uses the existing `hintEngine`.

### 7.2 Tenancy, roles & permissions

- RLS on every new table (see §4), plus an integration test in `rls_integration_test.go` for each table: a cross-org read returns 0 rows.
- **Roles:**
  - owner
  - admin
  - merchandiser (orders, T&A, samples)
  - production (batches, twin, inventory)
  - quality (inspections, lab)
  - accounts (finance, receivables, Tally)
  - logistics (shipments, freight)
  - compliance (vault, carbon)
  - viewer
  - external partner (importer / buyer: passport partner view, RFQ threads only)
- **Enforcement:**
  - The permission matrix lives in `services/core-api/internal/authz/matrix.go`.
  - The same matrix is generated to `apps/web-app/src/lib/authz.ts`.

### 7.3 Entitlements & billing

| Tier (internal key) | Public name | Price | Adds |
|---|---|---|---|
| `starter` | MSME Starter | as per site | Business core (orders ≤ 10 open, 1 plant, 5 SKUs), Trace, Carbon basic, Connect profile |
| `growth` | MSME Growth | as per site | Unlimited orders, 3 plants, T&A templates, inspections with AQL, compliance renewals, OCR, floorbot, FreightLink core, CBAM Article 9 |
| `importer_hub` | **Export Enterprise** | $499 | Unlimited plants, multi-supplier hub, consolidated CBAM XML, benchmarking, fleet, AI backhaul bulk, priority support |

- **New capabilities** in `manifest.ts` and `entitlements.go`:
  - `business_orders`
  - `tna_engine`
  - `inspections_aql`
  - `compliance_renewals`
  - `export_docs`
  - `receivables_incentives`
  - `twin_assets`
- **Billing:**
  - Razorpay Subscriptions in INR, and Stripe for USD for overseas Export Enterprise customers.
  - Webhooks update the `subscriptions` table.
  - Dunning sends three reminders and then downgrades to read-only (never deletes).

### 7.4 Notifications

- **One `notify()` service** with three channels: in-app (bell, exists), email (Postmark/SES) and WhatsApp (Gupshup/Meta Cloud API, template messages only).
- **Per-user preferences** (`notification_prefs`).
- **Daily digest** at 08:30 IST: orders at risk, expiring compliance, receivables over due, and twin alerts.

### 7.5 Files & documents

- **All uploads go through `files`:**
  - a presigned PUT
  - a SHA-256 hash
  - a ClamAV scan
  - linking happens only once the file is clean
- **Generated documents** are stored with the hash of their input JSON, so any document can be regenerated and checked.

### 7.6 Internationalisation & formats

- The UI is in English for the MVP; strings are extracted with `svelte-i18n` so Hindi and Marathi can follow.
- Numbers use Indian grouping for INR (₹12,34,567) and international grouping for FCY.
- Dates are shown in IST and stored in UTC.

### 7.7 Accessibility & UX

- **WCAG 2.2 AA:**
  - keyboard paths for every action, including the twin (zones are focusable in the 2D fallback and listed in an accessible zone table next to the 3D view)
  - a reduced-motion setting is respected (the existing `appearance.motion`)
- Mobile-first for the floor flows: inspections, scans and the floorbot web fallback.

### 7.8 Performance budgets

- App shell under 150 KB gzipped JS. Each route chunk under 80 KB; the twin chunk is lazy and under 350 KB.
- API p95 under 250 ms for reads and under 600 ms for writes. Document rendering is a job, with p95 under 8 s.

### 7.9 Security & privacy

- OWASP ASVS L2 checklist.
- CSP with no inline scripts in the app.
- Rate limits per org and IP.
- Signed URLs expire in 10 minutes or less.
- PII is kept to a minimum. Buyer contacts are encrypted at rest with pgcrypto (the same pattern as the PGP vault).
- Audit log for every role or permission change.
- DPDP Act 2023: a consent record, data-export and deletion requests (from Settings), and a processor list.

---

## 8. Integrations

| Integration | MVP form | Post-MVP |
|---|---|---|
| Tally Prime / ERP 9 | CSV import (exists), connector sync behind `EnableLiveTally`, plus vouchers for receipts, freight invoices and incentive credits | ODBC/XML gateway agent |
| GST e-invoice / e-way bill | Generate GSTN-schema JSON for manual upload | GSP API (IRN, e-way bill auto) |
| ICEGATE | Shipping-bill data sheet for the CHA; import SB/LEO status from the CHA's mail via the inbox parser | ICEGATE e-filing / EDI |
| DGFT | RoDTEP / drawback rate tables (published by Ops-vault); e-BRC import from file | DGFT API |
| Banks | Manual IRM entry; parse bank advice mails | Account-aggregator / bank APIs |
| RBI FX | Daily reference-rate job | — |
| WhatsApp | Floorbot (exists) + template notifications | Two-way approvals |
| Mail | Inbound webhook (exists) + Gmail/Outlook OAuth connection | — |
| Courier (sample AWB) | Manual AWB + tracking link | DHL/FedEx APIs |
| Maps (FreightLink) | OSM tiles + OSRM for detour km (self-hosted) | — |

---

## 9. Delivery plan

### 9.1 Team (assumed)

| Role | People |
|---|---|
| Full-stack Svelte + Go | 2 |
| Go backend | 1 |
| Python (intel-worker) + document templates | 1 |
| Product designer | 1 (shared) |
| QA | 1 (part-time) |
| PM | the founder |

### 9.2 Sprint plan (2-week sprints)

| Sprint | Weeks | Theme | Deliverables | Exit criteria |
|---|---|---|---|---|
| **S1** | 1–2 | Foundations + Twin v2 | Migration 007; twin v2 (this repo, §6) with assets, overlays and presets; tier rename to Export Enterprise; OpenAPI spec + generated client; river queue; files service | Owner sees the new twin on the dashboard in demo and live; RLS tests for new tables green |
| **S2** | 3–4 | Buyers, enquiries, costing | 008; CRM screens; costing sheet editor; incentive rates (seeded RoDTEP / drawback for HS 7604/7605/7606/7610/8302/7323); quote PDF | Enquiry → locked costing sheet → quote PDF for ALB-6063 |
| **S3** | 5–6 | Orders + T&A | 009; orders; T&A templates/plans/milestones; slippage engine; order cockpit; batches from order lines; dashboard deadline cards from T&A | Quote → order → T&A; delay propagates; twin shows batches by order |
| **S4** | 7–8 | Samples + inspections | 010; drawings (PDF/DXF viewer); sample rounds; AQL inspections (mobile); lab reports; twin alert from a failed inspection | PP sample gate works; AQL tables verified against ISO 2859-1 |
| **S5** | 9–10 | Compliance + documents | 011, 012 (docs part); compliance vault + expiry jobs; Typst export templates; validation engine; e-invoice JSON | Full doc set for a demo order validates; schema test in CI |
| **S6** | 11–12 | Shipment + Trace v2 + FreightLink | 012 (shipments), QR shipment level, scan page, passport views; release-to-network; quotes / acceptance / POD | End-to-end: stuffing scan → LEO → release truck → network booking → POD |
| **S7** | 13–14 | Receivables + Connect v2 | 013, 014; receivables, e-BRC, incentive claims, B/L release guard; Connect profile / directory / RFQ → enquiry; importer hub restyle | Order closes only after realisation + e-BRC + claims; buyer RFQ lands as enquiry |
| **S8** | 15–16 | Billing, onboarding, hardening | 015; Razorpay / Stripe; onboarding wizard with zone templates; notifications + digest; perf / a11y / security pass; pilot data import | Pilot org onboarded from blank in under 60 min; all CI gates green |

**Parallel track (S1–S8):** Carbon hardening (order-level CBAM pack in S3, supplier precursor import in S7) and floorbot grammar for asset states (S2).

### 9.3 Dependencies & order constraints

- Costing (S2) needs the incentive-rate tables, which are seeded by Ops-vault.
- Documents (S5) need orders (S3), inspections (S4, for the final-inspection gate) and compliance (S5).
- Release-to-network (S6) needs shipments (S6) and the FreightLink gates (exist).
- Connect RFQ → enquiry (S7) needs enquiries (S2).
- Billing (S8) is independent and can start earlier if capacity allows.

---

## 10. Quality strategy

- **Unit tests:**
  - Go table tests for every service: costing maths, AQL tables, T&A slippage, incentive calculation, document validation and matching.
  - Vitest for client-side calculators (costing waterfall, CBAM).
- **Contract tests.** The OpenAPI spec is validated against handlers (`kin-openapi`), and the generated TypeScript client compiles in CI.
- **RLS tests.** Every new table has a cross-org isolation test (pattern in `rls_integration_test.go`).
- **E2E (Playwright):** one journey test per product line:
  1. Business: enquiry → quote → order → T&A → inspection → docs → shipment → realisation → closed.
  2. Trace: batch QR → container link → scan → public vs partner passport.
  3. FreightLink: release → match → quote accept → POD.
  4. Connect: buyer RFQ → supplier enquiry → quote → compare.
  5. Twin: open dashboard → twin renders (3D or 2D fallback) → select EXT-1 → inspector shows assets → set Press 2 down → beacon and overlay update in a second tab (BroadcastChannel / SSE).
- **Visual checks.** Screenshot baselines for the twin presets (CAD mode is deterministic with animation paused through `?still=1`).
- **Demo/live parity test.** A script diffs `seed.ts` against the `seed-pilot` output. It fails CI if they drift.
- **CI gates (existing jobs go / worker / web):** add `docs` (Typst renders), `schema` (GSTN JSON), and `openapi`.

---

## 11. Pilot launch

### 11.1 Pilot onboarding (week 16)

1. Import masters: Tally stock items → products; ledgers → buyers.
2. Choose a zone template, then adjust zones and assets to the real plant. This takes about 1 h with the owner, using a site walk and a phone.
3. Upload compliance documents (about 15 files).
4. Run one live order through the whole lifecycle with the merchandiser.
5. Train the floor supervisors on the floorbot grammar (one page, in Hindi and Marathi).

### 11.2 Success metrics (first 60 days)

| Metric | Target |
|---|---|
| Orders managed end-to-end in ZENRES | ≥ 5 |
| T&A milestones updated on time | ≥ 80% |
| Document sets generated without a CHA correction | ≥ 90% |
| Owner opens the dashboard twin | ≥ 4 days/week |
| Time to produce a CBAM pack for an order | < 10 min |
| Freed trucks released to the network | ≥ 3 |

### 11.3 Risks & mitigations

| Risk | Mitigation |
|---|---|
| Incentive rates change (RoDTEP notifications) | Versioned rate tables, published through Ops-vault with an effective date; old shipments keep their version |
| CHAs resist the data sheet | The format mirrors the CHA's own checklist; PDF + Excel export |
| Floor data is not entered | Floorbot first; the twin shows stale-data greying after 2 h so gaps are visible |
| 3D twin performance on low-end PCs | Lazy chunk, instancing, a low-power toggle and the 2D fallback (exists) |
| Scope creep into a full accounting ERP | Tally stays the ledger; ZENRES only posts vouchers |
| Legal exposure from auto-actions | No auto-send, auto-file or auto-book anywhere; explicit authorised acceptance is logged |

---

## Appendix A. Research sources (factory layout)

**Extrusion process and line layout**

- Light Metal Age / AEC: press line lead-out and run-out lengths — https://www.aec.org/sites/default/files/2023-07/LMA_JUNE_2023_Butterfield-reprint.pdf
- SMS group, light-metal extrusion presses — https://www.sms-group.com/plants/light-metal-extrusion-presses
- US7533552B2, system for the production of extruded aluminium profiles — https://patents.google.com/patent/US7533552
- Typical extrusion plant equipment sequence (TALAT 1302 excerpt) — https://www.scribd.com/doc/239622281/1302
- Guide to the aluminium extrusion process — https://www.rightonblackburns.co.uk/news/guide-to-the-aluminium-extrusion-process

**Indian plant reports and extruders**

- NIIR aluminium extrusion DPR profiles (capacity and machinery) — https://www.niir.org/project-reports/aluminium-extrusion
- IMARC, setting up an aluminium profile plant in India — https://www.imarcengineering.com/blog/how-to-set-up-aluminium-angle-manufacturing-plant-in-india
- Indian extruders' facility descriptions:
  - Global Aluminium — https://globalaluminium.com/facility-2/
  - Hindalco — https://hindalco.com/businesses/aluminium/extrusions
  - JM Aluext — https://dir.zakworldoffacades.com/company_details/NTUy
  - Alumex — https://alumexgroup.com/alumex-facilities

**Powder coating**

- Powder-coating line sequence and NIIR sample report — https://www.niir.org/project-reports/samples/powder-coating-sample-project-report.pdf

**Moradabad metal-handicraft cluster**

- EPCH, MHSC facilities — https://epch.in/sites/default/files/ecraftcil/issue86/pdf/1_Delegations-Meetings.pdf
- ODOP Moradabad — https://odopup.in/en/article/moradabad

**Open BIM sample sources** (checked: no industrial plant models)

- https://github.com/viktor-platform/ifc-sample-models
- https://www.cee.ed.tum.de/ccbe/publications/open-source/
- https://wbdg.org/node/9165
