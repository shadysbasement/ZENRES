import {
	BoxGeometry,
	CylinderGeometry,
	SphereGeometry,
	ConeGeometry,
	TorusGeometry,
	MeshStandardMaterial,
	MeshBasicMaterial,
	DoubleSide,
	type Material
} from 'three';
import type { AssetState, ZoneKind, Zone } from '$lib/demo/seed';
import { PAL, type TwinMode } from './palette';

/** Unit geometries shared by every mesh in the twin — meshes are sized with `scale`. */
export const GEO = {
	box: new BoxGeometry(1, 1, 1),
	cyl: new CylinderGeometry(0.5, 0.5, 1, 28),
	cyl8: new CylinderGeometry(0.5, 0.5, 1, 8),
	sphere: new SphereGeometry(0.5, 18, 12),
	cone: new ConeGeometry(0.5, 1, 14),
	ring: new TorusGeometry(0.5, 0.05, 8, 40)
};

export const STATE_COLOR: Record<AssetState, string> = {
	run: '#5FA8F0',
	idle: '#9AA6B8',
	setup: '#9B82C9',
	down: '#E0607E',
	off: '#4E5A6B'
};
export const STATE_LABEL: Record<AssetState, string> = { run: 'Running', idle: 'Idle', setup: 'Setup', down: 'Down', off: 'Off' };

const std = (color: string, o: Partial<{ r: number; m: number; e: string; ei: number; op: number; side: boolean }> = {}) =>
	new MeshStandardMaterial({
		color,
		roughness: o.r ?? 0.75,
		metalness: o.m ?? 0.05,
		emissive: o.e ?? '#000000',
		emissiveIntensity: o.ei ?? 1,
		transparent: o.op !== undefined,
		opacity: o.op ?? 1,
		depthWrite: o.op === undefined || o.op > 0.6,
		side: o.side ? DoubleSide : undefined
	});

export type Mats = ReturnType<typeof build>;

function build(mode: TwinMode) {
	const p = PAL[mode];
	const dark = mode === 'studio';
	return {
		ground: std(dark ? '#1C2636' : '#D5DFEC', { r: 1 }),
		plot: std(dark ? '#243246' : '#E8EEF6', { r: 1 }),
		road: std(dark ? '#151D29' : '#9AA8BB', { r: 0.95 }),
		mark: std(dark ? '#5A6E8A' : '#F4F7FB', { r: 0.6 }),
		slab: std(dark ? '#2E3D52' : p.slab, { r: 0.9 }),
		wall: std(dark ? '#3A4C64' : '#EEF2F8', { r: 0.85 }),
		body: std(dark ? '#5A7596' : p.body, { r: 0.6, m: 0.15 }),
		body2: std(dark ? '#6A86A8' : p.body2, { r: 0.55, m: 0.2 }),
		steel: std(dark ? '#5D7593' : '#A9B8CD', { r: 0.4, m: 0.55 }),
		darkSteel: std(dark ? '#2B394C' : '#6F8099', { r: 0.5, m: 0.45 }),
		alu: std(dark ? '#B9C6D8' : '#C9D3E0', { r: 0.25, m: 0.8 }),
		glass: std(p.glass, { r: 0.1, m: 0.1, op: dark ? 0.28 : 0.38 }),
		roof: std(dark ? '#7E9AC0' : '#AFC3DD', { r: 0.4, op: dark ? 0.05 : 0.1, side: true }),
		accent: std(p.accent, { r: 0.45, m: 0.2 }),
		cobalt: std('#9B82C9', { r: 0.5, m: 0.3 }),
		rose: std('#C3899D', { r: 0.6 }),
		hot: std('#FF6A2B', { r: 0.4, e: '#FF5A1A', ei: 1.6 }),
		hotDim: std('#C2552E', { r: 0.5, e: '#8F2E10', ei: 0.9 }),
		insul: std(dark ? '#46566C' : '#C9D2DE', { r: 0.95 }),
		timber: std(dark ? '#8A6E58' : '#C8A688', { r: 0.9 }),
		film: std(dark ? '#9CC4EE' : '#CFE3F7', { r: 0.2, op: 0.75 }),
		water: std(dark ? '#3D6E9E' : '#7FB2DE', { r: 0.15, m: 0.1 }),
		acid: std(dark ? '#5A7FA8' : '#9CC0E3', { r: 0.2 }),
		powder: std(dark ? '#D8DEE8' : '#F3F5F9', { r: 0.6 }),
		powderDark: std('#5E6876', { r: 0.6 }),
		tree: std(dark ? '#355B4E' : '#8FB8A2', { r: 0.9 }),
		trunk: std(dark ? '#4A3D35' : '#9C8573', { r: 1 }),
		truck: std(dark ? '#D9E2EE' : '#F4F6FA', { r: 0.5, m: 0.2 }),
		cab: std('#5F86C4', { r: 0.4, m: 0.3 }),
		container: std('#7B95BB', { r: 0.6, m: 0.3 }),
		container2: std('#9B82C9', { r: 0.6, m: 0.3 }),
		tyre: std('#20262F', { r: 0.9 }),
		solar: std(dark ? '#21375A' : '#3E5F92', { r: 0.2, m: 0.6 }),
		smoke: new MeshBasicMaterial({ color: dark ? '#8C9AAD' : '#B7C2D1', transparent: true, opacity: 0.35, depthWrite: false }),
		hit: new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
		state: Object.fromEntries(
			(Object.keys(STATE_COLOR) as AssetState[]).map((k) => [k, std(STATE_COLOR[k], { r: 0.3, e: STATE_COLOR[k], ei: k === 'off' ? 0.1 : 0.9 })])
		) as Record<AssetState, MeshStandardMaterial>
	};
}

const cache = new Map<TwinMode, Mats>();
export function mats(mode: TwinMode): Mats {
	let m = cache.get(mode);
	if (!m) cache.set(mode, (m = build(mode)));
	return m;
}
export type Mat = Material;

/** Zones loaded from an older live database may carry no kind — infer one from the legacy code/type. */
const LEGACY: Record<string, ZoneKind> = { 'PROD-A': 'casthouse', 'PROD-B': 'fabrication', 'PACK-1': 'packing', 'WH-MAIN': 'warehouse', 'OFF-ADMIN': 'office' };
export function kindOf(z: Zone): ZoneKind {
	if (z.kind) return z.kind;
	if (LEGACY[z.code]) return LEGACY[z.code];
	return ({ production: 'fabrication', packaging: 'packing', office: 'office', warehouse: 'warehouse', quality: 'qc', utility: 'utility', logistics: 'dock' } as const)[z.type] ?? 'warehouse';
}

export type Shell = 'shed' | 'block' | 'open';
export const SHELL: Record<ZoneKind, Shell> = {
	casthouse: 'shed',
	extrusion: 'shed',
	dieshop: 'shed',
	ageing: 'shed',
	anodize: 'shed',
	powder: 'shed',
	fabrication: 'shed',
	packing: 'shed',
	warehouse: 'shed',
	qc: 'block',
	office: 'block',
	canteen: 'block',
	yard: 'open',
	dock: 'open',
	utility: 'open',
	etp: 'open',
	gate: 'open'
};

/** Zone health from its machines and alerts. */
export function zoneStatus(z: Zone): 'ok' | 'attention' | 'alert' {
	if (z.assets?.some((a) => a.state === 'down')) return 'alert';
	if (z.alerts?.length || z.assets?.some((a) => a.state === 'setup')) return 'attention';
	return 'ok';
}

export const stateOf = (z: Zone, code: string): AssetState => z.assets?.find((a) => a.code === code)?.state ?? 'idle';
