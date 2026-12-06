/**
 * FläktGroup India — Unit 1, Plot 87, Ecotech-1 Ext-1, Greater Noida.
 *
 * Site geometry in metres. x runs left→right and z runs top→bottom exactly as the mounted
 * PLANT LAYOUT plaque is drawn (the plaque has no north arrow, so neither does the twin).
 *
 * Verified plaque metrics: plot 10,000 m² · shop floor 4,847 m² · office 750 m².
 * Compression-blurred on the plaque: built-up ~5,1xx m² · mezzanine ~8xx m².
 *
 * Every zone carries a `source` so the app can be honest about what it knows:
 *  - verbatim  label read directly off the plaque
 *  - video     placed by correlating the 2022 factory-tour video with the plaque
 *  - inferred  needed to run a plant (utilities, dock) but not on any public drawing
 */

export type Rect = [x0: number, z0: number, x1: number, z1: number];
export type ZoneSource = 'verbatim' | 'video' | 'inferred';
export type ZoneKind =
	| 'yard'
	| 'gate'
	| 'parking'
	| 'lawn'
	| 'office'
	| 'safety'
	| 'stores'
	| 'ahu'
	| 'aisle'
	| 'fiber'
	| 'panel'
	| 'ccu'
	| 'lab'
	| 'fab'
	| 'coil'
	| 'mezz'
	| 'fantest'
	| 'dock'
	| 'utility';

export interface ZoneDef {
	id: string;
	code: string;
	name: string;
	kind: ZoneKind;
	rect: Rect;
	/** floor level in metres (mezzanine deck = 5.5) */
	level?: number;
	source: ZoneSource;
	/** one-line description of what happens here */
	blurb: string;
	/** tour-video timestamp that shows this zone */
	video?: string;
}

export const PLOT: Rect = [-70, -35.25, 72, 35.25]; // 142 × 70.5 = 10,011 m²
export const HALL: Rect = [-38, -24, 63, 24]; // 101 × 48 = 4,848 m²
export const OFFICE: Rect = [-57, -25, -42, 25]; // 15 × 50 = 750 m² footprint
export const MEZZ: Rect = [-38, -24, -20, 24]; // 18 × 48 = 864 m² steel deck
export const HALL_EAVE = 10.5;
export const HALL_RIDGE = 12.6;
export const MEZZ_LEVEL = 5.5;
export const OFFICE_FLOORS = 3;
export const OFFICE_FLOOR_H = 4;

export const area = (r: Rect) => Math.round((r[2] - r[0]) * (r[3] - r[1]));
export const centre = (r: Rect): [number, number] => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
export const size = (r: Rect): [number, number] => [r[2] - r[0], r[3] - r[1]];

const AHU_X0 = -19;
const AHU_W = 13.5;
const ahu = (i: number): ZoneDef => ({
	id: `ahu${i}`,
	code: `AHU-C${i}`,
	name: `AHU Assembly Cell ${i}`,
	kind: 'ahu',
	rect: [AHU_X0 + (i - 1) * AHU_W + 0.4, -22.5, AHU_X0 + i * AHU_W - 0.4, -10.5],
	source: 'verbatim',
	blurb: 'Double-skin modular AHU sections assembled on steel skids under the bridge crane.',
	video: '03:50'
});

export const ZONES: ZoneDef[] = [
	{ id: 'gate', code: 'GATE', name: 'Gate & security cabin', kind: 'gate', rect: [-70, -34.5, -63, -23], source: 'verbatim', blurb: 'Main gate, CCTV and visitor register. Wayfinding to Reception, Works, Utility, Store and Loading Gate.', video: '00:00' },
	{ id: 'parking', code: 'PARK', name: 'Covered car bays', kind: 'parking', rect: [-69, -22, -58, -3], source: 'verbatim', blurb: 'Three angled covered car bays beside the brick-paved entry drive.', video: '00:05' },
	{ id: 'lawn', code: 'LAWN', name: 'Garden & lawn', kind: 'lawn', rect: [-69, 1, -58, 27], source: 'verbatim', blurb: 'Hatched landscaped green belt facing the office façade.' },
	{ id: 'office', code: 'OFF', name: 'Office block', kind: 'office', rect: OFFICE, source: 'verbatim', blurb: '750 m² glazed three-storey block — reception, EXPO Center, admin and operations.', video: '00:23' },
	{ id: 'expo', code: 'EXPO', name: 'EXPO Center', kind: 'office', rect: [-56, -9, -43, 9], source: 'verbatim', blurb: 'Customer showroom: full-height DENCO unit, cutaway AHU, JM/JMC axial and JT jet fans.', video: '00:39' },
	{ id: 'safety', code: 'EHS', name: 'Concern room · EHS · Safety corner', kind: 'safety', rect: [-42, -13, -38, 11], source: 'verbatim', blurb: 'Customer Concern Room (Internal & Customer Top-5), EHS compliance board and Safety Corner PPE room.', video: '01:24' },
	{ id: 'mezz', code: 'MEZZ', name: 'Mezzanine (steel extension)', kind: 'mezz', rect: MEZZ, level: MEZZ_LEVEL, source: 'verbatim', blurb: '~8xx m² steel-structure mezzanine holding the RM Store and upper enclosures overlooking the floor.', video: '01:14' },
	{ id: 'rmstore', code: 'RM-ST', name: 'RM Store (mezzanine)', kind: 'stores', rect: [-37.5, -23.5, -20.5, -1], level: MEZZ_LEVEL, source: 'verbatim', blurb: 'Raw material store — fin foil, copper tube, gaskets, fasteners, filters.' },
	{ id: 'upper', code: 'UPR', name: 'Upper mezzanine enclosures', kind: 'office', rect: [-37.5, 1, -20.5, 23.5], level: MEZZ_LEVEL, source: 'verbatim', blurb: 'Planning, QA engineering and drawing office overlooking the shop floor.' },
	{ id: 'stores', code: 'STR', name: 'Stores & kanban racking', kind: 'stores', rect: [-37, -22.5, -21, -10.5], source: 'video', blurb: 'Multi-tier racking with labelled aisles (E1a7…) and blue kanban bins with traveller tags.', video: '03:50' },
	...[1, 2, 3, 4, 5, 6].map(ahu),
	{ id: 'aisle', code: 'AISLE', name: 'Blue-epoxy main aisle', kind: 'aisle', rect: [-37, -10, 62, -5], source: 'verbatim', blurb: 'Main material-flow spine with safety borders and directional flow arrows.', video: '01:14' },
	{ id: 'fiber', code: 'FLR', name: 'Fiber & Laminate Room', kind: 'fiber', rect: [-37, -4.5, -21, 6.5], source: 'verbatim', blurb: 'Enclosed room for insulation fibre, laminates and panel infill prep.' },
	{ id: 'panel1', code: 'PNL-1', name: 'Panel Cell 1 · Punching', kind: 'panel', rect: [-19, -4.5, 8, 6.5], source: 'video', blurb: 'Amada AE 2510 NT servo-electric turret punch with sheet load table.', video: '02:28' },
	{ id: 'panel2', code: 'PNL-2', name: 'Panel Cell 2 · Bending', kind: 'panel', rect: [9.5, -4.5, 36, 6.5], source: 'video', blurb: 'EHP 110 and companion CNC press brakes forming panel skins and frames.', video: '02:40' },
	{ id: 'panel3', code: 'PNL-3', name: 'Panel Cell 3 · Panel assembly', kind: 'panel', rect: [37.5, -4.5, 62, 6.5], source: 'verbatim', blurb: 'Double-skin insulated panel assembly and curing stations.' },
	{ id: 'ccu', code: 'CCU', name: 'CCU Cell · Multi-DENCO', kind: 'ccu', rect: [-37, 10, -12, 22.5], source: 'verbatim', blurb: 'Parallel assembly islands for close-control units: frames, EC plug fans, heat exchangers, panels.', video: '01:40' },
	{ id: 'cculab', code: 'CCU-LAB', name: 'Lab for CCU', kind: 'lab', rect: [-10, 10, 2, 22.5], source: 'verbatim', blurb: 'Functional T/RH, airflow, electrical-load and BMS-telemetry validation of every CCU.' },
	{ id: 'fab', code: 'FAB', name: 'Production / fabrication bay', kind: 'fab', rect: [4, 10, 40, 22.5], source: 'video', blurb: 'Frame assembly, BAV three-roll fan-casing rolling and fan section build.', video: '02:03' },
	{ id: 'coil', code: 'COIL', name: 'Coil Mfg Cell (AHRI)', kind: 'coil', rect: [42, 10, 62, 22.5], source: 'verbatim', blurb: 'Glass-partitioned AHRI-certified coil line: decoiler, fin press, hairpin bender, brazing, immersion leak test.', video: '02:59' },
	{ id: 'fantest', code: 'FAN-T', name: 'Fan test rig (AMCA 210)', kind: 'fantest', rect: [64.5, 11, 71, 23], source: 'video', blurb: 'Outdoor ducted rig for fan air-performance and sound tests to AMCA 210 / 300.', video: '02:20' },
	{ id: 'dock', code: 'DOCK', name: 'Loading & dispatch', kind: 'dock', rect: [26, 25.5, 62, 34.5], source: 'inferred', blurb: 'Bottom driveway yard where finished AHUs and CCUs are loaded for site.' },
	{ id: 'utility', code: 'UTIL', name: 'Utility yard', kind: 'utility', rect: [34, -34.5, 62, -30.5], source: 'inferred', blurb: 'HT substation, DG set and compressed-air plant. Not on any public drawing — placement is illustrative.' }
];

export const zoneById = (id: string) => ZONES.find((z) => z.id === id);

/**
 * Resolve a `?zone=` value to a zone id. Accepts the internal id or the displayed code in any case,
 * with or without punctuation — `upper`, `UPR`, `upr`, `COIL`, `rm-st`, `RMST`, `ahu-c3`.
 */
export function resolveZone(q: string | null | undefined): string | null {
	if (!q) return null;
	const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
	const n = norm(q);
	if (!n) return null;
	return ZONES.find((z) => norm(z.id) === n || norm(z.code) === n)?.id ?? null;
}

/** True when a ground-floor zone sits (at least partly) under the mezzanine deck. */
export const underMezz = (z: ZoneDef) => !z.level && z.rect[0] < MEZZ[2] && z.rect[2] > MEZZ[0] && z.rect[1] < MEZZ[3] && z.rect[3] > MEZZ[1] && z.id !== 'mezz';

/** Overhead bridge crane runway (over the AHU bay). */
export const CRANE = { x0: AHU_X0, x1: 62, z0: -22.8, z1: -10.2, height: 8.6 };

/** Gates in the perimeter wall (3.5 m top driveway gate, 2.5 m bottom gate, main gate). */
export const GATES = [
	{ id: 'main', x: -70, z: -31, w: 7, axis: 'z' as const },
	{ id: 'top', x: 64, z: -35.25, w: 3.5, axis: 'x' as const },
	{ id: 'bottom', x: 66, z: 35.25, w: 2.5, axis: 'x' as const }
];

/** Camera presets for the twin (position, target). */
export const VIEWS: Record<string, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
	site: { label: 'Whole site', pos: [98, 88, 118], target: [4, 0, 6] },
	entry: { label: 'Gate & office', pos: [-126, 32, 10], target: [-52, 5, -2] },
	ahu: { label: 'AHU line', pos: [20, 42, 16], target: [20, 0, -16] },
	panel: { label: 'Panel cells', pos: [22, 34, 30], target: [14, 0, 0] },
	coil: { label: 'Coil cell', pos: [70, 24, 38], target: [52, 1, 16] },
	ccu: { label: 'CCU & lab', pos: [-10, 20, 44], target: [-20, 1, 16] },
	mezz: { label: 'Mezzanine', pos: [-14, 32, 42], target: [-29, 5.5, 1] },
	plan: { label: 'Plan (plaque)', pos: [1, 205, 1.4], target: [1, 0, 0] }
};
