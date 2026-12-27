import { expect, it } from 'vitest';
import { normalizeCompetitorOffers } from './competitors';
import { extractTextFromPdfBytes } from './ingestion';
import { analyzeProductPricing } from './pricing';
import { buildAnalysisCsv, buildAnalysisPdf } from './reports';

it('exports formula-safe CSV and complete PDF 1.4 report with goal, margin and target mfg cost', () => {
	const offers = normalizeCompetitorOffers([
		{ name: 'Fan A', price: 1100, source: 'Amazon' },
		{ name: 'Fan B', price: 1200, source: 'Flipkart' },
		{ name: 'Fan C', price: 1300, source: 'IndiaMART' }
	]);
	const item = analyzeProductPricing({
		name: '=CMD("Axial Fan")',
		image: 'fan.png',
		objective: 'sell_competitor',
		manufacturingPrice: 700,
		targetMarginPct: 30,
		feePct: 10,
		offers
	});

	const csv = buildAnalysisCsv([item]);
	const [header, row] = csv.trim().split('\n');
	expect(header).toContain('objective,manufacturing_price_inr');
	expect(header).toContain('recommended_manufacturing_price_inr');
	expect(row).toContain('"\'=CMD(""Axial Fan"")"');
	expect(row).toContain('sell_competitor');
	expect(row).toContain('Amazon (1100.00); Flipkart (1200.00); IndiaMART (1300.00)');

	const pdfBytes = buildAnalysisPdf([item], '2026-12-26T23:00:00Z');
	const head = new TextDecoder('latin1').decode(pdfBytes.subarray(0, 8));
	const tail = new TextDecoder('latin1').decode(pdfBytes.subarray(pdfBytes.length - 10));
	expect(head).toBe('%PDF-1.4');
	expect(tail).toContain('%%EOF');

	const extracted = extractTextFromPdfBytes(pdfBytes);
	expect(extracted).toContain('ZENRES ASPN - Product Analysis Report');
	expect(extracted).toContain('Goal: Compete / Sell competitor product');
	expect(extracted).toContain('Image: fan.png');
	expect(extracted).toContain('Sources: Amazon: INR 1100.00, Flipkart: INR 1200.00, IndiaMART: INR 1300.00');
	expect(extracted).toContain('Target Mfg Cost to Keep:');
});
