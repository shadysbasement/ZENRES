import { expect, it } from 'vitest';
import { evaluateCostPricing } from './cost-pricing';

it('returns null when neither cost nor shipping is provided', () => {
	expect(evaluateCostPricing({})).toEqual({ ok: true, result: null });
	expect(evaluateCostPricing({ cost: null, shipping: null, feePct: null, marginPct: null })).toEqual({
		ok: true,
		result: null
	});
	expect(evaluateCostPricing({ cost: 0, shipping: 0, feePct: 10, marginPct: 20 })).toEqual({
		ok: true,
		result: null
	});
});

it('rejects negative values and combined percentages >= 100%', () => {
	expect(evaluateCostPricing({ cost: -1 }).ok).toBe(false);
	expect(evaluateCostPricing({ shipping: -5 }).ok).toBe(false);
	expect(evaluateCostPricing({ cost: 100, feePct: 100 }).ok).toBe(false);
	expect(evaluateCostPricing({ cost: 100, feePct: 60, marginPct: 40 }).ok).toBe(false);
	expect(evaluateCostPricing({ cost: 100, feePct: 70, marginPct: 35 }).ok).toBe(false);
});

it('calculates break-even floor, target-margin price and profit without median', () => {
	const out = evaluateCostPricing({ cost: 80, shipping: 20, feePct: 10, marginPct: 20 });
	expect(out.ok).toBe(true);
	if (!out.ok || !out.result) return;

	expect(out.result.totalCost).toBe(100);
	expect(out.result.floor).toBe(111.12);
	expect(out.result.targetPrice).toBe(142.86);
	expect(out.result.recommended).toBe(142.86);
	expect(out.result.recommendationBasis).toBe('target');
	expect(out.result.atRecommended.feeAmount).toBe(14.29);
	expect(out.result.atRecommended.profit).toBe(28.57);
	expect(out.result.atRecommended.belowFloor).toBe(false);
});

it('uses comparable median when it exceeds target price and flags median below floor', () => {
	const above = evaluateCostPricing({
		cost: 100,
		feePct: 10,
		marginPct: 20,
		median: 180,
		price: 110
	});
	expect(above.ok).toBe(true);
	if (!above.ok || !above.result) return;

	expect(above.result.recommended).toBe(180);
	expect(above.result.recommendationBasis).toBe('median');
	expect(above.result.medianBelowFloor).toBe(false);
	expect(above.result.atRecommended.profit).toBe(62);
	expect(above.result.atCurrent?.belowFloor).toBe(true);
	expect(above.result.atCurrent?.profit).toBe(-1);
	expect(above.result.atCurrent?.vsMedian).toBe(-70);

	const below = evaluateCostPricing({ cost: 100, feePct: 10, marginPct: 20, median: 100 });
	expect(below.ok).toBe(true);
	if (!below.ok || !below.result) return;

	expect(below.result.medianBelowFloor).toBe(true);
	expect(below.result.recommended).toBe(142.86);
	expect(below.result.recommendationBasis).toBe('target');
});

it('handles zero fee and zero margin with exact paise floor', () => {
	const out = evaluateCostPricing({ cost: 250.5, shipping: 49.5 });
	expect(out.ok).toBe(true);
	if (!out.ok || !out.result) return;

	expect(out.result.floor).toBe(300);
	expect(out.result.targetPrice).toBe(300);
	expect(out.result.atRecommended.profit).toBe(0);
});
