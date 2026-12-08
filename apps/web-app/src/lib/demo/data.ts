/**
 * Fictional sample OEM and plant data for the public workspace.
 * All company, site, person, product, and certification records are examples.
 */

export type MachineState = 'run' | 'idle' | 'setup' | 'down' | 'off';
export type Stage = 'engineering' | 'sheet_metal' | 'coil' | 'assembly' | 'testing' | 'packing' | 'dispatched';
export type Priority = 'normal' | 'high' | 'critical';
export type SensorLayer = 'product' | 'lab' | 'floor';
export type TestKind = 'coil_leak' | 'fan_amca' | 'ccu_run' | 'casing_leak';
export type TestResult = 'pass' | 'fail' | 'running';

export interface Machine {
	id: string;
	code: string;
	name: string;
	model: string;
	maker: string;
	zone: string;
	state: MachineState;
	detail?: string;
	availability: number;
	performance: number;
	quality: number;
	kw: number;
	ratedKw: number;
	cycles: number;
	mtbfH: number;
	lastPm: number;
	pmEveryDays: number;
	protocol: string;
	criticality: 'A' | 'B' | 'C';
}

export interface ProductLine {
	id: string;
	name: string;
	family: string;
	cell: string;
	unit: string;
	/** bill-of-materials mass, kg per unit */
	bom: { steel: number; aluminium: number; copper: number; insulation: number; electronics: number; other: number };
	/** manufacturing energy kWh per unit */
	kwh: number;
	taktH: number;
	certs: string[];
}

export interface WorkOrder {
	id: string;
	customer: string;
	project: string;
	city: string;
	product: string;
	model: string;
	qty: number;
	done: number;
	stage: Stage;
	priority: Priority;
	due: number;
	created: number;
	owner: string;
	notes?: string;
	serials: string[];
}

export interface Sensor {
	id: string;
	tag: string;
	name: string;
	layer: SensorLayer;
	zone: string;
	protocol: string;
	unit: string;
	value: number;
	lo: number;
	hi: number;
	/** natural drift amplitude for the simulator */
	jitter: number;
	history: number[];
}

export interface TestRecord {
	id: string;
	kind: TestKind;
	ref: string;
	wo?: string;
	at: number;
	operator: string;
	result: TestResult;
	readings: Record<string, number | string>;
	note?: string;
}

export interface Concern {
	id: string;
	board: 'internal' | 'customer';
	title: string;
	source: string;
	owner: string;
	opened: number;
	status: 'open' | 'containment' | 'root_cause' | 'closed';
	rank: number;
}

export interface Ticket {
	id: string;
	machine: string;
	kind: 'breakdown' | 'preventive' | 'calibration' | 'improvement';
	title: string;
	opened: number;
	status: 'open' | 'in_progress' | 'done';
	assignee: string;
	downtimeMin: number;
}

export interface Material {
	id: string;
	sku: string;
	name: string;
	category: 'sheet' | 'coil' | 'tube' | 'fan' | 'insulation' | 'electrical' | 'consumable' | 'filter';
	uom: string;
	qty: number;
	reorder: number;
	max: number;
	location: string;
	supplier: string;
	leadDays: number;
	unitCost: number;
	/** kgCO₂e per uom */
	ef: number;
}

export interface Incident {
	id: string;
	kind: 'near_miss' | 'unsafe_act' | 'unsafe_condition' | 'first_aid' | 'lti';
	zone: string;
	title: string;
	at: number;
	reporter: string;
	status: 'open' | 'action' | 'closed';
	action?: string;
}

export interface Permit {
	id: string;
	kind: 'hot_work' | 'height' | 'electrical' | 'confined';
	zone: string;
	title: string;
	from: number;
	to: number;
	holder: string;
	status: 'active' | 'closed' | 'requested';
}

export interface Shipment {
	id: string;
	wo: string;
	to: string;
	city: string;
	km: number;
	vehicle: string;
	transporter: string;
	status: 'planned' | 'loading' | 'in_transit' | 'delivered' | 'installing';
	departs: number;
	eta: number;
	units: number;
	kgCo2e: number;
	backhaul?: { from: string; load: string; savingInr: number; kmSaved: number };
}

export interface Person {
	id: string;
	name: string;
	role: string;
	area: string;
	shift: 'A' | 'B' | 'G';
	access: 'admin' | 'supervisor' | 'operator' | 'viewer';
	initials: string;
}

export interface Note {
	id: string;
	at: number;
	tone: 'info' | 'ok' | 'warn' | 'alert';
	title: string;
	body: string;
	href?: string;
	read: boolean;
}

export interface EventLog {
	id: string;
	at: number;
	kind: 'production' | 'quality' | 'machine' | 'safety' | 'energy' | 'dispatch' | 'stores';
	text: string;
}

const now = Date.now();
const H = 3600e3;
const D = 86400e3;

export const DEMO_OEM = { name: 'Kaveri Thermal', suffix: '(fictional sample OEM)' } as const;
export const SAMPLE_SNAPSHOT = '8 Dec 2026, 09:00 IST';

export const ORG = {
	name: DEMO_OEM.name,
	short: DEMO_OEM.name,
	parent: DEMO_OEM.suffix,
	site: 'Kaveri Park · Unit 1',
	city: 'Sample City, India',
	plotM2: 10000,
	shopFloorM2: 4847,
	officeM2: 750,
	builtUpM2: '~5,1xx',
	mezzM2: '~8xx',
	people: 450,
	certs: ['Sample ISO 9001 controls', 'Sample ISO 14001 controls', 'Sample ISO 45001 controls', 'Sample ISO 50001 controls'],
	gridEf: 0.727 // kgCO₂/kWh, India CEA grid emission factor used across the workspace
};

export const SITES = [
	{ id: 'u1', name: 'Kaveri Park · Unit 1', address: 'Sample City, India', area: 'Example: 10,000 m² plot · 4,847 m² shop floor', role: 'Sample AHU, close-control unit, fan, and coil cells', status: 'live' as const, lat: 28.47, lon: 77.53 },
	{ id: 'u2', name: 'Kaveri Park · Unit 2', address: 'Sample City, India', area: 'Illustrative expansion site', role: 'Example warehousing and sub-assembly', status: 'onboarding' as const, lat: 28.48, lon: 77.55 },
	{ id: 'pune', name: 'South Campus', address: 'Sample South City, India', area: 'Illustrative planned site', role: 'Example CRAH, FWU, CDU, AHU, and coil production', status: 'planned' as const, lat: 18.52, lon: 73.86 }
];

export const PRODUCTS: ProductLine[] = [
	{ id: 'eqm', name: 'air handling unit', family: 'Modular AHU', cell: 'ahu', unit: 'unit', bom: { steel: 1480, aluminium: 120, copper: 95, insulation: 210, electronics: 18, other: 60 }, kwh: 640, taktH: 22, certs: ['Example EN 1886 method', 'sample AHU controls'] },
	{ id: 'cair', name: 'hygienic air handling unit', family: 'Hygienic / pharma AHU', cell: 'ahu', unit: 'unit', bom: { steel: 1760, aluminium: 140, copper: 110, insulation: 240, electronics: 22, other: 80 }, kwh: 760, taktH: 28, certs: ['Example EN 1886 method', 'Hygienic design'] },
	{ id: 'ccu', name: 'Close-control unit', family: 'Precision close-control unit', cell: 'ccu', unit: 'unit', bom: { steel: 310, aluminium: 42, copper: 58, insulation: 22, electronics: 26, other: 34 }, kwh: 210, taktH: 9, certs: ['Sample controller', 'EC plug fans'] },
	{ id: 'jm', name: 'Axial fan unit', family: 'Industrial axial fan', cell: 'fab', unit: 'unit', bom: { steel: 260, aluminium: 38, copper: 14, insulation: 0, electronics: 3, other: 12 }, kwh: 95, taktH: 5, certs: ['Example AMCA 210 method', 'Example AMCA 300 method'] },
	{ id: 'jt', name: 'jet fan unit', family: 'Car-park / tunnel jet fan', cell: 'fab', unit: 'unit', bom: { steel: 95, aluminium: 12, copper: 8, insulation: 0, electronics: 2, other: 6 }, kwh: 38, taktH: 2.5, certs: ['Example AMCA 210 method'] },
	{ id: 'coil', name: 'Fin-tube coil', family: 'Cu/Al heat-exchanger coil', cell: 'coil', unit: 'coil', bom: { steel: 18, aluminium: 46, copper: 62, insulation: 0, electronics: 0, other: 2 }, kwh: 44, taktH: 3, certs: ['Example AHRI method', 'Immersion leak tested'] }
];
export const productById = (id: string) => PRODUCTS.find((p) => p.id === id);

/** Embodied emission factors, kgCO₂e per kg (cradle-to-gate, India-weighted where relevant). */
export const MATERIAL_EF = { steel: 2.6, aluminium: 16.5, copper: 4.1, insulation: 3.2, electronics: 24, other: 3 } as const;

export const MACHINES: Machine[] = [
	{ id: 'm-amada', code: 'PNL1-PUNCH', name: 'Turret punch', model: 'AE 2510 NT', maker: 'Amada', zone: 'panel1', state: 'run', availability: 0.91, performance: 0.88, quality: 0.993, kw: 18, ratedKw: 30, cycles: 412880, mtbfH: 410, lastPm: now - 19 * D, pmEveryDays: 30, protocol: 'OPC UA', criticality: 'A' },
	{ id: 'm-ehp110', code: 'PNL2-PB1', name: 'CNC press brake', model: 'EHP 110', maker: 'EHP', zone: 'panel2', state: 'run', availability: 0.88, performance: 0.84, quality: 0.989, kw: 11, ratedKw: 15, cycles: 198330, mtbfH: 360, lastPm: now - 9 * D, pmEveryDays: 30, protocol: 'Modbus TCP', criticality: 'A' },
	{ id: 'm-pb2', code: 'PNL2-PB2', name: 'Panel bending · second brake', model: 'PB 80', maker: 'Press brake', zone: 'panel2', state: 'setup', detail: 'Tool change for 1.2 mm PPGI', availability: 0.82, performance: 0.8, quality: 0.985, kw: 3, ratedKw: 11, cycles: 120410, mtbfH: 290, lastPm: now - 27 * D, pmEveryDays: 30, protocol: 'Modbus TCP', criticality: 'B' },
	{ id: 'm-foam', code: 'PNL3-PNL', name: 'Panel line · insulated skins', model: 'panel station', maker: 'Double-skin', zone: 'panel3', state: 'run', availability: 0.93, performance: 0.86, quality: 0.981, kw: 6, ratedKw: 9, cycles: 38620, mtbfH: 520, lastPm: now - 12 * D, pmEveryDays: 45, protocol: 'Modbus RTU', criticality: 'B' },
	{ id: 'm-decoil', code: 'COIL-DEC', name: 'Coil line · foil feed', model: 'decoiler', maker: 'Fin-foil', zone: 'coil', state: 'run', availability: 0.95, performance: 0.9, quality: 0.997, kw: 2, ratedKw: 4, cycles: 0, mtbfH: 900, lastPm: now - 6 * D, pmEveryDays: 60, protocol: 'Modbus RTU', criticality: 'C' },
	{ id: 'm-finpress', code: 'COIL-FIN', name: 'Coil line · fin forming', model: 'fin press', maker: 'High-speed', zone: 'coil', state: 'run', availability: 0.9, performance: 0.87, quality: 0.995, kw: 22, ratedKw: 37, cycles: 2210450, mtbfH: 340, lastPm: now - 22 * D, pmEveryDays: 30, protocol: 'Modbus TCP', criticality: 'A' },
	{ id: 'm-hairpin', code: 'COIL-HPB', name: 'Coil line · tube forming', model: 'P-M/19', maker: 'Hairpin bender', zone: 'coil', state: 'down', detail: 'Mandrel lubrication fault · E-214', availability: 0.78, performance: 0.83, quality: 0.99, kw: 0, ratedKw: 15, cycles: 845120, mtbfH: 210, lastPm: now - 34 * D, pmEveryDays: 30, protocol: 'Modbus TCP', criticality: 'A' },
	{ id: 'm-braze', code: 'COIL-BRZ', name: 'Coil line · joining', model: 'expansion tables', maker: 'Brazing &', zone: 'coil', state: 'run', availability: 0.92, performance: 0.81, quality: 0.986, kw: 9, ratedKw: 18, cycles: 52300, mtbfH: 480, lastPm: now - 14 * D, pmEveryDays: 45, protocol: 'Modbus RTU', criticality: 'B' },
	{ id: 'm-tank', code: 'COIL-LKT', name: 'Coil line · leak test', model: 'leak-test tank', maker: 'Immersion', zone: 'coil', state: 'run', availability: 0.97, performance: 0.92, quality: 1, kw: 3, ratedKw: 5, cycles: 9150, mtbfH: 1200, lastPm: now - 4 * D, pmEveryDays: 90, protocol: 'Modbus RTU', criticality: 'B' },
	{ id: 'm-bav', code: 'FAB-ROLL', name: 'Fan casing rolling', model: 'three-roll bender', maker: 'BAV', zone: 'fab', state: 'idle', detail: 'Waiting for 3 mm casing blanks', availability: 0.86, performance: 0.78, quality: 0.992, kw: 1, ratedKw: 22, cycles: 41200, mtbfH: 620, lastPm: now - 16 * D, pmEveryDays: 45, protocol: 'Modbus RTU', criticality: 'B' },
	{ id: 'm-frame', code: 'FAB-FRM', name: 'Fabrication · frames', model: 'assembly jig', maker: 'Frame', zone: 'fab', state: 'run', availability: 0.94, performance: 0.85, quality: 0.99, kw: 4, ratedKw: 8, cycles: 18300, mtbfH: 800, lastPm: now - 20 * D, pmEveryDays: 60, protocol: 'Manual', criticality: 'C' },
	{ id: 'm-crane', code: 'AHU-CRANE', name: 'AHU bay lifting', model: '5 t', maker: 'EOT crane', zone: 'ahu3', state: 'run', availability: 0.98, performance: 0.9, quality: 1, kw: 7, ratedKw: 12, cycles: 30120, mtbfH: 1500, lastPm: now - 25 * D, pmEveryDays: 30, protocol: 'Modbus RTU', criticality: 'A' },
	{ id: 'm-ccu-a', code: 'CCU-ISL-A', name: 'close-control unit line', model: 'island A', maker: 'CCU assembly', zone: 'ccu', state: 'run', availability: 0.93, performance: 0.88, quality: 0.984, kw: 5, ratedKw: 8, cycles: 2310, mtbfH: 700, lastPm: now - 8 * D, pmEveryDays: 60, protocol: 'BACnet IP', criticality: 'B' },
	{ id: 'm-ccu-b', code: 'CCU-ISL-B', name: 'close-control unit line', model: 'island B', maker: 'CCU assembly', zone: 'ccu', state: 'run', availability: 0.9, performance: 0.86, quality: 0.979, kw: 5, ratedKw: 8, cycles: 2205, mtbfH: 700, lastPm: now - 8 * D, pmEveryDays: 60, protocol: 'BACnet IP', criticality: 'B' },
	{ id: 'm-charge', code: 'CCU-CHG', name: 'CCU · refrigerant charge', model: 'charging station', maker: 'Refrigerant', zone: 'ccu', state: 'idle', availability: 0.95, performance: 0.8, quality: 0.998, kw: 1, ratedKw: 3, cycles: 4410, mtbfH: 900, lastPm: now - 41 * D, pmEveryDays: 90, protocol: 'Modbus TCP', criticality: 'B' },
	{ id: 'm-chamber', code: 'LAB-CHB', name: 'Lab for CCU · T/RH', model: 'test chamber', maker: 'Climatic', zone: 'cculab', state: 'run', availability: 0.96, performance: 0.9, quality: 1, kw: 26, ratedKw: 40, cycles: 1920, mtbfH: 1100, lastPm: now - 11 * D, pmEveryDays: 90, protocol: 'BACnet IP', criticality: 'A' },
	{ id: 'm-fanrig', code: 'FAN-RIG', name: 'Lab · air performance', model: 'fan test rig', maker: 'Example AMCA 210 method', zone: 'fantest', state: 'run', availability: 0.94, performance: 0.89, quality: 1, kw: 14, ratedKw: 55, cycles: 3380, mtbfH: 1000, lastPm: now - 29 * D, pmEveryDays: 30, protocol: 'Modbus TCP', criticality: 'A' },
	{ id: 'm-fork1', code: 'MH-FLT1', name: 'Material handling', model: 'forklift 2.5 t', maker: 'Electric', zone: 'aisle', state: 'run', availability: 0.92, performance: 0.8, quality: 1, kw: 4, ratedKw: 8, cycles: 0, mtbfH: 600, lastPm: now - 17 * D, pmEveryDays: 30, protocol: 'Telematics', criticality: 'C' },
	{ id: 'm-comp', code: 'UT-AIR', name: 'Utilities · compressed air', model: '37 kW VSD', maker: 'Screw compressor', zone: 'utility', state: 'run', availability: 0.99, performance: 0.76, quality: 1, kw: 28, ratedKw: 37, cycles: 0, mtbfH: 2500, lastPm: now - 52 * D, pmEveryDays: 60, protocol: 'Modbus TCP', criticality: 'A' }
];

const serials = (prefix: string, n: number, start: number) => Array.from({ length: n }, (_, i) => `${prefix}-${String(start + i).padStart(4, '0')}`);

export const STAGES: { id: Stage; label: string; short: string }[] = [
	{ id: 'engineering', label: 'Engineering', short: 'ENG' },
	{ id: 'sheet_metal', label: 'Sheet metal', short: 'SHM' },
	{ id: 'coil', label: 'Coil', short: 'COIL' },
	{ id: 'assembly', label: 'Assembly', short: 'ASM' },
	{ id: 'testing', label: 'Testing', short: 'TST' },
	{ id: 'packing', label: 'Packing', short: 'PCK' },
	{ id: 'dispatched', label: 'Dispatched', short: 'DSP' }
];

export const WORK_ORDERS: WorkOrder[] = [
	{ id: 'WO-2612-041', customer: 'Sample Pharma A', project: 'Pharma block HVAC retrofit', city: 'Delhi', product: 'cair', model: 'hygienic air handling unit 30-21 hygienic', qty: 6, done: 4, stage: 'assembly', priority: 'high', due: now + 6 * D, created: now - 24 * D, owner: 'Sample AHU lead', serials: serials('KT-S1-CAIR-26', 6, 412), notes: 'Sample installation note.' },
	{ id: 'WO-2612-044', customer: 'Sample Pharma B', project: 'OSD facility expansion', city: 'Aurangabad', product: 'cair', model: 'hygienic air handling unit 24-18', qty: 8, done: 3, stage: 'assembly', priority: 'normal', due: now + 19 * D, created: now - 11 * D, owner: 'Sample AHU lead', serials: serials('KT-S1-CAIR-26', 8, 418) },
	{ id: 'WO-2612-046', customer: 'Sample office campus', project: 'Tower B fresh-air units', city: 'Noida', product: 'eqm', model: 'air handling unit 12-09 FAHU', qty: 6, done: 1, stage: 'assembly', priority: 'normal', due: now + 14 * D, created: now - 12 * D, owner: 'Sample AHU lead', serials: serials('KT-S1-EQM-26', 6, 340) },
	{ id: 'WO-2612-047', customer: 'Sample data centre campus', project: 'Hall 3 white-space cooling', city: 'Navi Mumbai', product: 'ccu', model: 'close-control unit F 120 A', qty: 24, done: 15, stage: 'testing', priority: 'critical', due: now + 3 * D, created: now - 30 * D, owner: 'Sample cooling lead', serials: serials('KT-S1-CCU-26', 24, 1203), notes: 'Customer witness test booked in CCU Lab.' },
	{ id: 'WO-2612-049', customer: 'Sample parking complex', project: 'Basement jet-fan ventilation', city: 'Noida', product: 'jt', model: 'jet fan unit 400 reversible', qty: 40, done: 40, stage: 'packing', priority: 'normal', due: now + 2 * D, created: now - 18 * D, owner: 'Sample fabrication lead', serials: serials('KT-S1-JT-26', 40, 2210) },
	{ id: 'WO-2612-050', customer: 'Sample hospital', project: 'OT & ICU air handling', city: 'Gurugram', product: 'eqm', model: 'air handling unit 18-12', qty: 5, done: 0, stage: 'engineering', priority: 'normal', due: now + 32 * D, created: now - 3 * D, owner: 'Sample AHU lead', serials: serials('KT-S1-EQM-26', 5, 330) },
	{ id: 'WO-2612-052', customer: 'South Campus', project: 'Plant-to-plant CRAH coil supply', city: 'Pune', product: 'coil', model: '6-row Cu/Al 3/8" coil', qty: 60, done: 34, stage: 'coil', priority: 'high', due: now + 8 * D, created: now - 14 * D, owner: 'Sample coil engineer', serials: serials('KT-S1-COIL-26', 60, 5120) },
	{ id: 'WO-2612-053', customer: 'Sample pharma buyer C', project: 'Clean-room AHUs', city: 'Baddi', product: 'eqm', model: 'air handling unit 21-15', qty: 4, done: 2, stage: 'testing', priority: 'normal', due: now + 10 * D, created: now - 20 * D, owner: 'Sample AHU lead', serials: serials('KT-S1-EQM-26', 4, 326) },
	{ id: 'WO-2612-055', customer: 'Sample transit depot', project: 'Workshop smoke extract', city: 'Delhi', product: 'jm', model: 'axial fan unit 1600 mm', qty: 12, done: 7, stage: 'assembly', priority: 'high', due: now + 5 * D, created: now - 16 * D, owner: 'Sample fabrication lead', serials: serials('KT-S1-JM-26', 12, 880) },
	{ id: 'WO-2612-057', customer: 'Sample edge data centre', project: 'Edge pod precision cooling', city: 'Sample City', product: 'ccu', model: 'close-control unit F 60 A', qty: 10, done: 0, stage: 'sheet_metal', priority: 'normal', due: now + 21 * D, created: now - 5 * D, owner: 'Sample cooling lead', serials: serials('KT-S1-CCU-26', 10, 1227) },
	{ id: 'WO-2611-038', customer: 'Sample Pharma B', project: 'Utility block AHUs', city: 'Aurangabad', product: 'eqm', model: 'air handling unit 15-12', qty: 3, done: 3, stage: 'dispatched', priority: 'normal', due: now - 4 * D, created: now - 40 * D, owner: 'Sample AHU lead', serials: serials('KT-S1-EQM-26', 3, 318) },
	{ id: 'WO-2611-036', customer: 'Sample Pharma A', project: 'Warehouse ventilation', city: 'Delhi', product: 'jm', model: 'axial fan unit 1000 mm', qty: 8, done: 8, stage: 'dispatched', priority: 'normal', due: now - 9 * D, created: now - 38 * D, owner: 'Sample fabrication lead', serials: serials('KT-S1-JM-26', 8, 870) },
	{ id: 'WO-2612-058', customer: 'South Campus', project: 'Fan-wall coil batch 2', city: 'Pune', product: 'coil', model: '4-row Cu/Al 3/8" coil', qty: 48, done: 0, stage: 'engineering', priority: 'normal', due: now + 26 * D, created: now - 1 * D, owner: 'Sample coil engineer', serials: serials('KT-S1-COIL-26', 48, 5180) }
];

const hist = (base: number, j: number, n = 48) => {
	const out: number[] = [];
	let v = base;
	for (let i = 0; i < n; i++) {
		v = base + (v - base) * 0.7 + (Math.sin(i / 4) * 0.5 + (((i * 9301 + 49297) % 233280) / 233280 - 0.5)) * j;
		out.push(+v.toFixed(2));
	}
	return out;
};
const sensor = (s: Omit<Sensor, 'history'>): Sensor => ({ ...s, history: hist(s.value, s.jitter) });

export const SENSORS: Sensor[] = [
	// Layer 1 — product-embedded sensors on units in test / burn-in
	sensor({ id: 's1', tag: 'CCU-1205.SAT', name: 'close-control unit supply air temp', layer: 'product', zone: 'cculab', protocol: 'BACnet IP', unit: '°C', value: 18.2, lo: 16, hi: 20, jitter: 0.25 }),
	sensor({ id: 's2', tag: 'CCU-1205.RAT', name: 'close-control unit return air temp', layer: 'product', zone: 'cculab', protocol: 'BACnet IP', unit: '°C', value: 29.6, lo: 24, hi: 35, jitter: 0.35 }),
	sensor({ id: 's3', tag: 'CCU-1205.SH', name: 'EEV superheat', layer: 'product', zone: 'cculab', protocol: 'BACnet IP', unit: 'K', value: 6.1, lo: 4, hi: 9, jitter: 0.4 }),
	sensor({ id: 's4', tag: 'CCU-1205.LEAK', name: 'Water-leak tape', layer: 'product', zone: 'cculab', protocol: 'BACnet IP', unit: 'state', value: 0, lo: 0, hi: 0.5, jitter: 0 }),
	sensor({ id: 's5', tag: 'EQM-0327.FDP', name: 'Filter ΔP (F7 bag)', layer: 'product', zone: 'ahu4', protocol: 'BACnet MS/TP', unit: 'Pa', value: 112, lo: 40, hi: 250, jitter: 3 }),
	sensor({ id: 's6', tag: 'EQM-0327.AIRF', name: 'Ultrasonic airflow', layer: 'product', zone: 'ahu4', protocol: 'BACnet MS/TP', unit: 'm³/h', value: 18400, lo: 16000, hi: 21000, jitter: 140 }),
	sensor({ id: 's7', tag: 'EQM-0327.FANKW', name: 'EC fan power', layer: 'product', zone: 'ahu4', protocol: 'Modbus RTU', unit: 'kW', value: 7.4, lo: 0, hi: 9.5, jitter: 0.15 }),
	sensor({ id: 's8', tag: 'CAIR-0415.RH', name: 'Supply RH', layer: 'product', zone: 'ahu2', protocol: 'BACnet IP', unit: '%RH', value: 48, lo: 40, hi: 55, jitter: 0.8 }),
	// Layer 2 — QA lab & end-of-line rigs
	sensor({ id: 's9', tag: 'FAN.NZ.DP', name: 'AMCA nozzle ΔP', layer: 'lab', zone: 'fantest', protocol: 'Modbus TCP', unit: 'Pa', value: 642, lo: 0, hi: 1500, jitter: 9 }),
	sensor({ id: 's10', tag: 'FAN.RPM', name: 'Fan speed (tacho)', layer: 'lab', zone: 'fantest', protocol: 'Modbus TCP', unit: 'rpm', value: 1452, lo: 0, hi: 1500, jitter: 4 }),
	sensor({ id: 's11', tag: 'FAN.SPL', name: 'Sound pressure (AMCA 300)', layer: 'lab', zone: 'fantest', protocol: 'Modbus TCP', unit: 'dB(A)', value: 84.2, lo: 60, hi: 92, jitter: 0.6 }),
	sensor({ id: 's12', tag: 'LKT.P', name: 'Leak-test charge pressure', layer: 'lab', zone: 'coil', protocol: 'Modbus RTU', unit: 'bar', value: 31.8, lo: 30, hi: 33, jitter: 0.08 }),
	sensor({ id: 's13', tag: 'CHB.T', name: 'Climatic chamber temp', layer: 'lab', zone: 'cculab', protocol: 'BACnet IP', unit: '°C', value: 35.1, lo: 34, hi: 36, jitter: 0.12 }),
	sensor({ id: 's14', tag: 'CHB.RH', name: 'Climatic chamber RH', layer: 'lab', zone: 'cculab', protocol: 'BACnet IP', unit: '%RH', value: 40.4, lo: 38, hi: 42, jitter: 0.3 }),
	// Layer 3 — shop floor, machines & building
	sensor({ id: 's15', tag: 'HALL.T', name: 'Shop-floor temperature', layer: 'floor', zone: 'aisle', protocol: 'BACnet IP', unit: '°C', value: 27.4, lo: 18, hi: 34, jitter: 0.2 }),
	sensor({ id: 's16', tag: 'HALL.PM25', name: 'Shop-floor PM2.5', layer: 'floor', zone: 'panel2', protocol: 'MQTT', unit: 'µg/m³', value: 61, lo: 0, hi: 90, jitter: 3 }),
	sensor({ id: 's17', tag: 'OFF.CO2', name: 'Office CO₂ (DCV)', layer: 'floor', zone: 'office', protocol: 'BACnet IP', unit: 'ppm', value: 742, lo: 400, hi: 1000, jitter: 18 }),
	sensor({ id: 's18', tag: 'AIR.P', name: 'Compressed-air header', layer: 'floor', zone: 'utility', protocol: 'Modbus TCP', unit: 'bar', value: 6.8, lo: 6.2, hi: 7.5, jitter: 0.05 }),
	sensor({ id: 's19', tag: 'AIR.FLOW', name: 'Compressed-air flow', layer: 'floor', zone: 'utility', protocol: 'Modbus TCP', unit: 'Nm³/min', value: 4.6, lo: 0, hi: 6.5, jitter: 0.15 }),
	sensor({ id: 's20', tag: 'PUNCH.SPV', name: 'Turret punch spindle vibration', layer: 'floor', zone: 'panel1', protocol: 'OPC UA', unit: 'mm/s', value: 2.1, lo: 0, hi: 4.5, jitter: 0.12 }),
	sensor({ id: 's21', tag: 'FIN.TON', name: 'Fin-press tonnage', layer: 'floor', zone: 'coil', protocol: 'Modbus TCP', unit: 't', value: 42.5, lo: 30, hi: 55, jitter: 0.8 }),
	sensor({ id: 's22', tag: 'PH.MAIN.KW', name: 'Main incomer demand', layer: 'floor', zone: 'utility', protocol: 'Modbus TCP', unit: 'kW', value: 214, lo: 0, hi: 400, jitter: 6 })
];

export const TESTS: TestRecord[] = [
	{ id: 'T-26-7712', kind: 'coil_leak', ref: 'KT-S1-COIL-26-5153', wo: 'WO-2612-052', at: now - 0.6 * H, operator: 'Sample test technician', result: 'pass', readings: { pressure_bar: 31.6, hold_min: 10, bubbles: 0 } },
	{ id: 'T-26-7711', kind: 'coil_leak', ref: 'KT-S1-COIL-26-5152', wo: 'WO-2612-052', at: now - 1.4 * H, operator: 'Sample test technician', result: 'fail', readings: { pressure_bar: 31.9, hold_min: 10, bubbles: 3 }, note: 'Pinhole at return bend R-14 — sent back to brazing.' },
	{ id: 'T-26-7709', kind: 'fan_amca', ref: 'KT-S1-JM-26-0886', wo: 'WO-2612-055', at: now - 2.2 * H, operator: 'Sample fan engineer', result: 'pass', readings: { airflow_m3h: 41200, static_pa: 612, efficiency_pct: 79.6, rpm: 1450, spl_dba: 84.1 } },
	{ id: 'T-26-7705', kind: 'ccu_run', ref: 'KT-S1-CCU-26-1217', wo: 'WO-2612-047', at: now - 3.1 * H, operator: 'Sample cooling lead', result: 'pass', readings: { capacity_kw: 121.4, sat_c: 18.1, rh_pct: 47, sh_k: 6.2, eer: 3.42 } },
	{ id: 'T-26-7704', kind: 'ccu_run', ref: 'KT-S1-CCU-26-1218', wo: 'WO-2612-047', at: now - 0.3 * H, operator: 'Sample cooling lead', result: 'running', readings: { capacity_kw: 0, sat_c: 18.2, rh_pct: 48, sh_k: 6.1, eer: 0 } },
	{ id: 'T-26-7698', kind: 'casing_leak', ref: 'KT-S1-EQM-26-0326', wo: 'WO-2612-053', at: now - 20 * H, operator: 'Sample AHU lead', result: 'pass', readings: { class: 'L1', leak_ls_m2: 0.13, test_pa: -400, deflection: 'D1' } },
	{ id: 'T-26-7690', kind: 'fan_amca', ref: 'KT-S1-JT-26-2249', wo: 'WO-2612-049', at: now - 26 * H, operator: 'Sample fan engineer', result: 'pass', readings: { airflow_m3h: 9800, static_pa: 0, efficiency_pct: 71.2, rpm: 2900, spl_dba: 78.3 } },
	{ id: 'T-26-7684', kind: 'coil_leak', ref: 'KT-S1-COIL-26-5146', wo: 'WO-2612-052', at: now - 30 * H, operator: 'Sample test technician', result: 'pass', readings: { pressure_bar: 31.4, hold_min: 10, bubbles: 0 } },
	{ id: 'T-26-7679', kind: 'ccu_run', ref: 'KT-S1-CCU-26-1214', wo: 'WO-2612-047', at: now - 34 * H, operator: 'Sample cooling lead', result: 'fail', readings: { capacity_kw: 109.8, sat_c: 19.4, rh_pct: 52, sh_k: 11.8, eer: 3.01 }, note: 'High superheat — EEV driver re-flashed, retest scheduled.' }
];

/** A week of earlier end-of-line results so first-pass yield reflects a realistic run rate. */
const HISTORY_KINDS: { kind: TestKind; wo: string; prefix: string; start: number; op: string }[] = [
	{ kind: 'coil_leak', wo: 'WO-2612-052', prefix: 'KT-S1-COIL-26', start: 5120, op: 'Sample test technician' },
	{ kind: 'fan_amca', wo: 'WO-2612-049', prefix: 'KT-S1-JT-26', start: 2210, op: 'Sample fan engineer' },
	{ kind: 'ccu_run', wo: 'WO-2612-047', prefix: 'KT-S1-CCU-26', start: 1203, op: 'Sample cooling lead' },
	{ kind: 'fan_amca', wo: 'WO-2612-055', prefix: 'KT-S1-JM-26', start: 880, op: 'Sample fan engineer' }
];
const READINGS: Record<TestKind, (i: number) => Record<string, number | string>> = {
	coil_leak: (i) => ({ pressure_bar: +(31.2 + (i % 5) * 0.12).toFixed(2), hold_min: 10, bubbles: 0 }),
	fan_amca: (i) => ({ airflow_m3h: 9600 + (i % 7) * 40, static_pa: 0, efficiency_pct: +(70.8 + (i % 4) * 0.3).toFixed(1), rpm: 2900, spl_dba: +(77.9 + (i % 3) * 0.3).toFixed(1) }),
	ccu_run: (i) => ({ capacity_kw: +(119.8 + (i % 5) * 0.4).toFixed(1), sat_c: 18.1, rh_pct: 47, sh_k: +(5.8 + (i % 4) * 0.2).toFixed(1), eer: +(3.36 + (i % 3) * 0.03).toFixed(2) }),
	casing_leak: () => ({ class: 'L1', leak_ls_m2: 0.14, test_pa: -400, deflection: 'D1' })
};
const HISTORY: TestRecord[] = Array.from({ length: 40 }, (_, i) => {
	const h = HISTORY_KINDS[i % HISTORY_KINDS.length];
	const fail = i === 13 || i === 31;
	const r = READINGS[h.kind](i);
	if (fail && h.kind === 'coil_leak') r.bubbles = 1;
	if (fail && h.kind === 'ccu_run') r.sh_k = 10.4;
	return {
		id: `T-26-${String(7600 + i).padStart(4, '0')}`,
		kind: h.kind,
		ref: `${h.prefix}-${String(h.start + Math.floor(i / HISTORY_KINDS.length)).padStart(4, '0')}`,
		wo: h.wo,
		at: now - (36 + i * 3.4) * H,
		operator: h.op,
		result: fail && (h.kind === 'coil_leak' || h.kind === 'ccu_run') ? 'fail' : 'pass',
		readings: r
	};
});
TESTS.push(...HISTORY);

export const CONCERNS: Concern[] = [
	{ id: 'C-INT-01', board: 'internal', title: 'Hairpin bender E-214 mandrel faults recurring', source: 'Coil Mfg Cell', owner: 'Sample coil engineer', opened: now - 5 * D, status: 'root_cause', rank: 1 },
	{ id: 'C-INT-02', board: 'internal', title: 'Panel foam voids on 50 mm double-skin panels', source: 'Panel Cell 3', owner: 'Sample fabrication lead', opened: now - 9 * D, status: 'containment', rank: 2 },
	{ id: 'C-INT-03', board: 'internal', title: 'Fin-foil scrap above 2.1% target', source: 'Coil Mfg Cell', owner: 'Sample coil engineer', opened: now - 12 * D, status: 'root_cause', rank: 3 },
	{ id: 'C-INT-04', board: 'internal', title: 'Kanban misses on M8 rivet nuts', source: 'Stores', owner: 'Sample stores lead', opened: now - 3 * D, status: 'open', rank: 4 },
	{ id: 'C-INT-05', board: 'internal', title: 'Press-brake tool change > 25 min', source: 'Panel Cell 2', owner: 'Sample fabrication lead', opened: now - 15 * D, status: 'containment', rank: 5 },
	{ id: 'C-CUS-01', board: 'customer', title: 'Navi Mumbai DC: superheat drift on 2 units', source: 'Customer witness test', owner: 'Sample cooling lead', opened: now - 2 * D, status: 'root_cause', rank: 1 },
	{ id: 'C-CUS-02', board: 'customer', title: 'Sample Pharma A: door gasket fit on hygienic section', source: 'Site snag list', owner: 'Sample AHU lead', opened: now - 7 * D, status: 'containment', rank: 2 },
	{ id: 'C-CUS-03', board: 'customer', title: 'Sample Pharma B: nameplate data mismatch', source: 'Site QA', owner: 'Sample AHU lead', opened: now - 18 * D, status: 'closed', rank: 3 },
	{ id: 'C-CUS-04', board: 'customer', title: 'Metro depot: fan vibration spec confirmation', source: 'Consultant query', owner: 'Sample fabrication lead', opened: now - 4 * D, status: 'open', rank: 4 },
	{ id: 'C-CUS-05', board: 'customer', title: 'Hospital: BACnet object list request', source: 'BMS integrator', owner: 'Sample cooling lead', opened: now - 1 * D, status: 'open', rank: 5 }
];

export const TICKETS: Ticket[] = [
	{ id: 'MT-1182', machine: 'm-hairpin', kind: 'breakdown', title: 'E-214 mandrel lubrication fault', opened: now - 1.2 * H, status: 'in_progress', assignee: 'Sample maintenance lead', downtimeMin: 72 },
	{ id: 'MT-1180', machine: 'm-pb2', kind: 'improvement', title: 'SMED: quick-change tooling trial', opened: now - 26 * H, status: 'open', assignee: 'Sample fabrication lead', downtimeMin: 0 },
	{ id: 'MT-1177', machine: 'm-fanrig', kind: 'calibration', title: 'Nozzle ΔP transducer calibration due', opened: now - 50 * H, status: 'open', assignee: 'Sample fan engineer', downtimeMin: 0 },
	{ id: 'MT-1171', machine: 'm-comp', kind: 'preventive', title: '2,000 h service — oil & separator', opened: now - 4 * D, status: 'done', assignee: 'Sample maintenance lead', downtimeMin: 95 },
	{ id: 'MT-1168', machine: 'm-amada', kind: 'preventive', title: 'Turret index & tool-station lubrication', opened: now - 6 * D, status: 'done', assignee: 'Sample maintenance lead', downtimeMin: 60 }
];

export const MATERIALS: Material[] = [
	{ id: 'mt1', sku: 'GI-0.8-1250', name: 'GI sheet 0.8 mm × 1250', category: 'sheet', uom: 'kg', qty: 18400, reorder: 12000, max: 32000, location: 'Stores · E1a2', supplier: 'Steel mill A', leadDays: 10, unitCost: 82, ef: 2.6 },
	{ id: 'mt2', sku: 'PPGI-1.2-1250', name: 'PPGI sheet 1.2 mm RAL 9002', category: 'sheet', uom: 'kg', qty: 7600, reorder: 9000, max: 24000, location: 'Stores · E1a3', supplier: 'Steel mill B', leadDays: 14, unitCost: 96, ef: 2.8 },
	{ id: 'mt3', sku: 'SS304-1.0', name: 'SS304 sheet 1.0 mm (hygienic)', category: 'sheet', uom: 'kg', qty: 3100, reorder: 2500, max: 8000, location: 'Stores · E1a4', supplier: 'Stainless service centre', leadDays: 18, unitCost: 265, ef: 6.2 },
	{ id: 'mt4', sku: 'AL-FIN-0.11-HYD', name: 'Aluminium fin foil 0.11 mm hydrophilic', category: 'coil', uom: 'kg', qty: 2380, reorder: 3000, max: 9000, location: 'RM Store · M-02', supplier: 'Foil roller', leadDays: 21, unitCost: 340, ef: 16.5 },
	{ id: 'mt5', sku: 'CU-TUBE-3/8-IG', name: 'Copper tube 3/8" inner-grooved', category: 'tube', uom: 'kg', qty: 4120, reorder: 2800, max: 8000, location: 'RM Store · M-04', supplier: 'Copper tube mill', leadDays: 15, unitCost: 910, ef: 4.1 },
	{ id: 'mt6', sku: 'EC-PLUG-500', name: 'EC plug fan 500 mm', category: 'fan', uom: 'pcs', qty: 46, reorder: 30, max: 120, location: 'Stores · E1a7', supplier: 'EC fan OEM', leadDays: 35, unitCost: 118000, ef: 210 },
	{ id: 'mt7', sku: 'EC-PLUG-355', name: 'EC plug fan 355 mm', category: 'fan', uom: 'pcs', qty: 22, reorder: 28, max: 90, location: 'Stores · E1a7', supplier: 'EC fan OEM', leadDays: 35, unitCost: 74000, ef: 160 },
	{ id: 'mt8', sku: 'MW-50-64', name: 'Mineral wool 50 mm · 64 kg/m³', category: 'insulation', uom: 'm²', qty: 1650, reorder: 1200, max: 4000, location: 'Fiber & Laminate Rm', supplier: 'Insulation maker', leadDays: 9, unitCost: 410, ef: 4.2 },
	{ id: 'mt9', sku: 'PU-CHEM-A/B', name: 'PU foam system A+B', category: 'insulation', uom: 'kg', qty: 880, reorder: 900, max: 3000, location: 'Fiber & Laminate Rm', supplier: 'Chemicals supplier', leadDays: 12, unitCost: 245, ef: 4.5 },
	{ id: 'mt10', sku: 'GSK-EPDM-20', name: 'EPDM door gasket 20 mm', category: 'consumable', uom: 'm', qty: 3400, reorder: 2000, max: 8000, location: 'RM Store · M-07', supplier: 'Gasket maker', leadDays: 7, unitCost: 62, ef: 3.1 },
	{ id: 'mt11', sku: 'RIV-M8', name: 'M8 rivet nuts', category: 'consumable', uom: 'pcs', qty: 1800, reorder: 5000, max: 20000, location: 'Stores · E1b1', supplier: 'Fastener distributor', leadDays: 4, unitCost: 4.2, ef: 0.02 },
	{ id: 'mt12', sku: 'BRZ-AG15', name: 'Brazing rod 15% Ag', category: 'consumable', uom: 'kg', qty: 38, reorder: 25, max: 80, location: 'RM Store · M-09', supplier: 'Brazing alloys', leadDays: 10, unitCost: 21500, ef: 9 },
	{ id: 'mt13', sku: 'FLT-F7-BAG', name: 'F7 bag filter 592×592', category: 'filter', uom: 'pcs', qty: 210, reorder: 150, max: 500, location: 'Stores · E1b4', supplier: 'Filter maker', leadDays: 8, unitCost: 2900, ef: 6 },
	{ id: 'mt14', sku: 'SAMPLE-CCU-CTRL', name: 'Sample controller + 4.3" HMI', category: 'electrical', uom: 'pcs', qty: 31, reorder: 20, max: 60, location: 'Stores · E1b6', supplier: `${DEMO_OEM.name} sample controls`, leadDays: 42, unitCost: 46000, ef: 38 },
	{ id: 'mt15', sku: 'SAMPLE-AHU-CTRL', name: 'sample AHU DDC kit', category: 'electrical', uom: 'pcs', qty: 9, reorder: 8, max: 30, location: 'Stores · E1b6', supplier: `${DEMO_OEM.name} sample controls`, leadDays: 42, unitCost: 88000, ef: 52 }
];

export const INCIDENTS: Incident[] = [
	{ id: 'EHS-0418', kind: 'near_miss', zone: 'ahu3', title: 'Load swung near walkway during crane lift', at: now - 5 * H, reporter: 'Sample EHS officer', status: 'action', action: 'Tag-line use re-briefed; walkway barrier added during lifts.' },
	{ id: 'EHS-0417', kind: 'unsafe_condition', zone: 'panel2', title: 'Oil film on floor at press brake PB2', at: now - 28 * H, reporter: 'Sample fabrication lead', status: 'closed', action: 'Drip tray fitted, floor cleaned.' },
	{ id: 'EHS-0415', kind: 'first_aid', zone: 'coil', title: 'Minor fin-edge cut on left hand', at: now - 3 * D, reporter: 'Sample test technician', status: 'closed', action: 'Cut-resistant gloves level D mandated at fin press.' },
	{ id: 'EHS-0414', kind: 'unsafe_act', zone: 'fab', title: 'Grinding without face shield', at: now - 5 * D, reporter: 'Safety steward', status: 'closed', action: 'Toolbox talk delivered to shift B.' },
	{ id: 'EHS-0410', kind: 'near_miss', zone: 'dock', title: 'Reversing truck without banksman', at: now - 9 * D, reporter: 'Security', status: 'closed', action: 'Banksman roster at dock.' }
];

export const PERMITS: Permit[] = [
	{ id: 'PTW-2291', kind: 'hot_work', zone: 'coil', title: 'Brazing — return bend rework', from: now - 2 * H, to: now + 4 * H, holder: 'Sample test technician', status: 'active' },
	{ id: 'PTW-2290', kind: 'height', zone: 'ahu5', title: 'Crane rail inspection from MEWP', from: now - 1 * H, to: now + 2 * H, holder: 'Sample maintenance lead', status: 'active' },
	{ id: 'PTW-2289', kind: 'electrical', zone: 'utility', title: 'LT panel thermography', from: now + 20 * H, to: now + 23 * H, holder: 'Sample maintenance lead', status: 'requested' }
];

export const PPE = [
	{ zone: 'coil', label: 'Coil Mfg Cell', compliance: 0.97, items: 'Cut gloves · goggles · shoes' },
	{ zone: 'panel1', label: 'Panel Cell 1', compliance: 0.99, items: 'Ear defenders · shoes · gloves' },
	{ zone: 'panel2', label: 'Panel Cell 2', compliance: 0.95, items: 'Shoes · gloves' },
	{ zone: 'fab', label: 'Fabrication bay', compliance: 0.93, items: 'Face shield · gloves · ear defenders' },
	{ zone: 'ahu3', label: 'AHU cells', compliance: 0.98, items: 'Hard hat under crane · shoes' },
	{ zone: 'ccu', label: 'CCU Cell', compliance: 0.99, items: 'Shoes · gloves · refrigerant goggles' }
];

export const FIVE_S = [
	{ zone: 'ahu1', score: 86 },
	{ zone: 'ahu2', score: 88 },
	{ zone: 'ahu3', score: 84 },
	{ zone: 'ahu4', score: 91 },
	{ zone: 'ahu5', score: 82 },
	{ zone: 'ahu6', score: 79 },
	{ zone: 'panel1', score: 90 },
	{ zone: 'panel2', score: 77 },
	{ zone: 'panel3', score: 81 },
	{ zone: 'coil', score: 92 },
	{ zone: 'ccu', score: 94 },
	{ zone: 'fab', score: 74 }
];

export const SHIPMENTS: Shipment[] = [
	{ id: 'SH-26-3301', wo: 'WO-2612-049', to: 'Sample parking complex', city: 'Noida', km: 28, vehicle: 'UP16 · 32 ft MXL', transporter: 'NCR Logistics', status: 'loading', departs: now + 3 * H, eta: now + 6 * H, units: 40, kgCo2e: 52 },
	{ id: 'SH-26-3298', wo: 'WO-2612-047', to: 'Sample data centre campus', city: 'Navi Mumbai', km: 1420, vehicle: 'HR55 · 40 ft trailer', transporter: 'Western Express', status: 'planned', departs: now + 3.5 * D, eta: now + 6 * D, units: 12, kgCo2e: 1640, backhaul: { from: 'South Campus → Sample City', load: 'Returnable coil stillages + FWU sub-assemblies', savingInr: 46000, kmSaved: 1420 } },
	{ id: 'SH-26-3290', wo: 'WO-2611-038', to: 'Sample Pharma B', city: 'Aurangabad', km: 1250, vehicle: 'MH20 · 32 ft MXL', transporter: 'Western Express', status: 'installing', departs: now - 6 * D, eta: now - 3 * D, units: 3, kgCo2e: 1210 },
	{ id: 'SH-26-3284', wo: 'WO-2611-036', to: 'Sample Pharma A', city: 'Delhi', km: 46, vehicle: 'DL1L · 20 ft', transporter: 'NCR Logistics', status: 'delivered', departs: now - 10 * D, eta: now - 10 * D + 4 * H, units: 8, kgCo2e: 41 },
	{ id: 'SH-26-3302', wo: 'WO-2612-052', to: 'South Campus', city: 'Pune', km: 1450, vehicle: 'HR38 · 32 ft MXL', transporter: 'Western Express', status: 'planned', departs: now + 7 * D, eta: now + 10 * D, units: 34, kgCo2e: 1320, backhaul: { from: 'Pune → NCR', load: 'Empty — FreightLink match pending', savingInr: 0, kmSaved: 0 } }
];

export const TEAM: Person[] = [
	{ id: 'p0', name: 'Sample plant director', role: 'Director Operation India Factory', area: 'Plant', shift: 'G', access: 'admin', initials: 'PD' },
	{ id: 'p1', name: 'Sample AHU lead', role: 'AHU production manager', area: 'AHU cells 1–6', shift: 'G', access: 'supervisor', initials: 'AL' },
	{ id: 'p2', name: 'Sample cooling lead', role: 'CCU & lab lead', area: 'CCU Cell · Lab for CCU', shift: 'A', access: 'supervisor', initials: 'CL' },
	{ id: 'p3', name: 'Sample coil engineer', role: 'Coil cell engineer', area: 'Coil Mfg Cell', shift: 'A', access: 'supervisor', initials: 'CE' },
	{ id: 'p4', name: 'Sample fabrication lead', role: 'Sheet-metal & fans supervisor', area: 'Panel cells · Fab bay', shift: 'B', access: 'supervisor', initials: 'FL' },
	{ id: 'p5', name: 'Sample maintenance lead', role: 'Maintenance lead', area: 'All machines', shift: 'A', access: 'operator', initials: 'ML' },
	{ id: 'p6', name: 'Sample test technician', role: 'Brazing & leak-test technician', area: 'Coil Mfg Cell', shift: 'A', access: 'operator', initials: 'TT' },
	{ id: 'p7', name: 'Sample fan engineer', role: 'Fan test engineer', area: 'Fan test rig', shift: 'A', access: 'operator', initials: 'FE' },
	{ id: 'p8', name: 'Sample stores lead', role: 'Stores in-charge', area: 'Stores · RM Store', shift: 'G', access: 'operator', initials: 'SL' },
	{ id: 'p9', name: 'Sample EHS officer', role: 'EHS officer', area: 'Safety Corner', shift: 'G', access: 'supervisor', initials: 'EO' }
];

/** Staffing on the current shift per zone: [present, planned]. */
export const STAFFING: Record<string, [number, number]> = {
	ahu1: [6, 6], ahu2: [5, 6], ahu3: [7, 7], ahu4: [6, 6], ahu5: [4, 6], ahu6: [5, 6],
	panel1: [3, 3], panel2: [4, 5], panel3: [6, 6], fiber: [3, 3], stores: [5, 5],
	ccu: [9, 10], cculab: [3, 3], fab: [8, 9], coil: [11, 12], fantest: [2, 2],
	office: [62, 70], upper: [14, 16], rmstore: [3, 3], safety: [1, 1], dock: [4, 4], gate: [2, 2], utility: [1, 1]
};

export const NOTES: Note[] = [
	{ id: 'n1', at: now - 1.2 * H, tone: 'alert', title: 'Hairpin bender P-M/19 down', body: 'E-214 mandrel lubrication fault. Coil WO-2612-052 at risk for Pune dispatch.', href: '/machines?m=m-hairpin', read: false },
	{ id: 'n2', at: now - 1.4 * H, tone: 'warn', title: 'Coil leak test failed', body: 'KT-S1-COIL-26-5152 — pinhole at return bend R-14, back to brazing.', href: '/quality', read: false },
	{ id: 'n3', at: now - 3 * H, tone: 'info', title: 'Customer witness test booked', body: 'Navi Mumbai DC — close-control unit F 120 A in Lab for CCU, Thursday 10:00.', href: '/production/WO-2612-047', read: false },
	{ id: 'n4', at: now - 5 * H, tone: 'warn', title: 'Near miss reported', body: 'Load swing near walkway in AHU Cell 3 — action assigned.', href: '/ehs', read: true },
	{ id: 'n5', at: now - 8 * H, tone: 'ok', title: 'FreightLink backhaul matched', body: 'South Campus → Sample City return load found for SH-26-3298. Saves ₹46,000.', href: '/dispatch', read: true }
];

export const EVENTS: EventLog[] = [
	{ id: 'e1', at: now - 0.3 * H, kind: 'quality', text: 'CCU run-test started on KT-S1-CCU-26-1218 (35 °C / 40 %RH)' },
	{ id: 'e2', at: now - 0.6 * H, kind: 'quality', text: 'Coil KT-S1-COIL-26-5153 passed immersion leak test at 31.6 bar' },
	{ id: 'e3', at: now - 1.2 * H, kind: 'machine', text: 'Hairpin bender P-M/19 stopped — E-214 mandrel lubrication' },
	{ id: 'e4', at: now - 1.8 * H, kind: 'production', text: 'AHU Cell 2 completed hygienic air handling unit section 4/6 for Sample Pharma A' },
	{ id: 'e5', at: now - 2.2 * H, kind: 'quality', text: 'axial fan unit KT-S1-JM-26-0886 passed an example AMCA 210 method · η 79.6 %' },
	{ id: 'e6', at: now - 2.9 * H, kind: 'stores', text: 'M8 rivet nuts below reorder point — PR raised automatically' },
	{ id: 'e7', at: now - 4 * H, kind: 'energy', text: 'Compressed-air leak survey: 2 leaks tagged in Panel Cell 3' }
];

/** 30-day daily history for charts (kWh, units out, FPY). */
export const DAILY = Array.from({ length: 30 }, (_, i) => {
	const d = new Date(now - (29 - i) * D);
	const sunday = d.getDay() === 0;
	const wave = Math.sin(i / 3.2);
	return {
		date: d.toISOString().slice(0, 10),
		kwh: sunday ? 820 : Math.round(3900 + wave * 260 + ((i * 37) % 11) * 22),
		solarKwh: 0,
		units: sunday ? 0 : Math.round(34 + wave * 6 + ((i * 13) % 7)),
		fpy: sunday ? null : +(95.2 + Math.cos(i / 2.7) * 1.6 + ((i * 7) % 5) * 0.12).toFixed(1),
		dieselL: sunday ? 0 : Math.round(38 + ((i * 17) % 9) * 6),
		lpgKg: sunday ? 0 : Math.round(11 + ((i * 5) % 6))
	};
});
