/**
 * ZENRES public-site content model.
 * All commercial terms and numeric claims mirror the ZENRES Complete Subscription & FreightLink
 * Blueprint (v2) and the Product Concept & Team Brief. Estimates are always labelled illustrative.
 */

export const NAV_LINKS = [
	{ label: 'Export OS', href: '/#lifecycle' },
	{ label: 'Platform', href: '/#platform' },
	{ label: 'Features', href: '/features' },
	{ label: 'FreightLink', href: '/freightlink' },
	{ label: 'Pricing', href: '/pricing' },
	{ label: 'Support', href: '/support' }
] as const;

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
	pricing: 'All contract pricing is in USD, excluding applicable taxes. INR and EUR figures are indicative conversions.'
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
	features: string[];
}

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
			'1 plant, up to 5 product lines',
			'Tally.ERP 9 CSV import',
			'BOM costing & FOB quote builder',
			'Compliance vault: IEC, RCMC, LUT, Sedex',
			'Commercial invoice & packing list templates',
			'Measured carbon basics (Scope 1 & 2)',
			'Batch QR passports & ZENRES Connect profile'
		]
	},
	{
		id: 'growth',
		name: 'MSME Growth',
		tagline: 'The full export lifecycle, automated',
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
			'Up to 3 plants, unlimited product lines',
			'Time & Action plans with delay alerts',
			'Inline, midline & final inspections + lab reports',
			'Auto-drafted invoice, packing list, e-way bill & shipping bill pack',
			'B/L hold, payment tracking, e-BRC, RoDTEP & drawback',
			'Full carbon engine with audit locker',
			'FreightLink network re-dispatch & digital POD'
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
			'Unlimited plants & export entities',
			'Supplier & job-worker network (15 included, scales to 500)',
			'Portfolio T&A, QC and shipment control tower',
			'Consolidated compliance & buyer audit packs',
			'Forwarder & CHA coordination workspace',
			'FreightLink fleet view & cargo consolidation',
			'Dedicated account manager'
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
		body: 'Your books stay in Tally.ERP 9. ZENRES reads sales and purchase ledgers, BOMs and inventory movement so costing, stock, cash and the live 3D factory view stay in step with the records you already trust.',
		capabilities: ['Tally.ERP 9 CSV / XML / ODBC sync', 'Live costing & margins', 'Inventory & BOMs', 'Cash & receivables', '3D digital twin of the plant', 'Workers, energy & output per zone'],
		metric: { label: 'Voucher dedupe', value: 'Idempotent' }
	},
	{
		index: '02',
		name: 'ZENRES Carbon',
		headline: 'Every tonne, measured.',
		body: 'Meter readings, fuel logs and supplier declarations roll up into a footprint for every batch — each figure labelled for what it is, and ready for any buyer or regulator that asks.',
		capabilities: ['Scope 1 & 2 activity capture', 'OCR & WhatsApp floor-bot ingestion', 'Per-batch footprints', 'Measured vs estimated labels', 'Buyer-ready reports', 'EU CBAM export packs'],
		metric: { label: 'Data-quality tiers', value: '4' }
	},
	{
		index: '03',
		name: 'ZENRES Trace & FreightLink',
		headline: 'A passport for every batch. No empty kilometres.',
		body: 'Product/Batch QR and Container/Shipment QR are linked in one ledger. Once your container is delivered, FreightLink hands its freed capacity to the ZENRES network so the next shipper’s load keeps it moving.',
		capabilities: ['Product / Batch QR', 'Container / Shipment QR', 'Selective off-chain hash anchoring', 'Network re-dispatch of freed capacity', 'QR pickup & delivery', 'Digital proof of delivery'],
		metric: { label: 'Linked QR systems', value: '2' }
	},
	{
		index: '04',
		name: 'ZENRES Connect',
		headline: 'Found by buyers. Trusted by importers.',
		body: 'Verified profiles and evidence-backed catalogues put export-ready factories in front of international buyers — with structured RFQs landing in one inbox, already matched to what you make.',
		capabilities: ['Verified supplier profiles', 'Evidence-backed catalogues', 'Structured RFQ workflows', 'Side-by-side quote comparison', 'Trade-fair lead capture', 'Disclosed intermediary introductions'],
		metric: { label: 'RFQ inbox', value: 'One' }
	}
] as const;

/* ------------------------------------------------------------------ */
/* Eight-step journey                                                 */
/* ------------------------------------------------------------------ */

export const JOURNEY = [
	{ n: '01', title: 'Costing', body: 'BOM, wastage, finishing, packing and inland freight roll up into an FOB quote — with RoDTEP and drawback already counted.', tag: 'BOM → FOB quote' },
	{ n: '02', title: 'CAD & sample', body: 'Prototypes are checked against the buyer’s approved CAD drawing and every finish — powder coat, antique — is logged before bulk.', tag: 'Prototype vs CAD' },
	{ n: '03', title: 'Production', body: 'A Time & Action plan tracks every milestone to the ex-factory date and flags delays while there is still buffer to absorb them.', tag: 'T&A, live' },
	{ n: '04', title: 'Inspections', body: 'Inline, midline and final inspections, plus accredited drop tests — each stamped, timed and attached to the order.', tag: 'Inline · Midline · Final' },
	{ n: '05', title: 'Compliance', body: 'Sedex, environmental clearance, IEC, RCMC, AD code, LUT and ISPM-15 in one vault, with renewals drafted before they lapse.', tag: 'Audit-ready vault' },
	{ n: '06', title: 'Customs & docs', body: 'Invoice, packing list, e-invoice, e-way bill, shipping bill and certificate of origin — generated from one order, filed through ICEGATE.', tag: 'ICEGATE · LEO' },
	{ n: '07', title: 'FOB shipment', body: 'Factory to ICD to port to vessel, each checkpoint tracked — and the freed container handed to the FreightLink network.', tag: 'B/L on board' },
	{ n: '08', title: 'Payment', body: 'The original B/L stays with you until funds land. Then e-BRC, RoDTEP and drawback are filed and the cycle closes.', tag: 'e-BRC · RoDTEP' }
] as const;

/* ------------------------------------------------------------------ */
/* Domestic mode stages & pillars                                     */
/* ------------------------------------------------------------------ */

export const DOMESTIC_STAGES = [
	{
		n: '01',
		name: 'Tally & Costing',
		title: 'Books synced.',
		accent: 'Margins live.',
		body: 'Tally.ERP 9 ledgers, BOMs, wastage and job-worker charges roll straight into batch costing — without replacing the accounting software your team already trusts.',
		points: ['Idempotent Tally CSV / XML / ODBC sync', 'BOM & job-worker rate cards', 'Live SKU margin & receivables view']
	},
	{
		n: '02',
		name: '3D Plant Twin',
		title: 'Every zone,',
		accent: 'visible live.',
		body: 'Inspect lines, furnaces, packaging conveyors and shift headcounts on a real-time 3D twin of your factory floor, with electricity and fuel meters mapped per zone.',
		points: ['Interactive 3D & 2D CAD floor twin', 'Shift roster & active WIP tracking', 'Zone-level kW & diesel meter logs']
	},
	{
		n: '03',
		name: 'Quality & Stock',
		title: 'Floor QC.',
		accent: 'Zero blind spots.',
		body: 'Inline and final floor inspections tie directly to raw material, WIP and finished-goods inventory — flagging low-stock SKUs before dispatch slips.',
		points: ['Floor QC checkpoints per batch', 'Raw, WIP & finished goods ledger', 'Automated low-stock reorder alerts']
	},
	{
		n: '04',
		name: 'GST & Dispatch',
		title: 'Tax docs,',
		accent: 'one click.',
		body: 'One sales order generates your GST tax invoice, delivery challan, e-Invoice IRN and e-Way bill — ready for factory gate-out.',
		points: ['GST tax invoice & e-Invoice IRN', 'e-Way bill & delivery challan', 'Batch QR passport for every lot']
	},
	{
		n: '05',
		name: 'FreightLink & POD',
		title: 'No empty',
		accent: 'kilometres.',
		body: 'Once your truck delivers on Delhi ↔ Mumbai or Ludhiana ↔ Delhi, FreightLink matches its freed return capacity to the next load — closing with QR pickup and digital POD synced back to Tally.',
		points: ['Hard-filtered backhaul matching', 'QR pickup & digital proof of delivery', 'Freight invoice auto-synced to Tally']
	}
] as const;

export const DOMESTIC_PILLARS = [
	{
		index: '01',
		name: 'Tally & Business Core',
		headline: 'Connect Tally. Never replace it.',
		body: 'Your books stay in Tally.ERP 9. ZENRES reads sales, purchase, BOM and stock vouchers so margins, inventory and cash stay live without double entry.',
		capabilities: ['Tally.ERP 9 CSV / XML / ODBC sync', 'Idempotent voucher deduplication', 'BOM costing & margin tracking', 'Raw, WIP & finished-goods stock', 'Receivables & payables aging', 'GST e-Invoice & e-Way bill prep'],
		metric: { label: 'Voucher dedupe', value: 'Idempotent' }
	},
	{
		index: '02',
		name: '3D Factory Digital Twin',
		headline: 'Your plant floor, live in 3D.',
		body: 'Walk every production line, furnace, packaging conveyor and warehouse rack in an interactive 3D CAD twin synced with shift workers, batch progress and live kW load.',
		capabilities: ['Interactive 3D & 2D SVG CAD views', 'Zone-by-zone worker & shift rosters', 'Live batch progress & WIP crates', 'Cross-tab real-time zone edits', 'Vernacular WhatsApp floor-bot logs', 'Scope 1 & 2 electricity & diesel logs'],
		metric: { label: 'Plant twin', value: 'Live 3D' }
	},
	{
		index: '03',
		name: 'FreightLink India',
		headline: 'No empty kilometres on domestic lanes.',
		body: 'After unloading at destination, freed container and closed-body trucks match nearby loads via deterministic hard filters — cutting empty runs and diesel waste with digital POD.',
		capabilities: ['Delhi ↔ Mumbai & Ludhiana ↔ Delhi lanes', 'Hard filters: payload, window, RC/permit', 'Transparent 0.35/0.30/0.25/0.10 ranking', 'QR pickup & delivery verification', 'Consent-based trip GPS', 'Digital POD → Tally freight sync'],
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
	{ key: 'pod', name: 'Digital POD', detail: 'Digital proof of delivery closes the next trip; freight invoices sync to Tally for whoever booked them.', filter: 'Digital POD • freight invoice → Tally' }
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
