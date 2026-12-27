import { expect, it } from 'vitest';
import type { Campaign } from './campaign';
import {
	campaignMetrics,
	campaignsCsv,
	optimizeCampaigns,
	portfolioSummary,
	simulateOptimization
} from './campaign-analytics';

function makeCampaign(overrides: Partial<Campaign> = {}): Campaign {
	const now = Date.parse('2026-12-25T00:00:00Z');
	return {
		id: '11111111-1111-1111-1111-111111111111',
		title: 'Copper Coil',
		price: 1000,
		image: new Blob([]),
		start: now - 86400000,
		end: now + 86400000 * 6,
		paused: false,
		views: 100,
		interest: 20,
		orders: ['A1', 'A2', 'A3', 'A4'],
		...overrides
	};
}

it('handles missing cost and spend honestly without NaN or Infinity', () => {
	const m = campaignMetrics(makeCampaign({ views: 0, interest: 0, orders: [] }));
	expect(m.ctrPct).toBeNull();
	expect(m.cvrPct).toBeNull();
	expect(m.interestToSalePct).toBeNull();
	expect(m.revenuePerView).toBeNull();
	expect(m.grossProfit).toBeNull();
	expect(m.netProfit).toBeNull();
	expect(m.roas).toBeNull();
	expect(m.roiPct).toBeNull();
	expect(m.cpa).toBeNull();
	expect(m.breakEvenUnits).toBeNull();
});

it('calculates exact INR unit economics, ROI, ROAS, CPA, CTR, CVR and break-even units', () => {
	const m = campaignMetrics(
		makeCampaign({
			price: 1000,
			orders: ['O1', 'O2', 'O3', 'O4'],
			views: 200,
			interest: 30,
			spend: 1000,
			unitCost: 500,
			feePct: 10
		})
	);
	expect(m.revenue).toBe(4000);
	expect(m.unitFee).toBe(100);
	expect(m.unitContribution).toBe(400);
	expect(m.grossProfit).toBe(1600);
	expect(m.netProfit).toBe(600);
	expect(m.roas).toBe(4);
	expect(m.roiPct).toBe(60);
	expect(m.cpa).toBe(250);
	expect(m.ctrPct).toBe(15);
	expect(m.cvrPct).toBe(2);
	expect(m.interestToSalePct).toBe(13.33);
	expect(m.breakEvenUnits).toBe(3);
});

it('treats explicit zero unitCost differently from omitted unitCost', () => {
	const withZero = campaignMetrics(makeCampaign({ unitCost: 0, spend: 500, orders: ['O1'] }));
	expect(withZero.unitCost).toBe(0);
	expect(withZero.grossProfit).toBe(1000);
	expect(withZero.netProfit).toBe(500);
	expect(withZero.roiPct).toBe(100);

	const omitted = campaignMetrics(makeCampaign({ unitCost: undefined, spend: 500, orders: ['O1'] }));
	expect(omitted.grossProfit).toBeNull();
	expect(omitted.roiPct).toBeNull();
});

it('reports partial cost coverage honestly in portfolioSummary', () => {
	const now = Date.parse('2026-12-25T00:00:00Z');
	const rows = [
		makeCampaign({ id: 'a', spend: 500, unitCost: 500, orders: ['1', '2'], views: 100, interest: 10 }),
		makeCampaign({ id: 'b', spend: 500, unitCost: undefined, orders: ['3'], views: 100, interest: 10 })
	];
	const s = portfolioSummary(rows, now);
	expect(s.revenue).toBe(3000);
	expect(s.spend).toBe(1000);
	expect(s.campaignsWithCost).toBe(1);
	expect(s.netProfitKnown).toBe(500);
	expect(s.roiPct).toBeNull(); // hidden because not all campaigns have cost entered
	expect(s.roas).toBe(3);
});

it('allocates budget with exact paise reconciliation, caps shares, and excludes below-cost rows', () => {
	const rows = [
		makeCampaign({ id: 'win', title: 'Winner', spend: 1000, unitCost: 400, feePct: 10, orders: ['1', '2', '3', '4', '5'] }),
		makeCampaign({ id: 'test', title: 'Test', spend: 0, unitCost: 500, orders: [], views: 50, interest: 8 }),
		makeCampaign({ id: 'loss', title: 'Loss Leader', spend: 500, unitCost: 950, feePct: 10, orders: ['9'] })
	];
	const res = optimizeCampaigns(rows, 10000, { maxSharePct: 70, now:Date.parse('2026-12-25T00:00Z') });
	expect(res).not.toBeNull();
	if (!res) return;

	expect(res.allocatedTotal + res.unallocated).toBe(10000);
	expect(res.unallocated).toBe(0);
	const win = res.rows.find((r) => r.id === 'win');
	const test = res.rows.find((r) => r.id === 'test');
	const loss = res.rows.find((r) => r.id === 'loss');
	expect(win?.bucket).toBe('profitable');
	expect(win?.allocated).toBeLessThanOrEqual(7000);
	expect(test?.bucket).toBe('exploration');
	expect(test?.allocated).toBeGreaterThanOrEqual(3000);
	expect(loss?.bucket).toBe('below_cost');
	expect(loss?.allocated).toBe(0);

	const allLoss = optimizeCampaigns([rows[2]], 5000);
	expect(allLoss?.allocatedTotal).toBe(0);
	expect(allLoss?.unallocated).toBe(5000);
	expect(optimizeCampaigns(rows, 0)).toBeNull();
});

it('simulates single-campaign what-if scenarios and unreachable break-even CVR', () => {
	const sim = simulateOptimization(
		makeCampaign({ price: 1000, unitCost: 500, feePct: 10 }),
		2000,
		500,
		2
	);
	expect(sim).not.toBeNull();
	expect(sim?.expectedUnits).toBe(10);
	expect(sim?.expectedRevenue).toBe(10000);
	expect(sim?.expectedGrossProfit).toBe(4000);
	expect(sim?.expectedNetProfit).toBe(2000);
	expect(sim?.expectedRoiPct).toBe(100);
	expect(sim?.breakEvenUnits).toBe(5);
	expect(sim?.breakEvenCvrPct).toBe(1);

	const impossible = simulateOptimization(
		makeCampaign({ price: 1000, unitCost: 950, feePct: 10 }),
		1000,
		100,
		5
	);
	expect(impossible?.breakEvenUnits).toBeNull();
	expect(impossible?.breakEvenCvrPct).toBeNull();
	expect(simulateOptimization(makeCampaign(), -10, 100, 2)).toBeNull();
});

it('exports RFC-4180 CSV with formula-injection protection and blank undefined metrics', () => {
	const now = Date.parse('2026-12-25T00:00:00Z');
	const csv = campaignsCsv(
		[makeCampaign({ title: '=SUM(A1:A2), "Pro"', views: 0, interest: 0, orders: [] })],
		now
	);
	const [header, row] = csv.trim().split('\n');
	expect(header.startsWith('id,title,status,price_inr')).toBe(true);
	expect(row).toContain('"\'=SUM(A1:A2), ""Pro"""');
	expect(row).not.toContain(',NaN');
	expect(row).not.toContain('Infinity');

	const badDateCsv = campaignsCsv([makeCampaign({ start: Number.NaN, end: Number.POSITIVE_INFINITY })], now);
	expect(badDateCsv.split('\n')[1]).toContain(',Classic,,,100,');
});
it('leaves a reserve even with just one active campaign',()=>{
	const result=optimizeCampaigns([makeCampaign(),makeCampaign({id:'pause',paused:true})],1000,
		{now:Date.parse('2026-12-25T00:00Z'),maxSharePct:70});
	expect(result?.allocatedTotal).toBe(700);
	expect(result?.unallocated).toBe(300);
});
