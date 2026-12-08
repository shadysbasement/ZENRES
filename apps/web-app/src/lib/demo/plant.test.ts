import { describe, expect, it } from 'vitest';
import { ZONES, PLOT, HALL, OFFICE, MEZZ, area, resolveZone, underMezz, type Rect } from './plant';

const inside = (a: Rect, b: Rect) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
const overlap = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

describe('Kaveri Park geometry matches the mounted PLANT LAYOUT plaque', () => {
	it('plot is 10,000 m² (±0.5 %)', () => expect(Math.abs(area(PLOT) - 10000) / 10000).toBeLessThan(0.005));
	it('shop floor is 4,847 m² (±0.1 %)', () => expect(Math.abs(area(HALL) - 4847) / 4847).toBeLessThan(0.001));
	it('office block is 750 m²', () => expect(area(OFFICE)).toBe(750));
	it('mezzanine is in the blurred ~8xx m² band', () => {
		expect(area(MEZZ)).toBeGreaterThanOrEqual(800);
		expect(area(MEZZ)).toBeLessThan(900);
	});
	it('has the six AHU assembly cells, three panel cells, CCU cell, CCU lab and coil cell', () => {
		const codes = ZONES.map((z) => z.code);
		for (const c of ['AHU-C1', 'AHU-C2', 'AHU-C3', 'AHU-C4', 'AHU-C5', 'AHU-C6', 'PNL-1', 'PNL-2', 'PNL-3', 'CCU', 'CCU-LAB', 'COIL', 'FLR']) expect(codes).toContain(c);
	});
	it('every zone sits inside the plot boundary', () => {
		for (const z of ZONES) expect(inside(z.rect, PLOT), z.id).toBe(true);
	});
	it('ground-floor cells inside the hall do not overlap each other', () => {
		const cells = ZONES.filter((z) => !z.level && inside(z.rect, HALL) && z.id !== 'mezz');
		for (let i = 0; i < cells.length; i++)
			for (let j = i + 1; j < cells.length; j++) expect(overlap(cells[i].rect, cells[j].rect), `${cells[i].id} × ${cells[j].id}`).toBe(false);
	});
	it('mezzanine rooms sit on the mezzanine deck', () => {
		for (const z of ZONES.filter((x) => x.level)) expect(inside(z.rect, MEZZ), z.id).toBe(true);
	});
});

describe('?zone= resolution', () => {
	it('accepts ids and displayed codes in any case and punctuation', () => {
		for (const q of ['upper', 'UPPER', 'UPR', 'upr']) expect(resolveZone(q)).toBe('upper');
		for (const q of ['coil', 'COIL']) expect(resolveZone(q)).toBe('coil');
		for (const q of ['RM-ST', 'rmst', 'rmstore']) expect(resolveZone(q)).toBe('rmstore');
		expect(resolveZone('AHU-C3')).toBe('ahu3');
		expect(resolveZone('ccu-lab')).toBe('cculab');
	});
	it('rejects unknown or empty values', () => {
		expect(resolveZone('nope')).toBeNull();
		expect(resolveZone('')).toBeNull();
		expect(resolveZone(null)).toBeNull();
	});
	it('every zone id and code round-trips', () => {
		for (const z of ZONES) {
			expect(resolveZone(z.id)).toBe(z.id);
			expect(resolveZone(z.code)).toBe(z.id);
		}
	});
	it('flags the ground-floor cells under the mezzanine deck', () => {
		const under = ZONES.filter(underMezz).map((z) => z.id).sort();
		expect(under).toEqual(['aisle', 'ccu', 'fiber', 'stores']);
	});
});
