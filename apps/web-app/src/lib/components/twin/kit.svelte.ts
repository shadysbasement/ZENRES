import { BoxGeometry, CylinderGeometry, SphereGeometry, ConeGeometry, TorusGeometry, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial, DoubleSide, CircleGeometry, Shape, ShapeGeometry, CanvasTexture, SRGBColorSpace } from 'three';
import type { MachineState } from '$lib/demo/data';

/** Unit geometries shared by every mesh — meshes are sized with `scale`. */
export const GEO = {
	box: new BoxGeometry(1, 1, 1),
	cyl: new CylinderGeometry(0.5, 0.5, 1, 32),
	cyl12: new CylinderGeometry(0.5, 0.5, 1, 12),
	cyl6: new CylinderGeometry(0.5, 0.5, 1, 6),
	tube: new CylinderGeometry(0.5, 0.5, 1, 32, 1, true),
	sphere: new SphereGeometry(0.5, 20, 14),
	cone: new ConeGeometry(0.5, 1, 18),
	ring: new TorusGeometry(0.5, 0.06, 10, 48),
	plane: new PlaneGeometry(1, 1),
	disc: new CircleGeometry(0.5, 32),
	/** unit gable triangle in the XY plane: base -0.5..0.5 at y=0, apex (0,1) */
	gable: (() => {
		const sh = new Shape();
		sh.moveTo(-0.5, 0);
		sh.lineTo(0.5, 0);
		sh.lineTo(0, 1);
		sh.closePath();
		return new ShapeGeometry(sh);
	})()
};

const texCache = new Map<string, CanvasTexture>();
/**
 * Text rendered to a canvas texture — used for floor-painted zone names (in the sample plan),
 * façade signage and wall signs. Avoids loading a font over the network (CSP-safe).
 */
export function textTexture(text: string, o: { fg?: string; bg?: string; w?: number; h?: number; weight?: number; size?: number; align?: CanvasTextAlign } = {}): CanvasTexture {
	const key = JSON.stringify([text, o]);
	const hit = texCache.get(key);
	if (hit) return hit;
	const w = o.w ?? 512;
	const h = o.h ?? 128;
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	const g = c.getContext('2d')!;
	if (o.bg) {
		g.fillStyle = o.bg;
		g.fillRect(0, 0, w, h);
	}
	g.fillStyle = o.fg ?? '#ffffff';
	g.font = `${o.weight ?? 700} ${o.size ?? Math.round(h * 0.56)}px "Urbanist Variable", "Helvetica Neue", Arial, sans-serif`;
	g.textAlign = o.align ?? 'center';
	g.textBaseline = 'middle';
	const lines = text.split('\n');
	const lh = (o.size ?? h * 0.56) * 1.12;
	lines.forEach((ln, i) => g.fillText(ln, o.align === 'left' ? 16 : w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh, w - 24));
	const t = new CanvasTexture(c);
	t.colorSpace = SRGBColorSpace;
	t.anisotropy = 8;
	texCache.set(key, t);
	return t;
}

export type Look = 'day' | 'night';

export const STATE_COLOR: Record<MachineState, string> = {
	run: '#2fbf7f',
	idle: '#8b97a8',
	setup: '#8f74e0',
	down: '#ef4b5f',
	off: '#4a5466'
};

type O = Partial<{ r: number; m: number; e: string; ei: number; op: number; side: boolean; flat: boolean }>;
const std = (color: string, o: O = {}) =>
	new MeshStandardMaterial({
		color,
		roughness: o.r ?? 0.75,
		metalness: o.m ?? 0.05,
		emissive: o.e ?? '#000000',
		emissiveIntensity: o.ei ?? 1,
		transparent: o.op !== undefined,
		opacity: o.op ?? 1,
		depthWrite: o.op === undefined || o.op > 0.6,
		...(o.side ? { side: DoubleSide } : {}),
		...(o.flat ? { flatShading: true } : {})
	});

function build(look: Look) {
	const n = look === 'night';
	return {
		bg: n ? '#0f0e0d' : '#dcdbd8',
		fog: n ? '#0f0e0d' : '#dcdbd8',
		earth: std(n ? '#11100e' : '#d4d2cc', { r: 1 }),
		grass: std(n ? '#13261d' : '#9cc49a', { r: 1 }),
		hedge: std(n ? '#173a28' : '#6fa676', { r: 0.95 }),
		pave: std(n ? '#1c1b19' : '#e4e2de', { r: 0.95 }),
		brick: std(n ? '#2c2223' : '#c9a596', { r: 0.95 }),
		drive: std(n ? '#161513' : '#bebbb5', { r: 0.95 }),
		road: std(n ? '#0c0b0a' : '#5f5d59', { r: 0.95 }),
		roadLine: std(n ? '#6d7a8c' : '#f1f3f5', { r: 0.7, e: n ? '#2a3444' : '#000000' }),
		wall: std(n ? '#2a2825' : '#ecebe8', { r: 0.9 }),
		wallCap: std(n ? '#36342f' : '#d8d6d1', { r: 0.9 }),
		gateRed: std('#c7413a', { r: 0.5, m: 0.3 }),
		slab: std(n ? '#1f1e1b' : '#cfcdc8', { r: 0.6, m: 0.05, e: n ? '#0f0e0d' : '#000000' }),
		epoxy: std(n ? '#262421' : '#c9c7c2', { r: 0.35, m: 0.05, e: n ? '#121110' : '#000000' }),
		aisle: std(n ? '#1d4fa8' : '#2f6fd8', { r: 0.3, m: 0.05, e: n ? '#0d2a66' : '#000000', ei: 0.6 }),
		safety: std('#e2702c', { r: 0.5, e: n ? '#8a3610' : '#000000', ei: 0.6 }),
		paint: std(n ? '#c7d2e0' : '#f6f8fa', { r: 0.6, e: n ? '#3a4656' : '#000000', ei: 0.4 }),
		masonry: std(n ? '#2a2825' : '#d8d6d1', { r: 0.9 }),
		clad: std(n ? '#2f2d2a' : '#ecebe8', { r: 0.55, m: 0.25, side: true }),
		cladDark: std(n ? '#24221f' : '#cfcdc8', { r: 0.6, m: 0.25 }),
		roof: std(n ? '#3a3834' : '#c4c2bd', { r: 0.45, m: 0.35, side: true, op: 0.92 }),
		skylight: std(n ? '#6aa3e8' : '#d9ecff', { r: 0.1, op: 0.55, side: true, e: n ? '#2d5fa6' : '#000000', ei: 0.6 }),
		steel: std(n ? '#4f4c47' : '#77736d', { r: 0.4, m: 0.6 }),
		steelLight: std(n ? '#6a6761' : '#a9a6a0', { r: 0.35, m: 0.6 }),
		steelDark: std(n ? '#2c2a27' : '#4a4743', { r: 0.5, m: 0.5 }),
		crane: std('#e2702c', { r: 0.45, m: 0.35 }),
		glass: std(n ? '#4f8fd8' : '#9cc7ea', { r: 0.05, m: 0.2, op: n ? 0.35 : 0.32, e: n ? '#1e4e8f' : '#000000', ei: 0.5, side: true }),
		facade: std(n ? '#1a4f93' : '#3f7fc4', { r: 0.08, m: 0.55, op: 0.9, e: n ? '#2a6bd0' : '#0b2a55', ei: n ? 0.55 : 0.15 }),
		mullion: std(n ? '#7c7973' : '#efeeeb', { r: 0.4, m: 0.5 }),
		concrete: std(n ? '#33312d' : '#e9e8e5', { r: 0.9 }),
		panel: std(n ? '#b9b6b0' : '#f1f0ed', { r: 0.55, m: 0.1 }),
		panelEdge: std(n ? '#5c5954' : '#8f8c86', { r: 0.5, m: 0.4 }),
		equipmentBlue: std('#1b5fb8', { r: 0.4, m: 0.2 }),
		skid: std(n ? '#3a3834' : '#5b5955', { r: 0.6, m: 0.5 }),
		amadaRed: std('#c4313b', { r: 0.4, m: 0.25 }),
		machineDark: std(n ? '#20262f' : '#30353d', { r: 0.5, m: 0.4 }),
		machineGrey: std(n ? '#85827c' : '#cdcbc6', { r: 0.5, m: 0.3 }),
		machineBlue: std('#2f5c8f', { r: 0.45, m: 0.3 }),
		teal: std('#138a8c', { r: 0.5, m: 0.2, e: n ? '#0b4a4b' : '#000000', ei: 0.5 }),
		copper: std('#c27a4b', { r: 0.3, m: 0.85 }),
		alu: std(n ? '#9aa7b8' : '#d4dbe3', { r: 0.25, m: 0.8 }),
		fins: std(n ? '#8fa0b5' : '#c5d0dc', { r: 0.35, m: 0.7 }),
		water: std(n ? '#1e6c8f' : '#59b3d6', { r: 0.05, m: 0.1, op: 0.62, e: n ? '#0d3a52' : '#0a4b66', ei: 0.35 }),
		cabinet: std(n ? '#c5ccd6' : '#f1f3f5', { r: 0.5, m: 0.15 }),
		cabinetDark: std(n ? '#3a4452' : '#3b4350', { r: 0.5, m: 0.3 }),
		ecFan: std('#3c6fb8', { r: 0.45, m: 0.4 }),
		cylinderGas: std('#3c8f6a', { r: 0.4, m: 0.4 }),
		cylinderGas2: std('#8d8f98', { r: 0.4, m: 0.5 }),
		wood: std(n ? '#6d5643' : '#c7a27c', { r: 0.9 }),
		carton: std(n ? '#6a5a48' : '#c9ab84', { r: 0.95 }),
		bin: std('#2f6fd8', { r: 0.55 }),
		bin2: std('#d65a3a', { r: 0.55 }),
		rackUpright: std('#2f5c8f', { r: 0.5, m: 0.4 }),
		rackBeam: std('#e2702c', { r: 0.5, m: 0.3 }),
		insulation: std(n ? '#a89b7a' : '#e4e0d8', { r: 1 }),
		curtain: std('#c44a2b', { r: 0.8, op: 0.75, side: true }),
		screen: std('#0f1b2d', { r: 0.2, e: '#2a7bd8', ei: n ? 0.9 : 0.5 }),
		green: std('#2a9d63', { r: 0.6, e: n ? '#1d6b44' : '#000000', ei: 0.6 }),
		trunk: std(n ? '#3d3027' : '#8a6c55', { r: 1 }),
		leaf: std(n ? '#1d4a33' : '#5e9a62', { r: 0.9, flat: true }),
		palm: std(n ? '#225a3b' : '#4f9b5b', { r: 0.9, flat: true }),
		car1: std('#e9edf2', { r: 0.3, m: 0.4 }),
		car2: std('#2c3e5c', { r: 0.3, m: 0.4 }),
		car3: std('#a03b3b', { r: 0.3, m: 0.4 }),
		tyre: std('#16191e', { r: 0.9 }),
		truckCab: std('#1b5fb8', { r: 0.4, m: 0.3 }),
		truckBox: std(n ? '#c2cad6' : '#f3f5f8', { r: 0.6, m: 0.2 }),
		transformer: std(n ? '#4d5a4f' : '#7c8c7e', { r: 0.6, m: 0.4 }),
		dg: std(n ? '#2b4a6b' : '#3d6a99', { r: 0.6, m: 0.3 }),
		worker: std('#1b5fb8', { r: 0.7 }),
		workerHat: std('#f4f6f8', { r: 0.5 }),
		skin: std('#a8785a', { r: 0.8 }),
		lamp: new MeshBasicMaterial({ color: n ? '#eaf4ff' : '#ffffff' }),
		hit: new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
		state: Object.fromEntries(
			(Object.keys(STATE_COLOR) as MachineState[]).map((k) => [k, std(STATE_COLOR[k], { r: 0.3, e: STATE_COLOR[k], ei: k === 'off' ? 0.1 : n ? 1.4 : 0.9 })])
		) as Record<MachineState, MeshStandardMaterial>
	};
}

export type Mats = ReturnType<typeof build>;
const cache = new Map<Look, Mats>();
export function mats(look: Look): Mats {
	let m = cache.get(look);
	if (!m) cache.set(look, (m = build(look)));
	return m;
}

/** Shared animation clock (frozen with ?still=1, reduced motion, or the pause button). */
export const clock = $state({ t: 0, still: false });
