import { status, type Campaign } from './campaign';

const roundPaise = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function isNonNegFinite(v: unknown): v is number {
	return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

export function isValidFeePct(v: unknown): v is number {
	return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 100;
}

export interface CampaignMetrics {
	id: string;
	views: number;
	interest: number;
	units: number;
	revenue: number;
	ctrPct: number | null;
	cvrPct: number | null;
	interestToSalePct: number | null;
	revenuePerView: number | null;
	spend: number;
	hasSpend: boolean;
	unitCost: number | null;
	feePct: number;
	unitFee: number;
	unitContribution: number | null;
	totalCost: number | null;
	totalFees: number;
	grossProfit: number | null;
	netProfit: number | null;
	roas: number | null;
	roiPct: number | null;
	cpa: number | null;
	breakEvenUnits: number | null;
}

export interface PortfolioSummary {
	totalCampaigns: number;
	activeCampaigns: number;
	views: number;
	interest: number;
	units: number;
	revenue: number;
	spend: number;
	campaignsWithSpend: number;
	campaignsWithCost: number;
	grossProfitKnown: number | null;
	netProfitKnown: number | null;
	ctrPct: number | null;
	cvrPct: number | null;
	roas: number | null;
	roiPct: number | null;
	cpa: number | null;
}

export type AllocationBucket = 'profitable' | 'exploration' | 'below_cost' | 'inactive';

export interface AllocationRow {
	id: string;
	title: string;
	bucket: AllocationBucket;
	allocated: number;
	sharePct: number;
	weight: number;
	reason: string;
}

export interface BudgetAllocationResult {
	totalBudget: number;
	allocatedTotal: number;
	unallocated: number;
	rows: AllocationRow[];
}

export interface CampaignSimulation {
	price: number;
	spend: number;
	expectedViews: number;
	cvrPct: number;
	expectedUnitsExact: number;
	expectedUnits: number;
	expectedRevenue: number;
	unitContribution: number | null;
	expectedGrossProfit: number | null;
	expectedNetProfit: number | null;
	expectedRoas: number | null;
	expectedRoiPct: number | null;
	breakEvenUnits: number | null;
	breakEvenCvrPct: number | null;
}

export function campaignMetrics(c: Campaign): CampaignMetrics {
	const views = Math.max(0, Math.floor(Number.isFinite(c.views) ? c.views : 0));
	const interest = Math.max(0, Math.floor(Number.isFinite(c.interest) ? c.interest : 0));
	const units = Array.isArray(c.orders) ? c.orders.length : 0;
	const pricePaise = Number.isFinite(c.price) && c.price > 0 ? Math.round(c.price * 100) : 0;
	const revenue = (pricePaise * units) / 100;

	const spend = isNonNegFinite(c.spend) ? roundPaise(c.spend) : 0;
	const hasSpend = spend > 0;
	const unitCost = isNonNegFinite(c.unitCost) ? roundPaise(c.unitCost) : null;
	const feePct = isValidFeePct(c.feePct) ? round2(c.feePct) : 0;
	const unitFee = roundPaise((pricePaise / 100) * (feePct / 100));
	const totalFees = roundPaise(unitFee * units);

	const unitContribution =
		unitCost === null ? null : roundPaise(pricePaise / 100 - unitCost - unitFee);
	const totalCost = unitCost === null ? null : roundPaise(unitCost * units);
	const grossProfit =
		unitContribution === null ? null : roundPaise(revenue - (totalCost ?? 0) - totalFees);
	const netProfit = grossProfit === null ? null : roundPaise(grossProfit - spend);

	const ctrPct = views > 0 ? round2((interest / views) * 100) : null;
	const cvrPct = views > 0 ? round2((units / views) * 100) : null;
	const interestToSalePct = interest > 0 ? round2((units / interest) * 100) : null;
	const revenuePerView = views > 0 ? roundPaise(revenue / views) : null;

	const roas = hasSpend ? round2(revenue / spend) : null;
	const roiPct = hasSpend && netProfit !== null ? round2((netProfit / spend) * 100) : null;
	const cpa = hasSpend && units > 0 ? roundPaise(spend / units) : null;
	const breakEvenUnits =
		hasSpend && unitContribution !== null && unitContribution > 0
			? Math.ceil((spend * 100) / Math.round(unitContribution * 100))
			: null;

	return {
		id: c.id,
		views,
		interest,
		units,
		revenue,
		ctrPct,
		cvrPct,
		interestToSalePct,
		revenuePerView,
		spend,
		hasSpend,
		unitCost,
		feePct,
		unitFee,
		unitContribution,
		totalCost,
		totalFees,
		grossProfit,
		netProfit,
		roas,
		roiPct,
		cpa,
		breakEvenUnits
	};
}

export function portfolioSummary(rows: Campaign[], now = Date.now()): PortfolioSummary {
	let activeCampaigns = 0;
	let views = 0;
	let interest = 0;
	let units = 0;
	let revenuePaise = 0;
	let spendPaise = 0;
	let campaignsWithSpend = 0;
	let campaignsWithCost = 0;
	let grossProfitKnownPaise = 0;
	let netProfitKnownPaise = 0;

	for (const c of rows) {
		if (status(c, now) === 'Active') activeCampaigns += 1;
		const m = campaignMetrics(c);
		views += m.views;
		interest += m.interest;
		units += m.units;
		revenuePaise += Math.round(m.revenue * 100);
		spendPaise += Math.round(m.spend * 100);
		if (m.hasSpend) campaignsWithSpend += 1;
		if (m.unitCost !== null) {
			campaignsWithCost += 1;
			grossProfitKnownPaise += Math.round((m.grossProfit ?? 0) * 100);
			netProfitKnownPaise += Math.round((m.netProfit ?? 0) * 100);
		}
	}

	const revenue = revenuePaise / 100;
	const spend = spendPaise / 100;
	const hasAllCost = campaignsWithCost > 0 && campaignsWithCost === rows.length;
	const grossProfitKnown = campaignsWithCost > 0 ? grossProfitKnownPaise / 100 : null;
	const netProfitKnown = campaignsWithCost > 0 ? netProfitKnownPaise / 100 : null;

	return {
		totalCampaigns: rows.length,
		activeCampaigns,
		views,
		interest,
		units,
		revenue,
		spend,
		campaignsWithSpend,
		campaignsWithCost,
		grossProfitKnown,
		netProfitKnown,
		ctrPct: views > 0 ? round2((interest / views) * 100) : null,
		cvrPct: views > 0 ? round2((units / views) * 100) : null,
		roas: spend > 0 ? round2(revenue / spend) : null,
		roiPct: spend > 0 && hasAllCost && netProfitKnown !== null ? round2((netProfitKnown / spend) * 100) : null,
		cpa: spend > 0 && units > 0 ? roundPaise(spend / units) : null
	};
}

/**
 * Deterministic, assumption-based offline budget allocation across campaigns.
 * Excludes non-positive-margin campaigns and reconciles rounding to exact paise.
 */
export function optimizeCampaigns(
	rows: Campaign[],
	totalBudget: number,
	options: { includeInactive?: boolean; maxSharePct?: number; now?: number } = {}
): BudgetAllocationResult | null {
	if (!Number.isFinite(totalBudget) || totalBudget <= 0 || totalBudget > 999999999) {
		return null;
	}
	const includeInactive = options.includeInactive ?? false;
	const maxSharePct =
		options.maxSharePct !== undefined && Number.isFinite(options.maxSharePct)
			? Math.max(10, Math.min(100, options.maxSharePct))
			: 100;
	const budgetPaise = Math.round(totalBudget * 100);
	const now = options.now ?? Date.now();

	const scored: AllocationRow[] = rows.map((c) => {
		const m = campaignMetrics(c);
		const st = status(c, now);
		if (!includeInactive && st !== 'Active') {
			return {
				id: c.id,
				title: c.title,
				bucket: 'inactive',
				allocated: 0,
				sharePct: 0,
				weight: 0,
				reason: 'Campaign is '+st.toLowerCase()+'.'
			};
		}
		if (m.unitContribution !== null && m.unitContribution <= 0) {
			return {
				id: c.id,
				title: c.title,
				bucket: 'below_cost',
				allocated: 0,
				sharePct: 0,
				weight: 0,
				reason: 'Unit margin is zero or negative at this price; hold ad spend.'
			};
		}

		// Smoothed efficiency score: profitable campaigns with recorded sales outrank unproven ones.
		if (m.units > 0 && m.hasSpend) {
			const efficiency =
				m.grossProfit !== null ? Math.max(0.1, m.grossProfit / m.spend) : Math.max(0.1, m.revenue / m.spend / 4);
			const confidence = Math.min(1.5, 0.6 + m.units * 0.15);
			const weight = round2(efficiency * confidence * 10);
			return {
				id: c.id,
				title: c.title,
				bucket: 'profitable',
				allocated: 0,
				sharePct: 0,
				weight,
				reason:
					m.grossProfit !== null
						? `Recorded ${m.units} sale${m.units === 1 ? '' : 's'} with positive unit margin.`
						: `Recorded ${m.units} sale${m.units === 1 ? '' : 's'}; add unit cost to verify profit.`
			};
		}

		const smoothedEngagement = (m.interest + 0.5) / (m.views + 10);
		const weight = round2(Math.max(0.5, smoothedEngagement * 10));
		return {
			id: c.id,
			title: c.title,
			bucket: 'exploration',
			allocated: 0,
			sharePct: 0,
			weight,
			reason:
				m.units > 0
					? 'Has recorded sales; enter spend to rank by efficiency.'
					: 'Needs more verified sales data; sized as a small local test.'
		};
	});

	const eligible = scored.filter((r) => r.weight > 0);
	if (!eligible.length) {
		return {
			totalBudget: budgetPaise / 100,
			allocatedTotal: 0,
			unallocated: budgetPaise / 100,
			rows: scored
		};
	}

	// Cap share iteratively while redistributing excess weight across uncapped rows.
	const capPaise = Math.floor((budgetPaise * maxSharePct) / 100);
	const allocPaise = new Map<string, number>();
	const remaining = new Set(eligible.map((r) => r.id));
	let poolPaise = budgetPaise;

	while (remaining.size > 0 && poolPaise > 0) {
		const active = eligible.filter((r) => remaining.has(r.id));
		const weightSum = active.reduce((sum, r) => sum + r.weight, 0);
		if (weightSum <= 0) break;

		let cappedAny = false;
		for (const row of active) {
			const rawShare = Math.floor((poolPaise * row.weight) / weightSum);
			if (maxSharePct < 100 && rawShare > capPaise) {
				allocPaise.set(row.id, capPaise);
				poolPaise -= capPaise;
				remaining.delete(row.id);
				cappedAny = true;
			}
		}
		if (!cappedAny) {
			let distributed = 0;
			const sortedRemainders: { id: string; rem: number }[] = [];
			for (const row of active) {
				const exact = (poolPaise * row.weight) / weightSum;
				const base = Math.floor(exact);
				allocPaise.set(row.id, (allocPaise.get(row.id) ?? 0) + base);
				distributed += base;
				sortedRemainders.push({ id: row.id, rem: exact - base });
			}
			let leftover = poolPaise - distributed;
			sortedRemainders.sort((a, b) => b.rem - a.rem);
			for (let i = 0; leftover > 0 && i < sortedRemainders.length; i += 1) {
				const id = sortedRemainders[i].id;
				if ((allocPaise.get(id) ?? 0) >= capPaise) continue;
				allocPaise.set(id, (allocPaise.get(id) ?? 0) + 1);
				leftover -= 1;
			}
			poolPaise = 0;
			break;
		}
	}

	let allocatedTotalPaise = 0;
	for (const row of scored) {
		const paise = allocPaise.get(row.id) ?? 0;
		row.allocated = paise / 100;
		row.sharePct = budgetPaise > 0 ? round2((paise / budgetPaise) * 100) : 0;
		allocatedTotalPaise += paise;
	}

	scored.sort((a, b) => b.allocated - a.allocated || a.title.localeCompare(b.title));

	return {
		totalBudget: budgetPaise / 100,
		allocatedTotal: allocatedTotalPaise / 100,
		unallocated: (budgetPaise - allocatedTotalPaise) / 100,
		rows: scored
	};
}

/**
 * Pure single-campaign what-if simulator using seller assumptions (views & CVR%).
 */
export function simulateOptimization(
	c: Campaign,
	spend: number,
	expectedViews: number,
	cvrPct: number
): CampaignSimulation | null {
	if (
		!Number.isFinite(c.price) ||
		c.price <= 0 ||
		!Number.isFinite(spend) ||
		spend < 0 ||
		!Number.isInteger(expectedViews) ||
		expectedViews < 0 ||
		expectedViews > 10_000_000 ||
		!Number.isFinite(cvrPct) ||
		cvrPct < 0 ||
		cvrPct > 100
	) {
		return null;
	}

	const cleanSpend = roundPaise(spend);
	const expectedUnitsExact = (expectedViews * cvrPct) / 100;
	const expectedUnits = Math.floor(expectedUnitsExact + 1e-9);
	const expectedRevenue = roundPaise(expectedUnits * c.price);

	const unitCost = isNonNegFinite(c.unitCost) ? roundPaise(c.unitCost) : null;
	const feePct = isValidFeePct(c.feePct) ? round2(c.feePct) : 0;
	const unitFee = roundPaise(c.price * (feePct / 100));
	const unitContribution = unitCost === null ? null : roundPaise(c.price - unitCost - unitFee);

	const expectedGrossProfit =
		unitContribution === null ? null : roundPaise(expectedUnits * unitContribution);
	const expectedNetProfit =
		expectedGrossProfit === null ? null : roundPaise(expectedGrossProfit - cleanSpend);

	const expectedRoas = cleanSpend > 0 ? round2(expectedRevenue / cleanSpend) : null;
	const expectedRoiPct =
		cleanSpend > 0 && expectedNetProfit !== null
			? round2((expectedNetProfit / cleanSpend) * 100)
			: null;

	const breakEvenUnits =
		cleanSpend === 0
			? 0
			: unitContribution !== null && unitContribution > 0
				? Math.ceil((cleanSpend * 100) / Math.round(unitContribution * 100))
				: null;

	const breakEvenCvrPct =
		breakEvenUnits !== null && expectedViews > 0 && breakEvenUnits <= expectedViews
			? round2((breakEvenUnits / expectedViews) * 100)
			: breakEvenUnits === 0
				? 0
				: null;

	return {
		price: roundPaise(c.price),
		spend: cleanSpend,
		expectedViews,
		cvrPct: round2(cvrPct),
		expectedUnitsExact: round2(expectedUnitsExact),
		expectedUnits,
		expectedRevenue,
		unitContribution,
		expectedGrossProfit,
		expectedNetProfit,
		expectedRoas,
		expectedRoiPct,
		breakEvenUnits,
		breakEvenCvrPct
	};
}

function csvCell(value: string | number | null | undefined): string {
	if (value === null || value === undefined) return '';
	let str = String(value);
	// Neutralize spreadsheet formula injection on untrusted text values.
	if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
		str = `'${str}`;
	}
	if (/[",\r\n]/.test(str)) {
		return `"${str.replaceAll('"', '""')}"`;
	}
	return str;
}

const CSV_HEADER = [
	'id',
	'title',
	'status',
	'price_inr',
	'layout',
	'start_iso',
	'end_iso',
	'views',
	'interest',
	'ctr_pct',
	'units',
	'cvr_pct',
	'revenue_inr',
	'spend_inr',
	'unit_cost_inr',
	'fee_pct',
	'gross_profit_inr',
	'net_profit_inr',
	'roas',
	'roi_pct',
	'cpa_inr',
	'benchmark_low_inr',
	'benchmark_median_inr',
	'benchmark_high_inr'
];

export function campaignsCsv(rows: Campaign[], now = Date.now()): string {
	const lines = [CSV_HEADER.join(',')];
	for (const c of rows) {
		const m = campaignMetrics(c);
		lines.push(
			[
				csvCell(c.id),
				csvCell(c.title),
				csvCell(status(c, now)),
				csvCell(roundPaise(c.price).toFixed(2)),
				csvCell(c.layout ?? 'Classic'),
				csvCell(Number.isFinite(c.start) ? new Date(c.start).toISOString() : ''),
				csvCell(Number.isFinite(c.end) ? new Date(c.end).toISOString() : ''),
				csvCell(m.views),
				csvCell(m.interest),
				csvCell(m.ctrPct === null ? '' : m.ctrPct.toFixed(2)),
				csvCell(m.units),
				csvCell(m.cvrPct === null ? '' : m.cvrPct.toFixed(2)),
				csvCell(m.revenue.toFixed(2)),
				csvCell(m.hasSpend ? m.spend.toFixed(2) : ''),
				csvCell(m.unitCost === null ? '' : m.unitCost.toFixed(2)),
				csvCell(m.feePct.toFixed(2)),
				csvCell(m.grossProfit === null ? '' : m.grossProfit.toFixed(2)),
				csvCell(m.netProfit === null ? '' : m.netProfit.toFixed(2)),
				csvCell(m.roas === null ? '' : m.roas.toFixed(2)),
				csvCell(m.roiPct === null ? '' : m.roiPct.toFixed(2)),
				csvCell(m.cpa === null ? '' : m.cpa.toFixed(2)),
				csvCell(c.comparison ? c.comparison.low.toFixed(2) : ''),
				csvCell(c.comparison ? c.comparison.median.toFixed(2) : ''),
				csvCell(c.comparison ? c.comparison.high.toFixed(2) : '')
			].join(',')
		);
	}
	return lines.join('\n') + '\n';
}
