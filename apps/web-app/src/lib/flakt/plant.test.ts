import { describe, expect, it } from 'vitest';
import { ZONES, PLOT, HALL, OFFICE, MEZZ, area, type Rect } from './plant';

const inside = (a: Rect, b: Rect) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
const overlap = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

describe('Plot 87 geometry matches the mounted PLANT LAYOUT plaque', () => {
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
