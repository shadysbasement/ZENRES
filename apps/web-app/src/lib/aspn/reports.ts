import type { ProductPricingAnalysis } from './pricing';

function csvCell(value: string | number | null | undefined): string {
	if (value === null || value === undefined) return '';
	let text = String(value);
	if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
		text = `'${text}`;
	}
	if (/[",\r\n]/.test(text)) {
		return `"${text.replaceAll('"', '""')}"`;
	}
	return text;
}

const REPORT_HEADER = [
	'product_name',
	'image',
	'objective',
	'manufacturing_price_inr',
	'target_margin_pct',
	'fee_pct',
	'break_even_floor_inr',
	'current_price_inr',
	'competitive_low_inr',
	'competitive_median_inr',
	'competitive_high_inr',
	'sources',
	'recommended_price_inr',
	'price_drop_inr',
	'price_drop_pct',
	'suggested_margin_pct',
	'recommended_manufacturing_price_inr',
	'feasible',
	'note'
];

export function buildAnalysisCsv(items: ProductPricingAnalysis[]): string {
	const multi=items.some(item=>item.currency==='USD');
	const lines = [multi?['currency',...REPORT_HEADER.map(h=>h.replace(/_inr$/,''))].join(','):REPORT_HEADER.join(',')];
	for (const item of items) {
		const sources = item.competitive
			? item.competitive.sources.map((s) => `${s.source} (${s.medianPrice.toFixed(2)})`).join('; ')
			: '';
		lines.push(
			[
				...(multi?[item.currency??'INR']:[]),
				csvCell(item.name),
				csvCell(item.image ?? ''),
				csvCell(item.objective),
				csvCell(item.manufacturingPrice.toFixed(2)),
				csvCell(item.targetMarginPct.toFixed(2)),
				csvCell(item.feePct.toFixed(2)),
				csvCell(item.breakEvenFloor.toFixed(2)),
				csvCell(item.currentPrice.toFixed(2)),
				csvCell(item.competitive ? item.competitive.low.toFixed(2) : ''),
				csvCell(item.competitive ? item.competitive.median.toFixed(2) : ''),
				csvCell(item.competitive ? item.competitive.high.toFixed(2) : ''),
				csvCell(sources),
				csvCell(item.recommendedPrice.toFixed(2)),
				csvCell(item.priceDropAmount.toFixed(2)),
				csvCell(item.priceDropPct.toFixed(2)),
				csvCell(item.suggestedMarginPct.toFixed(2)),
				csvCell(item.recommendedManufacturingPrice.toFixed(2)),
				csvCell(item.feasible ? 'yes' : 'no'),
				csvCell(item.note)
			].join(',')
		);
	}
	return lines.join('\n') + '\n';
}

function pdfSafeText(raw: string): string {
	return raw
		.replace(/₹/g, 'INR ')
		.replace(/[^\x20-\x7e]/g, '?')
		.replaceAll('\\', '\\\\')
		.replaceAll('(', '\\(')
		.replaceAll(')', '\\)');
}

function wrapLine(text: string, maxChars = 88): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	const lines: string[] = [];
	let current = '';
	for (const word of words) {
		const next = current ? `${current} ${word}` : word;
		if (next.length > maxChars && current) {
			lines.push(current);
			current = word;
		} else {
			current = next;
		}
	}
	if (current) lines.push(current);
	return lines.length ? lines : [''];
}

/**
 * Generates a complete, self-contained multi-page PDF 1.4 analysis report offline.
 */
export function buildAnalysisPdf(
	items: ProductPricingAnalysis[],
	generatedAt = new Date().toISOString()
): Uint8Array {
	const reportLines: { text: string; bold?: boolean }[] = [
		{ text: 'ZENRES ASPN - Product Analysis Report', bold: true },
		{ text: `Generated: ${generatedAt}` },
		{ text: `Products analyzed: ${items.length}` },
		{ text: '----------------------------------------------------------------------------------------' }
	];

	items.forEach((item, idx) => {
		const code=item.currency??'INR';
		const goalLabel =
			item.objective === 'sell_competitor'
				? 'Compete / Sell competitor product'
				: 'Increase existing product sales';
		reportLines.push({ text: `${idx + 1}. ${item.name}`, bold: true });
		if (item.image) {
			for (const line of wrapLine(`   Image: ${item.image}`)) {
				reportLines.push({ text: line });
			}
		}
		reportLines.push({ text: `   Goal: ${goalLabel}` });
		reportLines.push({
			text: `   Entered Mfg Cost: ${code} ${item.manufacturingPrice.toFixed(2)} | Target Margin: ${item.targetMarginPct.toFixed(1)}% | Fee: ${item.feePct.toFixed(1)}% | Floor: ${code} ${item.breakEvenFloor.toFixed(2)}`
		});
		if (item.competitive) {
			const src = item.competitive.sources
				.map((s) => `${s.source}: ${code} ${s.medianPrice.toFixed(2)}`)
				.join(', ');
			reportLines.push({
				text: `   Market Range: ${code} ${item.competitive.low.toFixed(2)} - ${item.competitive.high.toFixed(2)} (Median ${code} ${item.competitive.median.toFixed(2)})`
			});
			for (const line of wrapLine(`   Sources: ${src}`)) {
				reportLines.push({ text: line });
			}
		} else {
			reportLines.push({ text: '   Market Range: No competitor offers supplied' });
		}
		reportLines.push({
			text: `   Recommended Price: ${code} ${item.recommendedPrice.toFixed(2)} | Price Drop: ${code} ${item.priceDropAmount.toFixed(2)} (${item.priceDropPct.toFixed(1)}%)`
		});
		reportLines.push({
			text: `   Suggested Margin: ${item.suggestedMarginPct.toFixed(1)}% | Target Mfg Cost to Keep: ${code} ${item.recommendedManufacturingPrice.toFixed(2)}`
		});
		for (const line of wrapLine(`   Summary: ${item.note}`)) {
			reportLines.push({ text: line });
		}
		reportLines.push({ text: '' });
	});

	const linesPerPage = 48;
	const pages: { text: string; bold?: boolean }[][] = [];
	for (let i = 0; i < reportLines.length; i += linesPerPage) {
		pages.push(reportLines.slice(i, i + linesPerPage));
	}
	if (!pages.length) pages.push([{ text: 'ZENRES ASPN - Empty Report', bold: true }]);

	const objects: string[] = [];
	const pageObjNums: number[] = [];
	let nextObj = 5;

	for (const pageLines of pages) {
		const contentObjNum = nextObj++;
		const pageObjNum = nextObj++;
		pageObjNums.push(pageObjNum);

		const ops: string[] = ['BT', '48 790 Td'];
		pageLines.forEach((line, i) => {
			ops.push(line.bold ? '/F2 11 Tf' : '/F1 10 Tf');
			if (i > 0) ops.push('0 -15 Td');
			ops.push(`(${pdfSafeText(line.text)}) Tj`);
		});
		ops.push('ET');
		const stream = ops.join('\n');
		objects[contentObjNum] = `${contentObjNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
		objects[pageObjNum] = `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`;
	}

	objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
	objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`;
	objects[3] = '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';
	objects[4] = '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n';

	let pdf = '%PDF-1.4\n';
	const offsets: number[] = [0];
	for (let id = 1; id < nextObj; id += 1) {
		offsets[id] = pdf.length;
		pdf += objects[id];
	}
	const xrefOffset = pdf.length;
	pdf += `xref\n0 ${nextObj}\n0000000000 65535 f \n`;
	for (let id = 1; id < nextObj; id += 1) {
		pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
	}
	pdf += `trailer\n<< /Size ${nextObj} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

	return new TextEncoder().encode(pdf);
}
