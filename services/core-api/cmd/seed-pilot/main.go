// Command seed-pilot populates a complete Indian aluminium MSME pilot — "Deccan Alloy Works" — as three
// demo organisations (Starter, Growth, EU Importer Hub) so every module opens with zero empty states.
//
//	DATABASE_URL=postgres://zevra:zevra@localhost:5432/zevra?sslmode=disable go run ./core-api/cmd/seed-pilot
package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"math"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/argon2"

	"github.com/shadysbasement/zevra/services/core-api/internal/rls"
)

const demoPassword = "Zevra-Pilot-2026!"

func hash(pw string) string {
	salt := make([]byte, 16)
	_, _ = rand.Read(salt)
	k := argon2.IDKey([]byte(pw), salt, 3, 64*1024, 4, 32)
	return fmt.Sprintf("$argon2id$v=%d$m=65536,t=3,p=4$%s$%s", argon2.Version, base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(k))
}

type zone struct {
	code, name, typ, kind, supervisor string
	pos, size                         [3]float64
	active, target                    int
	kw, fuel                          float64
	alerts                            []string
}

// Mirrors apps/web-app/src/lib/demo/seed.ts ZONES — the 17-zone reference extrusion plant (docs/MVP_IMPLEMENTATION_PLAN.md §6).
var zones = []zone{
	{"YARD-RM", "Ingot & Scrap Yard", "warehouse", "yard", "Vikram Rao", [3]float64{-72, 0, -20}, [3]float64{18, 4, 36}, 3, 4, 6, 4, []string{"Post-consumer scrap below reorder level"}},
	{"PROD-A", "Cast House · Melting & Billet Casting", "production", "casthouse", "Rakesh Patil", [3]float64{-50, 0, -20}, [3]float64{24, 14, 36}, 11, 12, 612, 38, nil},
	{"EXT-1", "Extrusion Hall · Press 1 (1,800 t) & Press 2 (1,100 t)", "production", "extrusion", "Ganesh Pawar", [3]float64{-6, 0, -20}, [3]float64{64, 12, 36}, 14, 16, 1180, 0, nil},
	{"DIE-SHOP", "Die Shop · Die Ovens & Nitriding", "production", "dieshop", "Ashok Jadhav", [3]float64{34, 0, -10}, [3]float64{16, 7, 16}, 3, 3, 64, 0, nil},
	{"AGE-1", "Ageing Ovens · T5 / T6", "production", "ageing", "Ganesh Pawar", [3]float64{34, 0, -30}, [3]float64{16, 9, 16}, 1, 2, 140, 22, nil},
	{"SUR-AN", "Anodising Line", "production", "anodize", "Farida Khan", [3]float64{58, 0, -30}, [3]float64{28, 10, 16}, 6, 7, 420, 0, nil},
	{"SUR-PC", "Powder-Coating Line", "production", "powder", "Farida Khan", [3]float64{58, 0, -10}, [3]float64{28, 10, 20}, 8, 9, 210, 14, nil},
	{"PROD-B", "Fabrication · CNC Machining & Wire Drawing", "production", "fabrication", "Sunita Kale", [3]float64{12, 0, 16}, [3]float64{24, 8, 20}, 7, 8, 284, 0, nil},
	{"QC-LAB", "Quality Lab & Inspection", "quality", "qc", "Priya Kulkarni", [3]float64{30, 0, 14}, [3]float64{10, 6, 16}, 3, 3, 22, 0, nil},
	{"PACK-1", "Packing & Export Crating", "packaging", "packing", "Imran Shaikh", [3]float64{50, 0, 16}, [3]float64{24, 8, 20}, 9, 10, 46, 0, nil},
	{"WH-MAIN", "Finished Goods Warehouse", "warehouse", "warehouse", "Vikram Rao", [3]float64{72, 0, 16}, [3]float64{18, 11, 20}, 3, 4, 9, 2, nil},
	{"DOCK-1", "Dispatch Docks · Container Stuffing", "logistics", "dock", "Imran Shaikh", [3]float64{66, 0, 35}, [3]float64{36, 5, 12}, 4, 5, 12, 0, nil},
	{"OFF-ADMIN", "Admin Block & Buyer Showroom", "office", "office", "Meera Joshi", [3]float64{-38, 0, 32}, [3]float64{26, 11, 14}, 6, 6, 18, 0, nil},
	{"CANTEEN", "Canteen & Welfare", "office", "canteen", "Meera Joshi", [3]float64{-12, 0, 32}, [3]float64{14, 5, 12}, 2, 2, 15, 0, nil},
	{"UTIL", "Utilities · Substation, DG & Compressors", "utility", "utility", "Santosh More", [3]float64{-68, 0, 19}, [3]float64{20, 6, 14}, 1, 2, 35, 0, nil},
	{"ETP", "Effluent Treatment Plant", "utility", "etp", "Santosh More", [3]float64{-68, 0, 36}, [3]float64{20, 4, 10}, 1, 1, 24, 0, nil},
	{"GATE", "Security Gate & Weighbridge", "logistics", "gate", "Sanjay Gaikwad", [3]float64{12, 0, 51}, [3]float64{20, 4, 8}, 3, 3, 4, 0, nil},
}

type asset struct {
	zone, code, name, cls, state string
	kw                           float64
	detail                       string
	oee                          float64
}

var assets = []asset{
	{"YARD-RM", "FL-01", "Forklift 5 t (diesel)", "forklift", "run", 0, "Moving P1020 ingot bundles to cast house", 0},
	{"YARD-RM", "WS-1", "Yard weigh scale 10 t", "scale", "idle", 1, "", 0},
	{"PROD-A", "MF-1", "Melting furnace 1 · 12 t", "furnace", "run", 90, "Charging · bath 742 °C", 81},
	{"PROD-A", "MF-2", "Melting furnace 2 · 12 t", "furnace", "setup", 90, "Fluxing & skimming", 0},
	{"PROD-A", "HF-1", "Holding furnace · 15 t", "furnace", "run", 120, "Alloy 6063 at 715 °C", 0},
	{"PROD-A", "DC-1", "DC billet caster", "caster", "run", 160, "A-104 · 7″ billets · 48 logs per drop", 76},
	{"PROD-A", "HO-1", "Homogenising oven", "oven", "run", 220, "560 °C soak · 3 h 40 m left", 0},
	{"PROD-A", "BS-1", "Hot billet saw", "saw", "idle", 30, "", 0},
	{"EXT-1", "P1-LH", "Press 1 · billet log heater", "heater", "run", 260, "Billets at 480 °C", 0},
	{"EXT-1", "P1", "Press 1 · 1,800 t", "press", "run", 450, "ALP-6061 hollow · die D-2231 · 87% recovery", 84},
	{"EXT-1", "P1-PUL", "Press 1 · double puller", "puller", "run", 30, "", 0},
	{"EXT-1", "P1-STR", "Press 1 · stretcher & finish saw", "stretcher", "run", 45, "", 0},
	{"EXT-1", "P2-LH", "Press 2 · billet log heater", "heater", "idle", 180, "Holding at 420 °C", 0},
	{"EXT-1", "P2", "Press 2 · 1,100 t", "press", "down", 300, "Die change since 09:05 · 25 min over plan", 61},
	{"EXT-1", "P2-STR", "Press 2 · stretcher & finish saw", "stretcher", "idle", 35, "", 0},
	{"EXT-1", "CR-1", "Overhead gantry crane 10 t", "crane", "run", 25, "", 0},
	{"DIE-SHOP", "DO-1", "Die oven · 6 chambers", "oven", "run", 36, "6 dies at 480 °C", 0},
	{"DIE-SHOP", "NT-1", "Gas nitriding furnace", "furnace", "idle", 45, "", 0},
	{"DIE-SHOP", "CNC-D", "Die correction CNC", "cnc", "run", 15, "", 0},
	{"AGE-1", "AO-1", "Ageing oven 1 · 8 t", "oven", "run", 70, "T6 · 185 °C · 3 h 20 m left", 0},
	{"AGE-1", "AO-2", "Ageing oven 2 · 8 t", "oven", "idle", 70, "Loading baskets", 0},
	{"SUR-AN", "AN-H1", "Overhead hoist", "hoist", "run", 12, "Rack 14 → anodise tank", 0},
	{"SUR-AN", "AN-R1", "Anodising rectifiers", "rectifier", "run", 320, "AA15 · 1.5 A/dm²", 0},
	{"SUR-AN", "AN-SL", "Hot-seal tank", "tank", "idle", 60, "", 0},
	{"SUR-PC", "PC-PT", "Pretreatment tunnel (chrome-free)", "washer", "run", 40, "", 0},
	{"SUR-PC", "PC-B1", "Powder booth 1", "booth", "run", 22, "RAL 9016 matt", 0},
	{"SUR-PC", "PC-B2", "Powder booth 2", "booth", "setup", 22, "Colour change → RAL 7016", 0},
	{"SUR-PC", "PC-OV", "Cure oven (LPG)", "oven", "run", 60, "200 °C · 10 min dwell", 0},
	{"SUR-PC", "PC-CV", "Overhead conveyor", "conveyor", "run", 8, "3.2 m/min", 0},
	{"PROD-B", "CNC-1", "CNC profile machining centre 1", "cnc", "run", 28, "Window frame cut-outs", 78},
	{"PROD-B", "CNC-2", "CNC profile machining centre 2", "cnc", "run", 28, "", 0},
	{"PROD-B", "CNC-3", "CNC profile machining centre 3", "cnc", "idle", 28, "", 0},
	{"PROD-B", "WD-1", "Wire drawing block", "drawing", "run", 110, "ALW-1350 · 9.5 → 3.0 mm", 0},
	{"PROD-B", "SL-1", "Sheet cut-to-length", "saw", "run", 35, "A-105 · ALS-5052", 0},
	{"QC-LAB", "QC-SP", "Optical emission spectrometer", "lab", "run", 4, "Heat H-2611 chemistry", 0},
	{"QC-LAB", "QC-UTM", "Universal testing machine", "lab", "idle", 6, "", 0},
	{"QC-LAB", "QC-DT", "Drop-test rig (ISTA 2A)", "lab", "run", 3, "Crate C-114 · drop 6 of 10", 0},
	{"QC-LAB", "QC-CT", "Coating thickness & gloss", "lab", "run", 1, "", 0},
	{"PACK-1", "WR-1", "Profile film wrapper 1", "wrapper", "run", 6, "", 0},
	{"PACK-1", "WR-2", "Profile film wrapper 2", "wrapper", "idle", 6, "", 0},
	{"PACK-1", "ST-1", "Strapping machine", "strapper", "run", 3, "", 0},
	{"PACK-1", "CR-B", "ISPM-15 crate build line", "crating", "run", 8, "14 crates built today", 0},
	{"WH-MAIN", "FL-02", "Forklift 3 t (electric)", "forklift", "run", 8, "", 0},
	{"WH-MAIN", "PV-1", "Rooftop solar 212 kWp", "solar", "run", 0, "Generating 148 kW", 0},
	{"DOCK-1", "DK-1", "Dock 1", "dock", "run", 4, "Container ZV-001 · stuffing A-101, A-102, A-103", 0},
	{"DOCK-1", "DK-2", "Dock 2", "dock", "idle", 4, "MH-14-HG-3320 due 14:30", 0},
	{"DOCK-1", "DK-3", "Dock 3", "dock", "off", 4, "", 0},
	{"UTIL", "TX-1", "33 / 0.433 kV transformer · 2,500 kVA", "transformer", "run", 0, "71% load", 0},
	{"UTIL", "DG-1", "DG set 1 · 500 kVA", "genset", "idle", 0, "Standby · auto-start armed", 0},
	{"UTIL", "DG-2", "DG set 2 · 500 kVA", "genset", "off", 0, "", 0},
	{"UTIL", "AC-1", "Screw compressor 75 kW", "compressor", "run", 75, "7.1 bar", 0},
	{"UTIL", "CT-1", "Cooling tower", "cooling", "run", 22, "", 0},
	{"ETP", "ETP-EQ", "Equalisation & neutralisation", "tank", "run", 11, "Outlet pH 7.4", 0},
	{"ETP", "ETP-CL", "Clarifier", "tank", "run", 6, "", 0},
	{"ETP", "ETP-SB", "Sludge drying beds", "tank", "idle", 0, "", 0},
	{"GATE", "WB-1", "Weighbridge 60 t", "scale", "run", 2, "Last: MH-12-QW-7781 · 31.4 t ingots in", 0},
	{"GATE", "BB-1", "Boom barrier", "barrier", "run", 1, "", 0},
}

type product struct {
	sku, cn, name                    string
	cost, direct, indirect, pre, def float64
	quality                          string
}

var products = []product{
	{"ALB-6063", "76042910", "Aluminium bars 6063-T6", 2860, 0.62, 1.71, 3.17, 7.9, "measured"},
	{"ALP-6061", "76042100", "Extruded hollow profiles 6061", 3120, 0.66, 1.82, 3.41, 7.9, "supplier_reported"},
	{"ALW-1350", "76051100", "Aluminium wire EC grade 1350", 2780, 0.41, 1.55, 4.28, 8.4, "estimated"},
	{"ALS-5052", "76061220", "Alloy sheets 5052-H32", 3340, 0.71, 2.04, 3.51, 8.1, "measured"},
}

type batch struct {
	code, sku, zone, stage, quality, token string
	target, produced, packaged             float64
}

var batches = []batch{
	{"A-101", "ALB-6063", "PACK-1", "ready_dispatch", "measured", "01JD8ZA101BTCH3N6R1VQ8MZTE", 6, 6, 6},
	{"A-102", "ALB-6063", "PACK-1", "ready_dispatch", "measured", "01JD8ZA102BTCH9H2K7WD4FXRC", 5.5, 5.5, 5.5},
	{"A-103", "ALP-6061", "PACK-1", "ready_dispatch", "supplier_reported", "01JD8ZA103BTCH5T8P3LJ6NYGS", 6.5, 6.5, 6.5},
	{"A-104", "ALB-6063", "PROD-A", "in_production", "measured", "01JD8ZA104BTCH7Y2M5QK8RWDN", 8, 4.2, 0},
}

var emails = []struct{ cat, name, from, badge, subject, snippet, tag, sev string }{
	{"buyer_agency", "Lena Hoffmann", "l.hoffmann@rhein-alu-import.de", "Rhein Aluminium Import · EU Importer", "RFQ — 40 t 6063-T6 bars, Q1 2027 + CBAM XML", "Please quote 40 t of 6063-T6 bars for Q1 delivery to Duisburg, with your CBAM communication template.", "CN 76042910", "elevated"},
	{"buyer_agency", "Arjun Mehta", "arjun@euro-sourcing-agents.com", "Euro Sourcing Agents · Buying house", "Sample order — extruded profiles for Lyon client", "Our French client would like a 500 kg sample of 6061 hollow profiles with container specs and your QR passport link.", "CN 76042100", "normal"},
	{"buyer_agency", "Mikkel Sørensen", "ms@nordhavn-metals.dk", "Nordhavn Metals · Distributor", "Price quote request: EC grade wire 1350", "Could you share FOB Mundra pricing for 9 t of 1350 wire and confirm whether emissions data is measured?", "CN 76051100", "normal"},
	{"deadline", "EU CBAM calendar", "calendar@zevra.io", "", "Q4 embedded-emissions data due to Rhein Aluminium Import", "Your importer's declaration window requires supplier emissions data for all Q4 shipments.", "", "elevated"},
	{"deadline", "Evidence vault", "vault@zevra.io", "", "October electricity bill (MSEDCL) missing", "Scope 2 for October is currently estimated. Upload the HT bill to switch to measured.", "", "critical"},
	{"operational_alert", "FreightLink", "freightlink@zevra.io", "", "Return load matched — Mumbai → Delhi, 14 t", "MH-04-KT-7781 matched with Bhiwandi machine parts. Quote ₹38,500 awaiting review.", "", "normal"},
}

func main() {
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	must(err)
	defer pool.Close()

	type demo struct{ tier, orgType, name, email, slug string }
	demos := []demo{
		{"starter", "msme", "Deccan Alloy Works (Starter demo)", "starter@deccanalloy.demo", "deccan-starter"},
		{"growth", "msme", "Deccan Alloy Works Pvt. Ltd.", "growth@deccanalloy.demo", "deccan-alloy"},
		{"importer_hub", "eu_importer", "Rhein Aluminium Import GmbH", "importer@rhein-alu.demo", "rhein-alu"},
	}
	for _, d := range demos {
		var orgID, userID uuid.UUID
		must(pool.QueryRow(ctx, `INSERT INTO organizations (name, org_type, country_code, gstin_or_eori, primary_sector, subscription_tier, inbound_mail_slug)
			VALUES ($1,$2,$3,$4,'Aluminium',$5,$6) ON CONFLICT (inbound_mail_slug) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
			d.name, d.orgType, map[bool]string{true: "DE", false: "IN"}[d.tier == "importer_hub"], map[bool]string{true: "DE472918350000", false: "27AAACD4821K1Z7"}[d.tier == "importer_hub"], d.tier, d.slug).Scan(&orgID))
		must(pool.QueryRow(ctx, `INSERT INTO users (email, email_verified, full_name, password_hash, auth_origin) VALUES ($1,true,'Ananya Deshpande',$2,'manual')
			ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash RETURNING id`, d.email, hash(demoPassword)).Scan(&userID))
		_, err := pool.Exec(ctx, `INSERT INTO org_memberships (org_id, user_id, role) VALUES ($1,$2,'owner') ON CONFLICT DO NOTHING`, orgID, userID)
		must(err)
		must(rls.Tx(ctx, pool, orgID, func(tx pgx.Tx) error { return seedOrg(ctx, tx, d.tier) }))
		fmt.Printf("✓ %-14s %-40s login: %s / %s\n", d.tier, d.name, d.email, demoPassword)
	}
	fmt.Println("\nPilot seeded. Sign in at http://localhost:5173/login")
}

func seedOrg(ctx context.Context, tx pgx.Tx, tier string) error {
	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM plants)`).Scan(&exists); err != nil || exists {
		return err
	}
	var plant uuid.UUID
	if err := tx.QueryRow(ctx, `INSERT INTO plants (org_id, name, city, state_region, un_locode, grid_region) VALUES (current_org(),'Chakan Extrusion Plant','Chakan MIDC, Pune','Maharashtra','INPNQ','IN-WEST') RETURNING id`).Scan(&plant); err != nil {
		return err
	}
	zoneIDs := map[string]uuid.UUID{}
	for _, z := range zones {
		var id uuid.UUID
		geo := fmt.Sprintf(`{"kind":%q,"pos":[%g,%g,%g],"size":[%g,%g,%g]}`, z.kind, z.pos[0], z.pos[1], z.pos[2], z.size[0], z.size[1], z.size[2])
		alerts := z.alerts
		if alerts == nil {
			alerts = []string{}
		}
		if err := tx.QueryRow(ctx, `INSERT INTO factory_zones (plant_id, org_id, zone_code, name, zone_type, geometry_3d, supervisor_name, active_workers, shift_target_workers, live_power_kw, fuel_lph, alerts)
			VALUES ($1, current_org(), $2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11) RETURNING id`, plant, z.code, z.name, z.typ, geo, z.supervisor, z.active, z.target, z.kw, z.fuel, alerts).Scan(&id); err != nil {
			return err
		}
		zoneIDs[z.code] = id
	}
	for _, a := range assets {
		if _, err := tx.Exec(ctx, `INSERT INTO plant_assets (org_id, plant_id, zone_id, asset_code, name, asset_class, state, rated_kw, detail, oee_pct)
			VALUES (current_org(), $1,$2,$3,$4,$5,$6,$7::float8,NULLIF($8::text,''),NULLIF($9::float8,0))`, plant, zoneIDs[a.zone], a.code, a.name, a.cls, a.state, a.kw, a.detail, a.oee); err != nil {
			return err
		}
	}
	prodIDs := map[string]uuid.UUID{}
	for _, p := range products {
		var id uuid.UUID
		if err := tx.QueryRow(ctx, `INSERT INTO products (org_id, sku_code, cn_code, name, sector, unit_cost_usd, direct_tco2e_t, indirect_tco2e_t, precursor_tco2e_t, default_tco2e_t, data_quality, published_connect)
			VALUES (current_org(), $1,$2,$3,'Aluminium',$4,$5,$6,$7,$8,$9,true) RETURNING id`, p.sku, p.cn, p.name, p.cost, p.direct, p.indirect, p.pre, p.def, p.quality).Scan(&id); err != nil {
			return err
		}
		prodIDs[p.sku] = id
	}
	var container uuid.UUID
	ctok := "01JD8ZV001CNTR7Q4M2X9KPWBA"
	if tier != "growth" { // tokens are globally unique; only the flagship demo carries the canonical ZV-001 passports
		ctok = ""
	}
	if ctok != "" {
		if err := tx.QueryRow(ctx, `INSERT INTO qr_identities (org_id, public_token, qr_type, container_code, route, dispatch_status, verification_tier, anchor_tx_hash, anchored_at)
			VALUES (current_org(), $1, 'container_shipment', 'ZV-001', 'Pune → JNPT Nhava Sheva → Rotterdam', 'Ready to dispatch', 'Document-Reviewed', '9f2c4be1d07a3e55c1f8a2b64d9e0c7731aa58e2f6b4d1c09e3a7f25b8c6e41a', '2026-11-18T09:42:00Z') RETURNING id`, ctok).Scan(&container); err != nil {
			return err
		}
	}
	for _, b := range batches {
		var id uuid.UUID
		if err := tx.QueryRow(ctx, `INSERT INTO production_batches (org_id, plant_id, zone_id, product_id, batch_code, stage, target_qty, produced_qty, packaged_qty, direct_tco2e, indirect_tco2e, data_quality, produced_on)
			VALUES (current_org(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, NOW()::date) RETURNING id`, plant, zoneIDs[b.zone], prodIDs[b.sku], b.code, b.stage, b.target, b.produced, b.packaged, b.produced*0.62, b.produced*1.71, b.quality).Scan(&id); err != nil {
			return err
		}
		if ctok != "" {
			var qr uuid.UUID
			if err := tx.QueryRow(ctx, `INSERT INTO qr_identities (org_id, public_token, qr_type, batch_id, verification_tier) VALUES (current_org(), $1, 'product_batch', $2, 'Document-Reviewed') RETURNING id`, b.token, id).Scan(&qr); err != nil {
				return err
			}
			if b.stage == "ready_dispatch" {
				if _, err := tx.Exec(ctx, `INSERT INTO container_batch_links (container_qr_id, batch_qr_id, org_id, qty_packed) VALUES ($1,$2,current_org(),$3)`, container, qr, b.packaged); err != nil {
					return err
				}
			}
		}
	}
	for _, it := range []struct {
		code, name, cat, unit string
		qty, reorder, value   float64
	}{
		{"RM-ALI-P1020", "Primary aluminium ingot P1020", "raw_material", "t", 86.4, 60, 2410},
		{"RM-SCRAP-PC", "Post-consumer aluminium scrap", "raw_material", "t", 21.7, 25, 1540},
		{"WIP-BIL-6063", "Cast billets 6063 (WIP)", "wip", "t", 14.2, 0, 2550},
		{"FG-ALB-6063", "Aluminium bars 6063-T6", "finished_good", "t", 18.6, 8, 2860},
		{"CON-PAL-EU", "Heat-treated EUR pallets", "consumable", "pcs", 140, 120, 14},
	} {
		if _, err := tx.Exec(ctx, `INSERT INTO inventory_items (org_id, plant_id, item_code, name, category, qty_on_hand, unit, reorder_level, unit_value_usd) VALUES (current_org(), $1,$2,$3,$4,$5,$6,$7,$8)`, plant, it.code, it.name, it.cat, it.qty, it.unit, it.reorder, it.value); err != nil {
			return err
		}
	}
	// 12 months of Tally vouchers (deterministic).
	buyers := []string{"Rhein Aluminium Import GmbH", "Nordhavn Metals ApS", "Lyon Profilés SAS", "Bharat Fabricators", "Kolhapur Auto Components", "Valencia Extrusiones SL"}
	start := time.Date(2025, 12, 1, 0, 0, 0, 0, time.UTC)
	for m := 0; m < 12; m++ {
		month := start.AddDate(0, m, 0)
		for k := 0; k < 9; k++ {
			b := buyers[(m*7+k*3)%len(buyers)]
			amt := math.Round((14000 + float64((m*977+k*1531)%22000)) * (1 + float64(m)*0.035))
			if _, err := tx.Exec(ctx, `INSERT INTO financial_vouchers (org_id, source, external_ref, voucher_type, counterparty, voucher_date, amount_usd, cost_usd, is_export) VALUES (current_org(),'tally_xml',$1,'sales',$2,$3,$4,$5,$6)`,
				fmt.Sprintf("SAL/%s/%04d", month.Format("200601"), 400+k), b, month.AddDate(0, 0, 2+k*3), amt, amt*0.7, b != "Bharat Fabricators" && b != "Kolhapur Auto Components"); err != nil {
				return err
			}
		}
		for _, v := range []struct {
			t, party string
			amt      float64
		}{{"purchase", "Hindalco Renukoot", 31000}, {"utility", "MSEDCL", 17500}, {"freight", "Shree Ganesh Roadlines", 6100}, {"expense", "Payroll & overheads", 10400}} {
			if _, err := tx.Exec(ctx, `INSERT INTO financial_vouchers (org_id, source, external_ref, voucher_type, counterparty, voucher_date, amount_usd, cost_usd) VALUES (current_org(),'tally_xml',$1,$2,$3,$4,$5,$5)`,
				fmt.Sprintf("%s/%s", v.t, month.Format("200601")), v.t, v.party, month.AddDate(0, 0, 15), v.amt*(1+float64(m)*0.02)); err != nil {
				return err
			}
		}
	}
	for i, e := range emails {
		var deadline *time.Time
		if e.cat == "deadline" {
			d := time.Now().AddDate(0, 0, 4-i*2)
			deadline = &d
		}
		if _, err := tx.Exec(ctx, `INSERT INTO mail_messages_and_notifications (org_id, category, sender_name, sender_email, org_badge, subject, snippet, detected_tag, detected_deadline, severity, received_at)
			VALUES (current_org(), $1,$2,$3,NULLIF($4,''),$5,$6,NULLIF($7,''),$8,$9, NOW() - ($10 || ' minutes')::interval)`, e.cat, e.name, e.from, e.badge, e.subject, e.snippet, e.tag, deadline, e.sev, fmt.Sprint(20+i*90)); err != nil {
			return err
		}
	}
	for _, a := range []struct {
		typ, mode, unit, rule, quality string
		qty, ef                        float64
	}{
		{"electricity", "tally_csv", "kWh", "CEA-v20 / IR (EU) 2025/2621", "measured", 398100, 0.000727},
		{"fuel", "manual", "L diesel", "IPCC 2006 / IR (EU) 2025/2621", "measured", 28400, 0.00268},
		{"precursor", "manual", "t P1020 ingot", "Supplier EPD / IR (EU) 2025/2621", "supplier_reported", 118, 3.9},
	} {
		if _, err := tx.Exec(ctx, `INSERT INTO activity_records (org_id, plant_id, period_start, period_end, record_type, ingestion_mode, quantity, unit, emission_factor, rule_version, computed_tco2e, data_quality)
			VALUES (current_org(), $1, '2026-10-01', '2026-10-31', $2,$3,$4,$5,$6,$7,$8,$9)`, plant, a.typ, a.mode, a.qty, a.unit, a.ef, a.rule, math.Round(a.qty*a.ef*10000)/10000, a.quality); err != nil {
			return err
		}
	}
	// FreightLink corridors: Delhi–Mumbai and Ludhiana–Delhi return trucks + load demand.
	for _, l := range []struct {
		kind, o, d, corr, cargo string
		payload, detour, quote  float64
		startH, endH            int
	}{
		{"return_truck", "Mumbai", "Delhi", "BOM-DEL", "", 21, 18, 38500, 24, 60},
		{"return_truck", "Mumbai", "Delhi", "BOM-DEL", "", 16, 42, 35200, 30, 72},
		{"return_truck", "Delhi", "Ludhiana", "DEL-LDH", "", 10, 6, 14800, 8, 26},
		{"load_demand", "Mumbai", "Delhi", "BOM-DEL", "Packaged machine parts", 14, 0, 40000, 26, 58},
	} {
		if _, err := tx.Exec(ctx, `INSERT INTO freight_listings (org_id, listing_kind, origin_city, dest_city, corridor_code, window_start, window_end, payload_tonnes, cargo_type, detour_km, quote_inr, expires_at)
			VALUES (current_org(), $1,$2,$3,$4, NOW() + ($5 || ' hours')::interval, NOW() + ($6 || ' hours')::interval, $7, NULLIF($8,''), $9, $10, NOW() + ($6 || ' hours')::interval)`,
			l.kind, l.o, l.d, l.corr, fmt.Sprint(l.startH), fmt.Sprint(l.endH), l.payload, l.cargo, l.detour, l.quote); err != nil {
			return err
		}
	}
	if tier == "importer_hub" {
		for i, s := range []struct {
			name, cn, status string
			intensity, t     float64
		}{
			{"Deccan Alloy Works", "76042910", "verified", 5.5, 18}, {"Vizag Aluminium Foils", "76071190", "submitted", 6.8, 9.2},
			{"Gujarat Steel Tubes", "73063019", "verified", 2.1, 64}, {"Coimbatore Castings", "73251000", "pending_evidence", 1.9, 22.5},
			{"Jindal Wire Products", "72172000", "submitted", 2.4, 31}, {"Bhilai Structurals", "72163100", "verified", 2.6, 55},
		} {
			tok := make([]byte, 24)
			_, _ = rand.Read(tok)
			if _, err := tx.Exec(ctx, `INSERT INTO importer_supplier_links (importer_org_id, supplier_name, invited_email, invite_token_hash, cn_code, intensity_tco2e_t, imported_tonnes, submission_status)
				VALUES (current_org(), $1, $2, $3, $4, $5, $6, $7)`, s.name, fmt.Sprintf("compliance%d@supplier.demo", i+1), tok, s.cn, s.intensity, s.t, s.status); err != nil {
				return err
			}
		}
	}
	return nil
}

func must(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, "seed-pilot:", err)
		os.Exit(1)
	}
}
