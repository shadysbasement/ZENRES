import { expect, it } from 'vitest';
import { normalizeCompetitorOffers, normalizeSource, summarizeBySource } from './competitors';

it('normalizes named marketplace sources from labels and URLs', () => {
	expect(normalizeSource('', 'https://www.amazon.in/dp/B001').source).toBe('Amazon');
	expect(normalizeSource('Flipkart', '').source).toBe('Flipkart');
	expect(normalizeSource('Meesho Seller', 'https://meesho.com/p/1').source).toBe('Meesho');
	expect(normalizeSource('Local Hardware', '').source).toBe('Other');
});

it('filters non-INR/invalid prices, deduplicates, sorts, and summarizes by source', () => {
	const offers = normalizeCompetitorOffers([
		{ name: 'Valve Pro', price: 900, currency: 'INR', source: 'Flipkart', url: 'https://flipkart.com/1' },
		{ name: 'Valve Pro', price: 900, currency: 'INR', source: 'Flipkart', url: 'https://flipkart.com/1' },
		{ name: 'Valve Pro', price: 850, currency: 'INR', url: 'https://www.amazon.in/dp/1' },
		{ name: 'Valve Pro', price: 950, currency: 'INR', source: 'Amazon', url: 'https://www.amazon.in/dp/2' },
		{ name: 'Valve Export', price: 25, currency: 'USD', source: 'Amazon' },
		{ name: 'Zero', price: 0, currency: 'INR', source: 'Amazon' }
	]);

	expect(offers).toHaveLength(3);
	expect(offers.map((o) => [o.source, o.price])).toEqual([
		['Amazon', 850],
		['Flipkart', 900],
		['Amazon', 950]
	]);

	expect(summarizeBySource(offers)).toEqual([
		{ source: 'Amazon', count: 2, minPrice: 850, medianPrice: 900, maxPrice: 950 },
		{ source: 'Flipkart', count: 1, minPrice: 900, medianPrice: 900, maxPrice: 900 }
	]);
});
