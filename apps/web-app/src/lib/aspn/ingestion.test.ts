import { expect, it } from 'vitest';
import {
	extractTextFromPdfBytes,
	isValidImageRef,
	parseIngestionCsv,
	parseIngestionPdfText
} from './ingestion';

it('parses valid CSV batches including quoted commas, rupee formatting, and optional fields', () => {
	const csv = `\uFEFFproduct_name,manufacturing_price,profit_margin,image,fee_pct,sku
"Copper Valve, 1/2""",₹450.50,25%,https://example.in/valve.jpg,10,VLV-01
Axial Fan,"1,200",20,fan.png,,FAN-02`;

	const res = parseIngestionCsv(csv);
	expect(res.errors).toEqual([]);
	expect(res.products).toEqual([
		{
			currency:'INR',row: 2,
			name: 'Copper Valve, 1/2"',
			manufacturingPrice: 450.5,
			profitMarginPct: 25,
			feePct: 10,
			image: 'https://example.in/valve.jpg',
			sku: 'VLV-01'
		},
		{
			currency:'INR',row: 3,
			name: 'Axial Fan',
			manufacturingPrice: 1200,
			profitMarginPct: 20,
			feePct: 0,
			image: 'fan.png',
			sku: 'FAN-02'
		}
	]);
});

it('rejects missing headers, javascript: images, negative costs, and margin+fee>=100', () => {
	expect(parseIngestionCsv('title,cost\nA,100').errors).toHaveLength(1);

	const bad = `name,manufacturing_price,profit_margin,fee,image
Bad Image,100,20,5,javascript:alert(1)
Bad Cost,-50,20,5,a.png
Bad Margin,100,80,20,a.png`;

	const res = parseIngestionCsv(bad);
	expect(res.products).toEqual([]);
	expect(res.errors).toHaveLength(3);
	expect(isValidImageRef('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
	expect(isValidImageRef('javascript:alert(1)')).toBe(false);
});

it('parses extracted PDF key-value blocks and uncompressed PDF streams', () => {
	const text = `Product: Copper Coil
Manufacturing Price: ₹800
Profit Margin: 30%
Image: coil.webp

Product: Brass Fitting
Manufacturing Price: 120
Profit Margin: 15
Image: https://cdn.example.in/brass.jpg`;

	const parsed = parseIngestionPdfText(text);
	expect(parsed.errors).toEqual([]);
	expect(parsed.products).toHaveLength(2);
	expect(parsed.products[0].name).toBe('Copper Coil');
	expect(parsed.products[1].manufacturingPrice).toBe(120);

	const rawPdf = new TextEncoder().encode('BT (Product: Filter\\n) Tj (Manufacturing Price: 200) Tj ET');
	expect(extractTextFromPdfBytes(rawPdf)).toContain('Product: Filter');

	const stacked = parseIngestionPdfText(
		'Product:\nOffice Table\nManufacturing Price:\n₹1,200\nProfit Margin:\n35%\nImage:\nOffice-table_.jpeg'
	);
	expect(stacked.errors).toEqual([]);
	expect(stacked.products[0].name).toBe('Office Table');
	expect(stacked.products[0].manufacturingPrice).toBe(1200);

	const usd = parseIngestionPdfText(
		'Product: Office Table\nManufacturing Price: $120.00\nAdditional Expenses: $15.50\nProfit Margin: 35%\nImage: Office-table_.jpeg'
	);
	expect(usd.products[0]).toMatchObject({currency:"USD", manufacturingPrice:120, additionalExpenses:15.5});
});

it('parses additional_expenses in CSV/PDF, defaults empty to 0, and rejects negative/malformed/mixed currency', () => {
	const csv = `name,cost,additional_expenses,margin,image,currency
Table A,₹100,₹25.50,20,a.png,INR
Table B,₹100,,20,b.png,INR
Bad Neg,100,-5,20,c.png,INR
Bad Text,100,abc,20,d.png,INR
Bad Mix,₹100,$10,20,e.png,`;

	const res = parseIngestionCsv(csv);
	expect(res.products).toHaveLength(2);
	expect(res.products[0].additionalExpenses).toBe(25.5);
	expect(res.products[1].additionalExpenses).toBe(0);
	expect(res.errors).toHaveLength(3);

	const badPdf = parseIngestionPdfText(
		'Product: Bad\nManufacturing Price: $100\nAdditional Expenses: ₹10\nProfit Margin: 20%'
	);
	expect(badPdf.products).toEqual([]);
	expect(badPdf.errors).toHaveLength(1);
});

it('accepts current price and fee labels and rejects malformed expense grouping',()=>{
 const input=parseIngestionCsv('name,cost,margin,image,additional_expenses,current_price,platform_fee_pct\nA,480,20,a.jpg,20,800,15\nB,480,20,b.jpg,"2,0",800,15');
 expect(input.products).toHaveLength(1);
 expect(input.products[0]).toMatchObject({additionalExpenses:20,currentPrice:800,feePct:15});
 expect(input.errors).toHaveLength(1);
});
