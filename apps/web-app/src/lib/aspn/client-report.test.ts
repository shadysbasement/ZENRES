import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { clientReport, comparisonReport } from './client-report';
import { addOffer, analyze, createReview } from './review';

const extractPdfText = (bytes: Uint8Array) =>
	execFileSync('pdftotext', ['-', '-'], { input: Buffer.from(bytes), encoding: 'utf8' });

const TINY_JPEG_DATA_URL =
	'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

describe('clientReport & comparisonReport', () => {
	it('generates a clean, single-style PDF without duplicate prepended pages for USD and INR products', async () => {
		let usdRow = createReview({
			row: 1,
			currency: 'USD',
			name: 'Office Table',
			sku: 'OT-100',
			manufacturingPrice: 120,
			profitMarginPct: 35,
			feePct: 5,
			image: TINY_JPEG_DATA_URL
		});
		usdRow.checkedAt = '2026-12-27T00:00:00Z';
		usdRow.evidence = 'Google Shopping USD';
		usdRow.fx = {
			rate: 85.5,
			date: '2026-12-26',
			fetchedAt: '2026-12-27T00:00:00Z'
		};
		usdRow = addOffer(usdRow, {
			name: 'Ergonomic Office Desk',
			price: 165,
			currency: 'USD',
			source: 'Wayfair',
			url: 'https://www.wayfair.com/furniture/pdp/ergonomic-office-desk-12345.html'
		});
		usdRow = addOffer(usdRow, {
			name: 'Modern Wooden Work Table',
			price: 180,
			currency: 'USD',
			source: 'IKEA',
			url: 'https://www.ikea.com/us/en/p/modern-wooden-work-table-999/'
		});

		let inrRow = createReview({
			row: 2,
			currency: 'INR',
			name: 'Handcrafted Ceramic Mug',
			sku: 'CM-22',
			manufacturingPrice: 180,
			profitMarginPct: 40,
			feePct: 8,
			currentPrice: 360,
			image: 'mug-photo.jpg'
		});
		inrRow.checkedAt = '2026-12-27T00:00:00Z';
		inrRow.evidence = 'Google Shopping INR';
		inrRow = addOffer(inrRow, {
			name: 'Artisan Stoneware Coffee Mug',
			price: 320,
			currency: 'INR',
			source: 'Amazon',
			url: 'https://www.amazon.in/dp/B000EXAMPLE'
		});

		const usdAnalysis = analyze(usdRow, 'sell_competitor');
		const inrAnalysis = analyze(inrRow, 'increase_sales');

		const fullBytes = await clientReport([
			{ row: usdRow, analysis: usdAnalysis, cost: 110, price: 155 },
			{ row: inrRow, analysis: inrAnalysis, cost: 175, price: 325 }
		]);
		const loadedFull = await PDFDocument.load(fullBytes);
		// Should have one pricing page and one source page per product
		expect(loadedFull.getPageCount()).toBe(4);

		const textFull = extractPdfText(fullBytes);
		expect(textFull).not.toContain('https://');
		const urls=execFileSync('pdfinfo',['-url','-'],{input:Buffer.from(fullBytes),encoding:'utf8'});
		expect(urls).toContain('https://www.amazon.in/dp/B000EXAMPLE');
		expect(textFull).toContain('BREAK-EVEN');
		expect(textFull).toContain('FINAL CLIENT FIGURES');
		expect(textFull).toContain('PRODUCT ANALYSIS');
		expect(textFull).toContain('Office Table');
		expect(textFull).toContain('Handcrafted Ceramic Mug');
		expect(textFull).toContain('Compete on price');
		expect(textFull).toContain('Increase existing product sales');
		expect(textFull).toContain('Wayfair');
		expect(textFull).toContain('IKEA');
		expect(textFull).toContain('Amazon');
		expect(textFull).toContain('USD 120.00');
		expect(textFull).toContain('INR 180.00');

		const compBytes = await comparisonReport([usdRow, inrRow]);
		const loadedComp = await PDFDocument.load(compBytes);
		expect(loadedComp.getPageCount()).toBe(2);
		const textComp = extractPdfText(compBytes);
		expect(textComp).toContain('MARKET COMPARISON');
		expect(textComp).toContain('Office Table');
		expect(textComp).toContain('Handcrafted Ceramic Mug');
	});
});

it('keeps source rows on continuation pages and handles missing comparisons',async()=>{
 let row=createReview({row:3,name:'Industrial pump '+ 'M'.repeat(90),manufacturingPrice:420,profitMarginPct:25,feePct:6,image:'pump.png'});
 row.checkedAt='2026-12-27T00:00:00Z';
 row.evidence='No reliable matches';
 const empty=extractPdfText(await comparisonReport([row]));
 expect(empty).toContain('No offers available');
 expect(empty).not.toContain('Final client figures');
 for(let i=0;i<28;i++)row=addOffer(row,{name:'Stainless steel pump with variable speed controller '+i,source:'Seller '+i,price:700+i,url:'https://example.com/item/'+i+'?ref='+'a'.repeat(350)});
 const bytes=await comparisonReport([row]);
 const text=extractPdfText(bytes);
 expect(text).toContain('CONTINUED');
 expect(text).toContain('Seller 27');
 expect(text).not.toContain('https://');
 const urls=execFileSync('pdfinfo',['-url','-'],{input:Buffer.from(bytes),encoding:'utf8'});
 expect(urls.match(/https:\/\/example.com/g)).toHaveLength(28);
});

it('prints corrected price protection, cost reduction and final expenses independently',async()=>{
 const row=addOffer(createReview({row:1,name:'Finance example',image:'',manufacturingPrice:500,
  currentPrice:800,feePct:15,profitMarginPct:20}),{name:'Table',source:'Amazon',price:700});
 const analysis=analyze(row,'sell_competitor');
 const text=extractPdfText(await clientReport([{row,analysis,cost:480,expenses:20,price:700.1}]));
 for(const expected of ['INR 588.23','INR 769.23','INR 625.00','INR 45.00','(9%)','INR 105.02','INR 95.08','13.58%'])
  expect(text).toContain(expected);
});
