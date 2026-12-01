/**
 * Site plan for the reference plant (metres, +x east, +z south). The MIDC road runs along the south edge;
 * the gate sits at x≈12. Mirrors plants.site_plan in Postgres (migration 007).
 */
export const PLOT = { x0: -88, x1: 88, z0: -48, z1: 56 };
export const GATE_X = 12;

/** Internal roads as [cx, cz, w, d]. */
export const ROADS: [number, number, number, number][] = [
	[0, -43, 176, 6], // north ring
	[0, 2, 176, 6], // central spine between the two building rows
	[0, 44, 176, 5], // south ring
	[-84.5, -2, 5, 92], // west ring (yard side)
	[84.5, -2, 5, 92], // east ring (dock side)
	[GATE_X, 51, 7, 10], // gate throat
	[GATE_X, 62, 9, 12] // apron to the MIDC road
];
export const MIDC_ROAD: [number, number, number, number] = [0, 64, 260, 12];

/** Truck loop: gate → south ring → west ring (ingot yard) → north ring → east ring (docks) → back to gate. */
export const TRUCK_LOOP: [number, number][] = [
	[GATE_X + 1.6, 66],
	[GATE_X + 1.6, 45.2],
	[-83.2, 45.2],
	[-83.2, -41.6],
	[83.2, -41.6],
	[83.2, 42.8],
	[GATE_X - 1.6, 42.8],
	[GATE_X - 1.6, 66]
];
/** Forklift shuttle along the spine road: extrusion → ageing → packing. */
export const FORKLIFT_RUN: [number, number][] = [
	[-28, 3.2],
	[44, 3.2]
];

/** Parking: south-west strip inside the wall. */
export const PARKING = { x0: -56, x1: -6, z0: 48.5, z1: 54.5 };

function rng(seed: number) {
	return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

/** Green belt (MIDC consent condition): trees along the compound wall, skipping the gate. */
export const TREES: { x: number; z: number; s: number }[] = (() => {
	const r = rng(7);
	const out: { x: number; z: number; s: number }[] = [];
	const step = 6.5;
	for (let x = PLOT.x0 + 3; x <= PLOT.x1 - 3; x += step) {
		out.push({ x, z: PLOT.z0 + 1.8, s: 0.8 + r() * 0.5 });
		if (Math.abs(x - GATE_X) > 9 && !(x > PARKING.x0 - 2 && x < PARKING.x1 + 2)) out.push({ x, z: PLOT.z1 - 1.8, s: 0.8 + r() * 0.5 });
	}
	for (let z = PLOT.z0 + 8; z <= PLOT.z1 - 8; z += step) {
		out.push({ x: PLOT.x0 + 1.4, z, s: 0.8 + r() * 0.5 });
		out.push({ x: PLOT.x1 - 1.4, z, s: 0.8 + r() * 0.5 });
	}
	// a small garden in front of the admin block
	for (let i = 0; i < 6; i++) out.push({ x: -50 + i * 5, z: 41.2, s: 0.6 + r() * 0.3 });
	return out;
})();

export const CARS: { x: number; z: number; c: number }[] = (() => {
	const r = rng(11);
	const out: { x: number; z: number; c: number }[] = [];
	for (let x = PARKING.x0 + 2; x < PARKING.x1 - 1; x += 3) if (r() > 0.25) out.push({ x, z: (PARKING.z0 + PARKING.z1) / 2, c: Math.floor(r() * 4) });
	return out;
})();

/** Position and heading along a polyline at distance d (wraps). */
export function along(path: [number, number][], d: number, closed = true): { x: number; z: number; yaw: number } {
	const segs: { a: [number, number]; b: [number, number]; len: number }[] = [];
	const n = closed ? path.length : path.length - 1;
	for (let i = 0; i < n; i++) {
		const a = path[i];
		const b = path[(i + 1) % path.length];
		segs.push({ a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) });
	}
	const total = segs.reduce((s, g) => s + g.len, 0);
	let k = ((d % total) + total) % total;
	for (const g of segs) {
		if (k <= g.len) {
			const t = g.len ? k / g.len : 0;
			return { x: g.a[0] + (g.b[0] - g.a[0]) * t, z: g.a[1] + (g.b[1] - g.a[1]) * t, yaw: Math.atan2(g.b[0] - g.a[0], g.b[1] - g.a[1]) };
		}
		k -= g.len;
	}
	return { x: path[0][0], z: path[0][1], yaw: 0 };
}
