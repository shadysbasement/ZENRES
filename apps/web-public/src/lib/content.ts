/**
 * ZENRES public-site content model.
 * All commercial terms and numeric claims mirror the ZENRES Complete Subscription & FreightLink
 * Blueprint (v2) and the Product Concept & Team Brief. Estimates are always labelled illustrative.
 */

export const NAV_LINKS = [
	{ label: 'Cooling OEMs', href: '/solutions/critical-cooling' },
	{ label: 'Export operations', href: '/solutions/export-operations' },
	{ label: 'Feature status', href: '/features' },
	{ label: 'Pilot & pricing', href: '/pricing' },
	{ label: 'Support', href: '/support' }
] as const;

/** Where every "Request a pilot" call to action points. `from` records which CTA sent the visitor. */
export const pilotHref = (from: string, segment?: 'critical-cooling' | 'export' | 'other') =>
	`/request-pilot?from=${encodeURIComponent(from)}${segment ? `&segment=${segment}` : ''}`;

/* ------------------------------------------------------------------ */
/* Disclaimers (verbatim wording used across the site)                 */
/* ------------------------------------------------------------------ */

export const DISCLAIMERS = {
	reporting:
		'ZENRES provides reporting support, not legal, tax or accounting advice. Final CBAM declarations remain the responsibility of the authorised declarant.',
	buyers:
		'Illustrative target buyer ecosystems (such as global retail and luxury groups) do not imply confirmed partnerships or endorsement.',
	anchoring:
		'Blockchain anchoring proves post-anchor tamper evidence, not source-input truthfulness.',
	cbamEstimate:
		'Illustrative estimate. Uses indicative default values, a sample measured intensity and an indicative certificate price. Not a tariff assessment.',
	freight:
		'Avoided empty-kilometre and fuel figures are illustrative logistics estimates, reported separately from statutory embedded emissions.',
	commercial:
		'Freight transport is paid separately. The optional 2% FreightLink network commission is illustrative and always disclosed before booking. Basic carrier registration is free and independent of paid ranking.',
	pricing: 'All illustrative plan pricing is in USD, excluding applicable taxes (live billing is not active yet). INR and EUR figures are indicative conversions.'
} as const;

/* ------------------------------------------------------------------ */
/* Pricing                                                            */
/* ------------------------------------------------------------------ */

export type Currency = 'USD' | 'INR' | 'EUR';
export type Billing = 'monthly' | 'annual';

/** Indicative display conversion only. Contracts are billed in USD. */
export const FX: Record<Currency, { rate: number; symbol: string; locale: string }> = {
	USD: { rate: 1, symbol: '$', locale: 'en-US' },
	INR: { rate: 88, symbol: '₹', locale: 'en-IN' },
	EUR: { rate: 0.86, symbol: '€', locale: 'de-DE' }
};

export function formatPrice(usd: number, currency: Currency): string {
	const fx = FX[currency];
	const value = Math.round(usd * fx.rate);
	return `${fx.symbol}${value.toLocaleString(fx.locale)}`;
}

export interface Tier {
	id: 'starter' | 'growth' | 'importer_hub';
	name: string;
	tagline: string;
	monthly: number;
	annual: number;
	flagship?: boolean;
	segment: string;
	coverage: string;
	ingestion: string;
	cbam: string;
	freight: string;
	addons: string;
	/** limit = plan allowance; preview = explorable on sample data today; planned = not launched yet (see /features). */
	features: TierFeature[];
}

export type FeatureStatus = 'limit' | 'preview' | 'planned';
export type TierFeature = { text: string; status: FeatureStatus };
const limit = (text: string): TierFeature => ({ text, status: 'limit' });
const preview = (text: string): TierFeature => ({ text, status: 'preview' });
const planned = (text: string): TierFeature => ({ text, status: 'planned' });

export const TIERS: Tier[] = [
	{
		id: 'starter',
		name: 'MSME Starter',
		tagline: 'One plant, export-ready',
		monthly: 99,
		annual: 990,
		segment: 'Single-plant exporters shipping their first regular orders',
		coverage: '1 plant • up to 5 product lines',
		ingestion: 'Tally CSV + bills, PDFs and photos',
		cbam: 'BOM costing & FOB quotes, compliance vault, basic carbon',
		freight: 'Not included',
		addons: 'Optional $350 assisted setup sprint',
		features: [
			limit('1 plant, up to 5 product lines'),
			preview('Tally.ERP 9 CSV import'),
			planned('BOM costing & FOB quote builder'),
			planned('Compliance vault: IEC, RCMC, LUT, Sedex'),
			planned('Commercial invoice & packing list templates'),
			preview('Measured carbon basics (Scope 1 & 2)'),
			preview('Batch QR passports & ZENRES Connect profile')
		]
	},
	{
		id: 'growth',
		name: 'MSME Growth',
		tagline: 'Full export lifecycle workflow',
		monthly: 249,
		annual: 2490,
		flagship: true,
		segment: 'Growing exporters running several lines and buyers at once',
		coverage: 'Up to 3 plants • unlimited product lines',
		ingestion: 'OCR + WhatsApp floor-bot + Tally CSV / XML sync',
		cbam: 'T&A plans, inline/midline/final QC, document automation, full carbon engine',
		freight: 'Included: FreightLink network re-dispatch, QR pickup & digital POD',
		addons: '$350 setup fee per plant; optional verifier referrals',
		features: [
			limit('Up to 3 plants, unlimited product lines'),
			planned('Time & Action plans with delay alerts'),
			planned('Inline, midline & final inspections + lab reports'),
			planned('Auto-drafted invoice, packing list, e-way bill & shipping bill pack'),
			planned('B/L hold, payment tracking, e-BRC, RoDTEP & drawback'),
			preview('Full carbon engine with audit locker'),
			preview('FreightLink network re-dispatch & digital POD')
		]
	},
	{
		id: 'importer_hub',
		name: 'Export Enterprise',
		tagline: 'For large-scale exporters',
		monthly: 499,
		annual: 4990,
		segment: 'Large-scale exporters — multiple plants, entities, buyers and job-workers',
		coverage: 'Unlimited plants • 15 suppliers & job-workers included (+$25/mo each)',
		ingestion: 'Multi-entity Tally sync, bulk supplier & job-worker onboarding',
		cbam: 'Portfolio carbon, buyer audit packs, consolidated compliance & dedicated AM',
		freight: 'Advanced: fleet view, network re-dispatch at scale, cargo consolidation, forwarder & CHA coordination',
		addons: 'Extra suppliers/job-workers $25/mo; custom ERP & port integrations quoted',
		features: [
			limit('Unlimited plants & export entities'),
			planned('Supplier & job-worker network (15 included, scales to 500)'),
			planned('Portfolio T&A, QC and shipment control tower'),
			planned('Consolidated compliance & buyer audit packs'),
			planned('Forwarder & CHA coordination workspace'),
			planned('FreightLink fleet view & cargo consolidation'),
			planned('Dedicated account manager')
		]
	}
];

export const COMPARISON: { dimension: string; values: [string, string, string] }[] = [
	{ dimension: 'Monthly / Annual', values: ['$99 / mo • $990 / yr', '$249 / mo • $2,490 / yr', '$499 / mo • $4,990 / yr'] },
	{ dimension: 'Built for', values: ['Single-plant exporters', 'Growing multi-line exporters', 'Large-scale exporters'] },
	{ dimension: 'Plants', values: ['1', 'Up to 3', 'Unlimited, multi-entity'] },
	{ dimension: 'Suppliers & job-workers', values: ['—', '—', '15 included • scales to 500 • +$25/mo each'] },
	{ dimension: 'Tally.ERP 9 integration', values: ['CSV / Excel import', 'CSV + XML / ODBC middleware', 'Multi-entity sync + custom ERP quoted'] },
	{ dimension: 'Costing & FOB quotes', values: ['BOM costing & quote builder', 'Plus incentives & FX cover', 'Portfolio margin analytics'] },
	{ dimension: 'Production & T&A', values: ['—', 'T&A plans with delay alerts', 'Portfolio control tower'] },
	{ dimension: 'Quality control', values: ['—', 'Inline, midline & final + lab reports', 'Across plants & job-workers'] },
	{ dimension: 'Compliance vault', values: ['IEC, RCMC, LUT, Sedex', 'Plus renewal automation', 'Consolidated + buyer audit packs'] },
	{ dimension: 'Shipping documents', values: ['Invoice & packing list templates', 'Auto-drafted pack incl. e-way & shipping bill', 'Plus forwarder & CHA workspace'] },
	{ dimension: 'Payment & incentives', values: ['—', 'B/L hold, e-BRC, RoDTEP & drawback', 'Portfolio realisation tracking'] },
	{ dimension: 'Carbon & traceability', values: ['Measured basics • batch QR', 'Full carbon engine • audit locker', 'Portfolio carbon • buyer packs'] },
	{ dimension: 'FreightLink network', values: ['Not included', 'Network re-dispatch, QR pickup & POD', 'Fleet view, consolidation, forwarders'] },
	{ dimension: 'Support & setup', values: ['Email • optional $350 setup sprint', 'Priority workspace • $350 setup per plant', 'Dedicated account manager'] }
];

/* ------------------------------------------------------------------ */
/* Four pillars                                                       */
/* ------------------------------------------------------------------ */

export const PILLARS = [
	{
		index: '01',
		name: 'ZENRES Business',
		headline: "Connect Tally. Never replace it.",
		body: 'Built to work alongside Tally.ERP 9. Preview how sales and purchase ledgers, BOMs, inventory and a 3D factory twin view connect on sample data — with Tally CSV import built for pilot integration.',
		capabilities: ['Tally.ERP 9 CSV / XML / ODBC sync', 'Sample costing & margins', 'Inventory & BOMs', 'Cash & receivables', '3D digital twin of the plant', 'Workers, energy & output per zone'],
		metric: { label: 'Voucher dedupe', value: 'Idempotent' }
	},
	{
		index: '02',
		name: 'ZENRES Carbon',
		headline: 'Every tonne, measured.',
		body: 'Preview how meter readings, fuel logs and supplier inputs roll up into per-batch footprints — each figure labelled as measured, supplier-reported or estimated, with CBAM XML previews.',
		capabilities: ['Scope 1 & 2 activity capture', 'OCR & WhatsApp floor-bot ingestion', 'Per-batch footprints', 'Measured vs estimated labels', 'Buyer-ready reports', 'EU CBAM export packs'],
		metric: { label: 'Data-quality tiers', value: '4' }
	},
	{
		index: '03',
		name: 'ZENRES Trace & FreightLink',
		headline: 'A passport for every batch. No empty kilometres.',
		body: 'Preview linked Product/Batch QR and Container/Shipment QR passports alongside sample FreightLink corridor models showing how freed container capacity can be matched to nearby loads.',
		capabilities: ['Product / Batch QR', 'Container / Shipment QR', 'Selective off-chain hash anchoring', 'Network re-dispatch of freed capacity', 'QR pickup & delivery', 'Digital proof of delivery'],
		metric: { label: 'Linked QR systems', value: '2' }
	},
	{
		index: '04',
		name: 'ZENRES Connect',
		headline: 'Found by buyers. Trusted by importers.',
		body: 'Preview how supplier profiles, evidence-backed catalogues and structured RFQs work in the buyer workspace demo — full marketplace transactions and verification are future launch phases.',
		capabilities: ['Verified supplier profiles', 'Evidence-backed catalogues', 'Structured RFQ workflows', 'Side-by-side quote comparison', 'Trade-fair lead capture', 'Disclosed intermediary introductions'],
		metric: { label: 'RFQ inbox', value: 'One' }
	}
] as const;

/* ------------------------------------------------------------------ */
/* Eight-step journey                                                 */
/* ------------------------------------------------------------------ */

export const JOURNEY = [
	{ n: '01', title: 'Costing', body: 'Planned workflow to roll BOM, wastage, finishing, packing and inland freight into an FOB quote — with RoDTEP and drawback counted.', tag: 'BOM → FOB quote' },
	{ n: '02', title: 'CAD & sample', body: 'Designed to check prototypes against the buyer’s approved CAD drawing and log every finish — powder coat, antique — before bulk.', tag: 'Prototype vs CAD' },
	{ n: '03', title: 'Production', body: 'Planned Time & Action milestones tracked toward the ex-factory date, flagging delays while there is still buffer to absorb them.', tag: 'T&A roadmap' },
	{ n: '04', title: 'Inspections', body: 'Inline, midline and final inspections, plus accredited drop tests — planned as stamped, timed records attached to each order.', tag: 'Inline · Midline · Final' },
	{ n: '05', title: 'Compliance', body: 'Sedex, environmental clearance, IEC, RCMC, AD code, LUT and ISPM-15 organised in one planned vault with early renewal reminders.', tag: 'Vault roadmap' },
	{ n: '06', title: 'Customs & docs', body: 'Designed to draft the invoice, packing list, e-invoice, e-way bill, shipping bill and certificate of origin from a single order.', tag: 'ICEGATE · LEO' },
	{ n: '07', title: 'FOB shipment', body: 'Factory to ICD to port to vessel milestones — paired with FreightLink corridor models for freed container capacity.', tag: 'B/L on board' },
	{ n: '08', title: 'Payment', body: 'Planned tracking for original B/L release against funds received, followed by e-BRC, RoDTEP and drawback reconciliation.', tag: 'e-BRC · RoDTEP' }
] as const;

/* ------------------------------------------------------------------ */
/* Domestic mode stages & pillars                                     */
/* ------------------------------------------------------------------ */

export const DOMESTIC_STAGES = [
	{
		n: '01',
		name: 'Tally & Costing',
		title: 'Books linked.',
		accent: 'Margins clear.',
		body: 'Built around Tally.ERP 9 ledgers, BOMs, wastage and job-worker charges so batch costing stays aligned with the accounting software your team already trusts.',
		points: ['Tally CSV import & deduplication', 'BOM & job-worker rate cards', 'Sample SKU margin & receivables view']
	},
	{
		n: '02',
		name: '3D Plant Twin',
		title: 'Every zone,',
		accent: 'previewed in 3D.',
		body: 'Explore lines, furnaces, packaging conveyors and shift headcounts in an interactive 3D twin preview of the factory floor with sample meter logs per zone.',
		points: ['Interactive 3D & 2D CAD floor preview', 'Sample shift roster & WIP view', 'Zone-level kW & diesel meter model']
	},
	{
		n: '03',
		name: 'Quality & Stock',
		title: 'Floor QC.',
		accent: 'One view.',
		body: 'Planned floor inspections tied directly to raw material, WIP and finished-goods inventory — built to flag low-stock SKUs before dispatch slips.',
		points: ['Floor QC checkpoints per batch', 'Raw, WIP & finished goods ledger', 'Planned low-stock reorder alerts']
	},
	{
		n: '04',
		name: 'GST & Dispatch',
		title: 'Tax docs,',
		accent: 'from one order.',
		body: 'Designed so one sales order prepares your GST tax invoice, delivery challan, e-Invoice IRN and e-Way bill ahead of factory gate-out.',
		points: ['GST tax invoice & e-Invoice IRN flow', 'e-Way bill & delivery challan flow', 'Sample batch QR passport per lot']
	},
	{
		n: '05',
		name: 'FreightLink & POD',
		title: 'No empty',
		accent: 'kilometres.',
		body: 'Sample corridor models on Delhi ↔ Mumbai and Ludhiana ↔ Delhi showing how freed return capacity can match nearby loads with QR pickup and digital POD.',
		points: ['Hard-filtered backhaul model', 'QR pickup & digital POD preview', 'Planned freight sync back to Tally']
	}
] as const;

export const DOMESTIC_PILLARS = [
	{
		index: '01',
		name: 'Tally & Business Core',
		headline: 'Connect Tally. Never replace it.',
		body: 'Your books stay in Tally.ERP 9. Preview how sales, purchase, BOM and stock vouchers flow — with CSV parsing and duplicate protection built for pilot integration.',
		capabilities: ['Tally.ERP 9 CSV / XML / ODBC sync', 'Idempotent voucher deduplication', 'BOM costing & margin tracking', 'Raw, WIP & finished-goods stock', 'Receivables & payables aging', 'GST e-Invoice & e-Way bill prep'],
		metric: { label: 'Voucher dedupe', value: 'Idempotent' }
	},
	{
		index: '02',
		name: '3D Factory Digital Twin',
		headline: 'Your plant floor, previewed in 3D.',
		body: 'Explore production lines, furnaces, packaging conveyors and warehouse racks in an interactive 3D CAD twin preview using sample shift, batch and kW load records.',
		capabilities: ['Interactive 3D & 2D SVG CAD views', 'Zone-by-zone worker & shift rosters', 'Sample batch progress & WIP crates', 'Cross-tab zone state preview', 'Vernacular WhatsApp floor-bot roadmap', 'Scope 1 & 2 electricity & diesel logs'],
		metric: { label: 'Plant twin', value: '3D Demo' }
	},
	{
		index: '03',
		name: 'FreightLink India',
		headline: 'No empty kilometres on domestic lanes.',
		body: 'Sample corridor models for Delhi ↔ Mumbai and Ludhiana ↔ Delhi showing deterministic hard-filter matching and digital POD — live carrier onboarding is not open yet.',
		capabilities: ['Delhi ↔ Mumbai & Ludhiana ↔ Delhi lanes', 'Hard filters: payload, window, RC/permit', 'Transparent 0.35/0.30/0.25/0.10 ranking', 'QR pickup & delivery preview', 'Consent-based trip GPS model', 'Planned digital POD → Tally sync'],
		metric: { label: 'Empty return target', value: '0 km' }
	}
] as const;

/* ------------------------------------------------------------------ */
/* CBAM illustrative model                                            */
/* ------------------------------------------------------------------ */

export const CBAM_MODEL = {
	product: 'CN 7604 — Aluminium bars & profiles',
	/** Indicative default value incl. date-effective markup (tCO2e per tonne). */
	defaultIntensity: 7.9,
	/** Sample measured actual embedded emissions (tCO2e per tonne). */
	actualIntensity: 5.4,
	/** Indicative CBAM certificate price (EUR per tCO2e). */
	certificatePrice: 76,
	minTonnes: 50,
	maxTonnes: 1500
};

export function cbamExposure(tonnes: number) {
	const def = tonnes * CBAM_MODEL.defaultIntensity * CBAM_MODEL.certificatePrice;
	const act = tonnes * CBAM_MODEL.actualIntensity * CBAM_MODEL.certificatePrice;
	return {
		defaultEur: def,
		actualEur: act,
		deltaEur: def - act,
		defaultT: tonnes * CBAM_MODEL.defaultIntensity,
		actualT: tonnes * CBAM_MODEL.actualIntensity
	};
}

/* ------------------------------------------------------------------ */
/* FreightLink corridors                                              */
/* ------------------------------------------------------------------ */

export const DIESEL_KG_CO2_PER_L = 2.68;

export interface Corridor {
	id: 'DEL-BOM' | 'LDH-DEL';
	label: string;
	from: { city: string; code: string; x: number; y: number };
	to: { city: string; code: string; x: number; y: number };
	/** Where the freed container goes next — another shipper’s load in the ZENRES network. */
	next: { city: string; code: string; x: number; y: number };
	km: number;
	outbound: string;
	networkLoad: string;
	/** Kilometres the truck would otherwise run empty back to base. */
	emptyKmAvoided: number;
	/** Detour to the next network pickup. */
	pickupKm: number;
	vehicle: string;
	payload: string;
	baselineFuelL: number;
	matchedFuelL: number;
}

export const CORRIDORS: Corridor[] = [
	{
		id: 'DEL-BOM',
		label: 'Delhi → Mumbai',
		from: { city: 'Delhi', code: 'DEL', x: 300, y: 110 },
		to: { city: 'Mumbai', code: 'BOM', x: 150, y: 330 },
		next: { city: 'Pune', code: 'PNQ', x: 190, y: 360 },
		km: 1415,
		outbound: 'Antique brass lanterns, 18 t — your export to Nhava Sheva',
		networkLoad: 'Packaged machine parts, 14 t — another shipper, Bhiwandi → Pune',
		emptyKmAvoided: 1415,
		pickupKm: 38,
		vehicle: '32 ft multi-axle container',
		payload: '21 t rated',
		baselineFuelL: 180,
		matchedFuelL: 140
	},
	{
		id: 'LDH-DEL',
		label: 'Ludhiana → Delhi',
		from: { city: 'Ludhiana', code: 'LDH', x: 250, y: 40 },
		to: { city: 'Delhi', code: 'DEL', x: 300, y: 110 },
		next: { city: 'Jaipur', code: 'JAI', x: 255, y: 175 },
		km: 310,
		outbound: 'Steel fasteners, 9 t — your consignment to ICD Tughlakabad',
		networkLoad: 'Textile cartons, 7 t — another shipper, Okhla → Jaipur',
		emptyKmAvoided: 310,
		pickupKm: 14,
		vehicle: '19 ft closed body',
		payload: '10 t rated',
		baselineFuelL: 64,
		matchedFuelL: 51
	}
];

export const FREIGHT_STAGES = [
	{ key: 'outbound', name: 'Your shipment', detail: 'The loaded truck leaves your factory with your export consignment, QR attached.', filter: 'Shipment booked • consignment QR attached' },
	{ key: 'delivery', name: 'Delivered', detail: 'Your consignment is delivered and scanned at the ICD or port. Your job is done — the container is now free.', filter: 'Delivery QR scan • POD captured' },
	{ key: 'capacity', name: 'Released to network', detail: 'Instead of driving back empty, the freed vehicle is listed to the ZENRES network with its location, window, payload and type.', filter: 'Location • window • payload • vehicle type' },
	{ key: 'demand', name: 'Network demand', detail: 'Other shippers in the network post loads near the drop point — to any destination, not just back to you.', filter: 'Pickup radius • weight • dimensions • cargo type' },
	{ key: 'match', name: 'Network match', detail: 'Hard filters first — location, window, payload, vehicle, cargo rules, valid documents — then ranked by pickup detour, availability, quote and reliability.', filter: 'Hard filters → rank(detour, availability, quote, reliability)' },
	{ key: 'booking', name: 'Quote & booking', detail: 'The next shipper gets an itemised quote with taxes, extras and cancellation terms. Booking needs explicit authorised acceptance — never auto-booked.', filter: 'Itemised quote • disclosed fee • explicit acceptance' },
	{ key: 'transit', name: 'Re-dispatched', detail: 'Pickup QR scanned at the new load. The container keeps working for the network; GPS only when the carrier opts in.', filter: 'Pickup QR • GPS consent • milestone events' },
	{ key: 'pod', name: 'Digital POD', detail: 'Digital proof of delivery closes the modelled trip; freight invoices are designed to sync back to Tally.', filter: 'Digital POD • freight invoice → Tally' }
] as const;

/* ------------------------------------------------------------------ */
/* QR passport demo                                                   */
/* ------------------------------------------------------------------ */

export const PASSPORT_DEMO = {
	container: { code: 'ZV-001', token: '01JD8ZV001CNTR7Q4M2X9KPWBA', status: 'Ready to dispatch', route: 'Pune → JNPT Nhava Sheva → Rotterdam' },
	batches: [
		{ code: 'A-101', token: '01JD8ZA101BTCH3N6R1VQ8MZTE', product: 'Aluminium bars', cn: '76042910', qty: '6.0 t', tco2e: '5.38', quality: 'Measured' },
		{ code: 'A-102', token: '01JD8ZA102BTCH9H2K7WD4FXRC', product: 'Aluminium bars', cn: '76042910', qty: '5.5 t', tco2e: '5.41', quality: 'Measured' },
		{ code: 'A-103', token: '01JD8ZA103BTCH5T8P3LJ6NYGS', product: 'Extruded profiles', cn: '76042100', qty: '6.5 t', tco2e: '5.62', quality: 'Supplier-reported' }
	],
	views: [
		{ id: 'public', name: 'Public buyer view', fields: ['Manufacturer', 'Product & CN code', 'Batch & production date', 'Approved carbon badge', 'Verification tier'] },
		{ id: 'partner', name: 'Authenticated partner view', fields: ['Everything public', 'Linked batches & quantities', 'Dispatch milestones', 'Transport documents', 'Calculation summary'] },
		{ id: 'private', name: 'Private manufacturer view', fields: ['Everything partner', 'BOM & precursor lots', 'Meter evidence', 'Costing', 'Audit hash trail'] }
	]
};
