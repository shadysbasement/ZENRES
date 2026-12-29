import type {Currency} from './currency';
function denomination(raw:string):Currency|undefined{
 if(/^(?:US\$|\$|USD)/i.test(raw.trim()))return 'USD';
 if(/^(?:₹|rs\.?|inr)/i.test(raw.trim()))return 'INR';
}
export interface IngestedProduct {
	currency?: Currency;
	row: number;
	name: string;
	manufacturingPrice: number;
	additionalExpenses?: number;
	profitMarginPct: number;
	feePct: number;
	image: string;
	sku?: string;
	currentPrice?: number;
}

export interface IngestionError {
	row: number;
	reason: string;
}

export interface IngestionResult {
	products: IngestedProduct[];
	errors: IngestionError[];
}

const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|gif|bmp|svg)(?:\?.*)?$/i;

function parseMoney(raw: string): number | null {
	const amount = raw.trim().replace(/^(?:₹|rs\.?|inr|US\$|\$|USD)\s*/i, '');
	if (amount.includes(',') && !/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(amount)) return null;
	const cleaned = amount.replace(/,/g, '');
	if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
	const value = Number(cleaned);
	return Number.isFinite(value) && value >= 0 && value <= 999_999_999 ? value : null;
}

function parsePercent(raw: string): number | null {
	const cleaned = raw.trim().replace(/%$/, '').trim();
	if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
	const value = Number(cleaned);
	return Number.isFinite(value) && value >= 0 && value < 100 ? value : null;
}

export function isValidImageRef(raw: string): boolean {
	const trimmed = raw.trim();
	if (!trimmed || trimmed.length > 500_000) return false;
	if (/^(?:javascript|vbscript|file):/i.test(trimmed)) return false;
	if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
		return true;
	}
	if (/^https?:\/\/\S+$/i.test(trimmed)) return true;
	return !/[\r\n<>]/.test(trimmed) && IMAGE_EXT_RE.test(trimmed);
}

function parseCsvRows(input: string): string[][] {
	const text = input.replace(/^\uFEFF/, '');
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let inQuotes = false;

	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		if (inQuotes) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i += 1;
				} else {
					inQuotes = false;
				}
			} else {
				field += ch;
			}
			continue;
		}
		if (ch === '"') {
			inQuotes = true;
		} else if (ch === ',') {
			row.push(field.trim());
			field = '';
		} else if (ch === '\r' || ch === '\n') {
			if (ch === '\r' && text[i + 1] === '\n') i += 1;
			row.push(field.trim());
			if (row.some((cell) => cell.length > 0)) rows.push(row);
			row = [];
			field = '';
		} else {
			field += ch;
		}
	}
	row.push(field.trim());
	if (row.some((cell) => cell.length > 0)) rows.push(row);
	return rows;
}

function findColumn(headers: string[], aliases: string[]): number {
	return headers.findIndex((h) => aliases.includes(h));
}

function validateRecord(
	rowNum: number,
	raw: {
		name: string;
		cost: string;
		expenses?: string;
		currency?: string;
		margin: string;
		image: string;
		fee?: string;
		sku?: string;
		price?: string;
	}, allowMissingImage=false
): { product?: IngestedProduct; error?: IngestionError } {
	const name = raw.name.replace(/\s+/g, ' ').trim();
	if (!name || name.length > 120) {
		return { error: { row: rowNum, reason: 'Product name must be 1–120 characters.' } };
	}
	const declared=raw.currency?.trim().toUpperCase();
	if(declared && declared!=='INR' && declared!=='USD')
		return {error:{row:rowNum,reason:'Currency must be INR or USD.'}};
	const codes=[declared,denomination(raw.cost),denomination(raw.expenses??''),denomination(raw.price??'')].filter(Boolean);
	if(new Set(codes).size>1)return {error:{row:rowNum,reason:'Use one currency for cost, expenses, and selling price per product.'}};
	const currency=(codes[0]||'INR') as Currency;
	const manufacturingPrice=parseMoney(raw.cost);
	if(manufacturingPrice===null)return {error:{row:rowNum,reason:'Invalid manufacturing price. Use USD ($) or INR (₹).'}};
	let additionalExpenses: number | undefined;
	if (raw.expenses !== undefined) {
		if (raw.expenses.trim() === '') {
			additionalExpenses = 0;
		} else {
			const parsedExpenses = parseMoney(raw.expenses);
			if (parsedExpenses === null) {
				return { error: { row: rowNum, reason: 'Invalid additional expenses. Use USD ($) or INR (₹).' } };
			}
			additionalExpenses = parsedExpenses;
		}
	}
	const profitMarginPct = parsePercent(raw.margin);
	if (profitMarginPct === null) {
		return { error: { row: rowNum, reason: `Invalid profit margin % for "${name}".` } };
	}
	let feePct = 0;
	if (raw.fee !== undefined && raw.fee.trim() !== '') {
		const parsedFee = parsePercent(raw.fee);
		if (parsedFee === null) {
			return { error: { row: rowNum, reason: `Invalid fee % for "${name}".` } };
		}
		feePct = parsedFee;
	}
	if (profitMarginPct + feePct >= 100) {
		return {
			error: { row: rowNum, reason: `Margin % + fee % must be below 100% for "${name}".` }
		};
	}
	if (!(allowMissingImage && !raw.image) && !isValidImageRef(raw.image)) {
		return { error: { row: rowNum, reason: `Invalid or missing product image for "${name}".` } };
	}
	let currentPrice: number | undefined;
	if (raw.price !== undefined && raw.price.trim() !== '') {
		const parsedPrice = parseMoney(raw.price);
		if (parsedPrice === null || parsedPrice <= 0) {
			return { error: { row: rowNum, reason: `Invalid selling price for "${name}".` } };
		}
		currentPrice = parsedPrice;
	}

	const product: IngestedProduct = {
		row: rowNum,
		currency,
		name,
		manufacturingPrice,
		profitMarginPct,
		feePct,
		image: raw.image.trim()
	};
	if (additionalExpenses !== undefined) product.additionalExpenses = additionalExpenses;
	if (raw.sku?.trim()) product.sku = raw.sku.trim().slice(0, 64);
	if (currentPrice !== undefined) product.currentPrice = currentPrice;
	return { product };
}

/**
 * Parses and validates client CSV product batches containing name, manufacturing price,
 * profit margin %, and product image reference.
 */
export function parseIngestionCsv(csv: string): IngestionResult {
	const table = parseCsvRows(csv);
	if (table.length < 2) {
		return {
			products: [],
			errors: [{ row: 1, reason: 'CSV must include a header row and at least one product row.' }]
		};
	}

	const headers = table[0].map((h) => h.toLowerCase().replace(/[\s-]+/g, '_'));
	const idxName = findColumn(headers, ['name', 'product_name', 'product', 'title']);
	const idxCurrency=findColumn(headers,['currency','currency_code']);
	const idxCost = findColumn(headers, [
		'manufacturing_price',
		'mfg_price',
		'cost',
		'unit_cost',
		'manufacturing_cost'
	]);
	const idxExpenses = findColumn(headers, [
		'additional_expenses',
		'additional_expense',
		'extra_expenses',
		'extra_cost',
		'other_expenses',
		'expenses'
	]);
	const idxMargin = findColumn(headers, [
		'profit_margin',
		'margin',
		'margin_pct',
		'profit_margin_pct',
		'target_margin'
	]);
	const idxImage = findColumn(headers, ['image', 'image_url', 'photo', 'img']);
	const idxFee = findColumn(headers, ['fee', 'fee_pct', 'platform_fee', 'platform_fee_pct']);
	const idxSku = findColumn(headers, ['sku', 'product_id', 'code']);
	const idxPrice = findColumn(headers, ['current_selling_price', 'current_price', 'selling_price', 'price', 'listed_price']);

	if (idxName < 0 || idxCost < 0 || idxMargin < 0 || idxImage < 0) {
		return {
			products: [],
			errors: [
				{
					row: 1,
					reason:
						'Missing required columns: product_name, manufacturing_price, profit_margin, image.'
				}
			]
		};
	}

	const products: IngestedProduct[] = [];
	const errors: IngestionError[] = [];

	for (let i = 1; i < table.length; i += 1) {
		const row = table[i];
		const outcome = validateRecord(i + 1, {
			name: row[idxName] ?? '',
			currency: row[idxCurrency],
			cost: row[idxCost] ?? '',
			expenses: idxExpenses >= 0 ? row[idxExpenses] : undefined,
			margin: row[idxMargin] ?? '',
			image: row[idxImage] ?? '',
			fee: idxFee >= 0 ? row[idxFee] : undefined,
			sku: idxSku >= 0 ? row[idxSku] : undefined,
			price: idxPrice >= 0 ? row[idxPrice] : undefined
		});
		if (outcome.product) products.push(outcome.product);
		if (outcome.error) errors.push(outcome.error);
	}

	return { products, errors };
}

/**
 * Extracts text literals from simple uncompressed PDF content streams offline.
 */
export function extractTextFromPdfBytes(bytes: Uint8Array): string {
	const latin = new TextDecoder('latin1').decode(bytes);
	const chunks: string[] = [];
	const re = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
	let match: RegExpExecArray | null;
	while ((match = re.exec(latin)) !== null) {
		const unescaped = match[1]
			.replace(/\\n/g, '\n')
			.replace(/\\r/g, '\r')
			.replace(/\\t/g, '\t')
			.replace(/\\([()\\])/g, '$1');
		chunks.push(unescaped);
	}
	return chunks.join('\n');
}

/**
 * Parses client product entries from extracted PDF text (key-value blocks or CSV lines).
 */
export function parseIngestionPdfText(text: string): IngestionResult {
	const trimmed = text.trim();
	if (!trimmed) {
		return {
			products: [],
			errors: [{ row: 1, reason: 'No readable text found in PDF.' }]
		};
	}

	// If the PDF text itself is comma-separated with headers, reuse CSV parser.
	const firstLine = trimmed.split(/\r?\n/)[0].toLowerCase();
	if (firstLine.includes(',') && /name|product/.test(firstLine) && /price|cost/.test(firstLine)) {
		return parseIngestionCsv(trimmed);
	}

	const blocks = trimmed.split(/\r?\n\s*(?:---+\s*\r?\n|\r?\n)+/);
	const parseBlock = (block: string, idx: number): { product?: IngestedProduct; error?: IngestionError } | null => {
		const fields: Record<string, string> = {};
		const blockLines = block.split(/\r?\n/);
		for (let i = 0; i < blockLines.length; i += 1) {
			const line = blockLines[i];
			const sep = line.indexOf(':');
			if (sep <= 0) continue;
			const key = line.slice(0, sep).trim().toLowerCase().replace(/[\s-]+/g, '_');
			let val = line.slice(sep + 1).trim();
			if (!val) {
				for (let j = i + 1; j < blockLines.length; j += 1) {
					const nextLine = blockLines[j].trim();
					if (!nextLine) continue;
					if (!/^[a-z0-9 _-]+:\s*/i.test(nextLine)) {
						val = nextLine;
						i = j;
					}
					break;
				}
			}
			if (key && val && !fields[key]) fields[key] = val;
		}
		const name = fields.product_name ?? fields.product ?? fields.name ?? fields.title ?? fields.item ?? '';
		const cost =
			fields.manufacturing_price ??
			fields.manufacturing_cost ??
			fields.mfg_price ??
			fields.cost_price ??
			fields.cost ??
			fields.unit_cost ??
			'';
		const margin =
			fields.profit_margin ??
			fields.profit_margin_pct ??
			fields.target_profit_margin ??
			fields.margin ??
			fields.margin_pct ??
			fields.target_margin ??
			'';
		const image = fields.image ?? fields.image_url ?? fields.photo ?? fields.img ?? '';
		if (!name && !cost && !margin && !image) return null;

		return validateRecord(idx + 1, {
			name,
			cost,
			expenses:
				fields.additional_expenses ??
				fields.additional_expense ??
				fields.extra_expenses ??
				fields.extra_cost ??
				fields.other_expenses ??
				fields.expenses,
			currency: fields.currency ?? fields.currency_code,
			margin,
			image,
			fee: fields.fee ?? fields.fee_pct ?? fields.platform_fee ?? fields.platform_fee_pct,
			sku: fields.sku ?? fields.product_id ?? fields.code,
			price: fields.current_selling_price ?? fields.current_price ?? fields.selling_price ?? fields.price ?? fields.listed_price
		}, true);
	};

	const products: IngestedProduct[] = [];
	const errors: IngestionError[] = [];

	blocks.forEach((block, idx) => {
		const outcome = parseBlock(block, idx);
		if (!outcome) return;
		if (outcome.product) products.push(outcome.product);
		if (outcome.error) errors.push(outcome.error);
	});

	if (!products.length && blocks.length > 1) {
		const whole = parseBlock(trimmed, 0);
		if (whole?.product) {
			return { products: [whole.product], errors: [] };
		}
	}

	if (!products.length && !errors.length) {
		errors.push({
			row: 1,
			reason:
				'Could not find Product, Manufacturing Price, Profit Margin, and Image fields in PDF text.'
		});
	}
	return { products, errors };
}
