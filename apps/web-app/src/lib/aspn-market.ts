export interface MarketOffer {
	name: string;
	price: number;
	url: string;
}

const SCRIPT_RE = /<script\b[^>]*\btype\s*=\s*(?:"application\/ld\+json[^"]*"|'application\/ld\+json[^']*'|application\/ld\+json(?:\s|\/?>))[^>]*>([\s\S]*?)<\/script>/gi;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasType(node: Record<string, unknown>, target: string): boolean {
	const raw = node['@type'];
	const values = Array.isArray(raw) ? raw : [raw];
	return values.some((item) => {
		if (typeof item !== 'string') return false;
		const normalized = item.trim().toLowerCase();
		return (
			normalized === target ||
			normalized.endsWith(`/${target}`) ||
			normalized.endsWith(`:${target}`)
		);
	});
}

function parsePrice(raw: unknown): number | null {
	if (typeof raw === 'number') {
		return Number.isFinite(raw) && raw > 0 ? raw : null;
	}
	if (typeof raw !== 'string') return null;
	const cleaned = raw.trim().replace(/^(?:₹|rs\.?|inr)\s*/i, '').replace(/,/g, '');
	if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
	const value = Number(cleaned);
	return Number.isFinite(value) && value > 0 ? value : null;
}

function isInr(offer: Record<string, unknown>): boolean {
	return typeof offer.priceCurrency === 'string' && offer.priceCurrency.trim().toUpperCase() === 'INR';
}

function pickUrl(offer: Record<string, unknown>, product: Record<string, unknown>): string {
	if (typeof offer.url === 'string' && offer.url.trim()) return offer.url.trim();
	if (typeof product.url === 'string' && product.url.trim()) return product.url.trim();
	return '';
}

function collectOffers(node: unknown, out: MarketOffer[], seenUrls: Set<string>): void {
	if (Array.isArray(node)) {
		for (const item of node) collectOffers(item, out, seenUrls);
		return;
	}
	if (!isRecord(node)) return;

	if (hasType(node, 'product')) {
		const name = typeof node.name === 'string' ? node.name.trim() : '';
		const rawOffers = Array.isArray(node.offers) ? node.offers : node.offers ? [node.offers] : [];

		if (name) {
			for (const entry of rawOffers) {
				if (!isRecord(entry) || !isInr(entry)) continue;
				const rawPrice = entry.price ?? (hasType(entry, 'aggregateoffer') ? entry.lowPrice : undefined);
				const price = parsePrice(rawPrice);
				if (price === null) continue;

				const url = pickUrl(entry, node);
				if (url && seenUrls.has(url)) continue;
				if (url) seenUrls.add(url);

				out.push({ name, price, url });
			}
		}
	}

	if (node['@graph']) collectOffers(node['@graph'], out, seenUrls);
	if (node.itemListElement) collectOffers(node.itemListElement, out, seenUrls);
	if (node.item) collectOffers(node.item, out, seenUrls);
}

/**
 * Extracts INR Product offers from offline marketplace HTML JSON-LD scripts.
 * Never executes DOM/scripts or performs network calls.
 */
export function parseMarket(html: string): MarketOffer[] {
	if (!html) return [];

	const offers: MarketOffer[] = [];
	const seenUrls = new Set<string>();
	SCRIPT_RE.lastIndex = 0;

	let match: RegExpExecArray | null;
	while ((match = SCRIPT_RE.exec(html)) !== null) {
		const body = match[1].trim();
		if (!body) continue;
		try {
			collectOffers(JSON.parse(body), offers, seenUrls);
		} catch {
			// Skip invalid JSON-LD blocks without failing the rest of the document.
		}
	}

	return offers;
}
