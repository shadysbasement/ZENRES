import { beforeEach, describe, expect, it } from 'vitest';
import { plant } from './store.svelte';
import { MATERIAL_EF, ORG, productById } from './data';

beforeEach(() => plant.reset());

describe('work orders', () => {
	it('creates an order with one serial per unit, released to engineering', () => {
		const id = plant.createWO({ customer: 'Test Pharma', project: 'Block A', city: 'Delhi', product: 'eqm', model: 'air handling unit 15-12', qty: 3, priority: 'high', owner: 'Sample AHU lead', dueDays: 10 });
		const w = plant.wo(id)!;
		expect(w.stage).toBe('engineering');
		expect(w.serials).toHaveLength(3);
		expect(new Set(w.serials).size).toBe(3);
	});
	it('fans skip the coil stage; coils skip sheet metal and assembly', () => {
		const fan = plant.createWO({ customer: 'X', project: 'Y', city: 'Noida', product: 'jt', model: 'jet fan unit 315', qty: 2, priority: 'normal', owner: 'Sample fabrication lead', dueDays: 10 });
		plant.advance(fan);
		expect(plant.wo(fan)!.stage).toBe('sheet_metal');
		plant.advance(fan);
		expect(plant.wo(fan)!.stage).toBe('assembly');
		const coil = plant.createWO({ customer: 'X', project: 'Y', city: 'Pune', product: 'coil', model: '4-row Cu/Al 3/8" coil', qty: 2, priority: 'normal', owner: 'Sample coil engineer', dueDays: 10 });
		plant.advance(coil);
		expect(plant.wo(coil)!.stage).toBe('coil');
		plant.advance(coil);
		expect(plant.wo(coil)!.stage).toBe('testing');
	});
	it('dispatching an order plans a shipment automatically', () => {
		const w = plant.workOrders.find((x) => x.stage === 'packing')!;
		plant.advance(w.id);
		expect(plant.wo(w.id)!.stage).toBe('dispatched');
		expect(plant.shipments.some((s) => s.wo === w.id)).toBe(true);
	});
	it('allocates at most six AHU cells, giving orders in test a cell first', () => {
		const cells = Object.keys(plant.ahuCells);
		expect(cells.length).toBeLessThanOrEqual(6);
		const testing = plant.openWOs.find((w) => w.stage === 'testing' && productById(w.product)?.cell === 'ahu');
		if (testing) expect(plant.ahuCells.ahu1).toBe(testing.id);
	});
});

describe('quality', () => {
	it('a failed test raises a notification and a Top-5 concern', () => {
		const notes = plant.notes.length;
		const concerns = plant.concerns.length;
		plant.recordTest('coil_leak', 'KT-TEST-1', undefined, { pressure_bar: 31, hold_min: 10, bubbles: 2 }, 'fail', 'Sample test technician');
		expect(plant.notes.length).toBe(notes + 1);
		expect(plant.concerns.length).toBe(concerns + 1);
		expect(plant.tests[0].result).toBe('fail');
	});
});

describe('stores', () => {
	it('issuing below the reorder point raises a purchase request once', () => {
		const m = plant.materials.find((x) => x.qty >= x.reorder)!;
		plant.moveStock(m.id, -(m.qty - m.reorder + 1), 'test issue');
		expect(plant.prs.filter((p) => p.material === m.id)).toHaveLength(1);
		plant.moveStock(m.id, -1, 'again');
		expect(plant.prs.filter((p) => p.material === m.id)).toHaveLength(1);
	});
	it('receiving a purchase request adds its quantity to stock', () => {
		const m = plant.materials[0];
		plant.raisePR(m.id, 100);
		const before = m.qty;
		plant.receivePR(plant.prs[0].id);
		expect(plant.materials[0].qty).toBe(before + 100);
	});
});

describe('machines', () => {
	it('marking a machine down opens a breakdown ticket and zeroes its load', () => {
		const tickets = plant.tickets.length;
		plant.setMachine('m-amada', 'down', 'Turret index fault');
		expect(plant.machine('m-amada')!.kw).toBe(0);
		expect(plant.tickets.length).toBe(tickets + 1);
		expect(plant.zoneStatus('panel1')).toBe('alert');
		plant.setMachine('m-amada', 'run');
		expect(plant.tickets.find((t) => t.machine === 'm-amada' && t.kind === 'breakdown')!.status).toBe('done');
	});
});

describe('machine labels', () => {
	it('never repeat the title as the subtitle', () => {
		for (const m of plant.machines) expect(m.name.toLowerCase(), m.id).not.toBe(`${m.maker} ${m.model}`.toLowerCase());
	});
});

describe('carbon', () => {
	it('unit footprint = Σ BOM mass × factor + assembly kWh × grid factor', () => {
		const p = productById('ccu')!;
		const expected = (Object.keys(p.bom) as (keyof typeof p.bom)[]).reduce((s, k) => s + p.bom[k] * MATERIAL_EF[k], 0) + p.kwh * ORG.gridEf;
		expect(plant.carbonPerUnit('ccu').total).toBeCloseTo(expected, 6);
	});
});
