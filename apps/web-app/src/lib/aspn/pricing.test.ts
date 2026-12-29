import { expect, it } from 'vitest';
import { normalizeCompetitorOffers } from './competitors';
import { analyzeProductPricing } from './pricing';

it('recommends price drop, suggested margin, and target manufacturing cost for increase_sales', () => {
	const offers = normalizeCompetitorOffers([
		{ name: 'Valve A', price: 750, source: 'Amazon' },
		{ name: 'Valve B', price: 800, source: 'Flipkart' },
		{ name: 'Valve C', price: 850, source: 'IndiaMART' }
	]);
	const out = analyzeProductPricing({
		name: 'Brass Valve',
		objective: 'increase_sales',
		manufacturingPrice: 450,
		targetMarginPct: 35,
		feePct: 10,
		offers
	});

	expect(out.breakEvenFloor).toBe(500);
	expect(out.targetPrice).toBe(818.19);
	expect(out.competitive?.median).toBe(800);
	expect(out.recommendedPrice).toBe(800);
	expect(out.priceDropAmount).toBe(18.19);
	expect(out.feasible).toBe(true);
	expect(out.suggestedMarginPct).toBe(33.75);
	// At INR 800 with 10% fee + 35% margin -> max manufacturing cost = 800 * 0.55 = 440
	expect(out.recommendedManufacturingPrice).toBe(440);
});

it('supports sell_competitor objective and 5% sales boost test when already competitive', () => {
	const offers = normalizeCompetitorOffers([
		{ name: 'Fan A', price: 900, source: 'Amazon' },
		{ name: 'Fan B', price: 1000, source: 'Flipkart' },
		{ name: 'Fan C', price: 1100, source: 'Amazon' }
	]);
	const compete = analyzeProductPricing({
		name: 'Axial Fan',
		objective: 'sell_competitor',
		manufacturingPrice: 500,
		targetMarginPct: 30,
		feePct: 10,
		currentPrice: 950,
		offers
	});
	expect(compete.recommendedPrice).toBe(1000);
	expect(compete.recommendedManufacturingPrice).toBe(600);

	const boost = analyzeProductPricing({
		name: 'Axial Fan',
		objective: 'increase_sales',
		manufacturingPrice: 500,
		targetMarginPct: 30,
		feePct: 10,
		currentPrice: 950,
		offers
	});
	expect(boost.recommendedPrice).toBe(902.5);
	expect(boost.priceDropPct).toBe(5);
	expect(boost.recommendedManufacturingPrice).toBe(541.5);
});

it('caps price drop at minimum viable price when market median breaches floor', () => {
	const offers = normalizeCompetitorOffers([
		{ name: 'Cheap A', price: 400, source: 'Amazon' },
		{ name: 'Cheap B', price: 420, source: 'Flipkart' },
		{ name: 'Cheap C', price: 440, source: 'Meesho' }
	]);
	const out = analyzeProductPricing({
		name: 'Copper HX',
		manufacturingPrice: 500,
		targetMarginPct: 20,
		feePct: 10,
		offers
	});

	expect(out.feasible).toBe(false);
	expect(out.recommendedPrice).toBe(out.minViablePrice);
	expect(out.note).toContain('below minimum viable floor');
});
