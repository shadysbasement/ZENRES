import {convertPair,type Exchange} from './currency';
export type MarketplaceSource =
	| 'Amazon'
	| 'Flipkart'
	| 'Meesho'
	| 'IndiaMART'
	| 'JioMart'
	| 'Other';

export interface RawCompetitorOffer {
	name: string;
	price: number;
	currency?: string;
	source?: string;
	url?: string;
}

export interface CompetitorOffer {
	name: string;
	price: number;
	source: MarketplaceSource;
	sourceLabel: string;
	url: string;
}

export interface SourceSummary {
	source: MarketplaceSource;
	count: number;
	minPrice: number;
	medianPrice: number;
	maxPrice: number;
}

const SOURCE_RULES: [MarketplaceSource, RegExp][] = [
	['Amazon', /\bamazon\b|amazon\.in/i],
	['Flipkart', /\bflipkart\b|flipkart\.com/i],
	['Meesho', /\bmeesho\b|meesho\.com/i],
	['IndiaMART', /\bindiamart\b|indiamart\.com/i],
	['JioMart', /\bjiomart\b|jiomart\.com/i]
];



export function normalizeSource(
	rawSource = '',
	rawUrl = ''
): { source: MarketplaceSource; sourceLabel: string } {
	const combined = `${rawSource} ${rawUrl}`.trim();
	for (const [source, pattern] of SOURCE_RULES) {
		if (pattern.test(combined)) {
			return { source, sourceLabel: rawSource.trim() || source };
		}
	}
	return { source: 'Other', sourceLabel: rawSource.trim() || 'Other' };
}

export function normalizeCompetitorOffers(raw: RawCompetitorOffer[], currency: 'USD'|'INR'='INR'): CompetitorOffer[] {
	const seen = new Set<string>();
	const out: CompetitorOffer[] = [];

	for (const entry of raw) {
		const name = typeof entry.name === 'string' ? entry.name.replace(/\s+/g, ' ').trim() : '';
		if (!name) continue;
		if (entry.currency && entry.currency.trim().toUpperCase() !== currency) continue;
		if (!Number.isFinite(entry.price) || entry.price <= 0 || entry.price > 999_999_999) continue;

		const price = entry.price;
		if (!/^\d+(?:\.\d{1,2})?$/.test(String(price))) continue;
		const url = typeof entry.url === 'string' ? entry.url.trim() : '';
		const { source, sourceLabel } = normalizeSource(entry.source ?? '', url);
		const dedupKey = `${source}:${url || `${name.toLowerCase()}:${price}`}`;
		if (seen.has(dedupKey)) continue;
		seen.add(dedupKey);

		out.push({ name, price, source, sourceLabel, url });
	}

	return out.sort((a, b) => a.price - b.price || a.source.localeCompare(b.source));
}

export function medianOf(sorted: number[], exchange?:Exchange): number {
	const mid = Math.floor(sorted.length / 2);
	return convertPair(sorted[mid],sorted[sorted.length-mid-1],exchange);
}

export function summarizeBySource(offers: CompetitorOffer[], exchange?:Exchange): SourceSummary[] {
	const grouped = new Map<MarketplaceSource, number[]>();
	for (const offer of offers) {
		const list = grouped.get(offer.source) ?? [];
		list.push(offer.price);
		grouped.set(offer.source, list);
	}

	const summaries: SourceSummary[] = [];
	for (const [source, prices] of grouped.entries()) {
		const sorted = [...prices].sort((a, b) => a - b);
		summaries.push({
			source,
			count: sorted.length,
			minPrice: convertPair(sorted[0],sorted[0],exchange),
			medianPrice: medianOf(sorted,exchange),
			maxPrice: convertPair(sorted[sorted.length-1],sorted[sorted.length-1],exchange)
		});
	}

	return summaries.sort((a, b) => a.medianPrice - b.medianPrice || a.source.localeCompare(b.source));
}
