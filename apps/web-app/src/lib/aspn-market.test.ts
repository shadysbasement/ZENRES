import { expect, it } from 'vitest';
import { parseMarket } from './aspn-market';

it('extracts INR Product offers including @graph and ItemList nesting', () => {
	const html = `
		<html>
		<head>
			<script type="application/ld+json">
			{
				"@context": "https://schema.org",
				"@graph": [
					{
						"@type": "Product",
						"name": "Copper Heat Exchanger",
						"url": "https://example.in/p/copper-hx",
						"offers": {
							"@type": "Offer",
							"priceCurrency": "INR",
							"price": "12,499.50"
						}
					},
					{
						"@type": "ItemList",
						"itemListElement": [
							{
								"@type": "ListItem",
								"item": {
									"@type": ["https://schema.org/Product"],
									"name": "Axial Fan Assembly",
									"offers": {
										"@type": "AggregateOffer",
										"priceCurrency": "inr",
										"lowPrice": 4200,
										"url": "https://example.in/p/axial-fan"
									}
								}
							}
						]
					}
				]
			}
			</script>
		</head>
		</html>
	`;

	expect(parseMarket(html)).toEqual([
		{ name: 'Copper Heat Exchanger', price: 12499.5, url: 'https://example.in/p/copper-hx' },
		{ name: 'Axial Fan Assembly', price: 4200, url: 'https://example.in/p/axial-fan' }
	]);
});

it('filters non-INR and invalid prices, defaults missing url to empty, and deduplicates urls', () => {
	const html = `
		<script type='application/ld+json'>
		[
			{
				"@type": "Product",
				"name": "Valve A",
				"url": "https://example.in/p/valve",
				"offers": { "priceCurrency": "INR", "price": 999 }
			},
			{
				"@type": "Product",
				"name": "Valve A Duplicate",
				"url": "https://example.in/p/valve",
				"offers": { "priceCurrency": "INR", "price": 1099 }
			},
			{
				"@type": "Product",
				"name": "Export Unit",
				"offers": { "priceCurrency": "USD", "price": 120, "url": "https://example.com/usd" }
			},
			{
				"@type": "Product",
				"name": "Zero Price",
				"offers": { "priceCurrency": "INR", "price": 0 }
			},
			{
				"@type": "Product",
				"name": "No URL Product One",
				"offers": { "priceCurrency": "INR", "price": "₹1,500" }
			},
			{
				"@type": "Product",
				"name": "No URL Product Two",
				"offers": { "priceCurrency": "INR", "price": 2100 }
			}
		]
		</script>
	`;

	expect(parseMarket(html)).toEqual([
		{ name: 'Valve A', price: 999, url: 'https://example.in/p/valve' },
		{ name: 'No URL Product One', price: 1500, url: '' },
		{ name: 'No URL Product Two', price: 2100, url: '' }
	]);
});

it('ignores malformed JSON-LD and never executes regular scripts', () => {
	const html = `
		<script>throw new Error("must not run")</script>
		<script type="application/ld+json">{ invalid json</script>
		<script type="application/ld+json; charset=utf-8">
			{"@type":"Product","name":"Filter Coil","offers":{"priceCurrency":"INR","price":3500}}
		</script>
	`;

	expect(parseMarket(html)).toEqual([{ name: 'Filter Coil', price: 3500, url: '' }]);
});
