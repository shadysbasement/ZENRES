import { env } from '$env/dynamic/public';

/**
 * The one public origin search engines should index. Every page's canonical URL, the sitemap and
 * social cards point here, so duplicates on *.vercel.app consolidate onto www.zenres.in.
 */
export const SITE_ORIGIN = (env.PUBLIC_CANONICAL_ORIGIN || 'https://www.zenres.in').replace(/\/$/, '');
export const SITE_NAME = 'ZENRES';
export const DEFAULT_DESCRIPTION =
	'ZENRES is the operating system for Indian manufacturers: export costing, production, quality, compliance, shipping documents and payment, GST dispatch, a live 3D factory twin and FreightLink backhaul — built on the Tally books you already keep.';
export const OG_IMAGE = '/og-zenres.png';

/** Hosts that serve the site but must not compete with the canonical domain in search. */
export const isNonCanonicalHost = (host: string) => /\.vercel\.app$/i.test(host);

export const canonical = (path: string) => `${SITE_ORIGIN}${path === '/' ? '/' : path.replace(/\/$/, '')}`;

/** Organisation + website structured data, rendered on every public page. */
export function orgJsonLd() {
	return {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Organization',
				'@id': `${SITE_ORIGIN}/#organization`,
				name: SITE_NAME,
				alternateName: ['ZENRES Export OS', 'Zenres', 'ZENRES India'],
				url: `${SITE_ORIGIN}/`,
				logo: { '@type': 'ImageObject', url: `${SITE_ORIGIN}/zenres-logo-512.png`, width: 512, height: 512 },
				description: DEFAULT_DESCRIPTION,
				areaServed: 'IN',
				slogan: 'Zero Emission Vision, Responsible Advancement.'
			},
			{
				'@type': 'WebSite',
				'@id': `${SITE_ORIGIN}/#website`,
				url: `${SITE_ORIGIN}/`,
				name: SITE_NAME,
				alternateName: 'Zenres',
				publisher: { '@id': `${SITE_ORIGIN}/#organization` },
				inLanguage: 'en-IN'
			}
		]
	};
}

/** Product structured data for the home page. Prices mirror the public pricing tiers (USD). */
export function softwareJsonLd(tiers: { name: string; monthly: number }[]) {
	return {
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		'@id': `${SITE_ORIGIN}/#software`,
		name: 'ZENRES',
		applicationCategory: 'BusinessApplication',
		operatingSystem: 'Web',
		url: `${SITE_ORIGIN}/`,
		description: DEFAULT_DESCRIPTION,
		publisher: { '@id': `${SITE_ORIGIN}/#organization` },
		offers: tiers.map((t) => ({ '@type': 'Offer', name: t.name, price: t.monthly, priceCurrency: 'USD', url: `${SITE_ORIGIN}/pricing` }))
	};
}

/** Serialise JSON-LD safely for an inline script (no "</script>" breakouts). */
export const ldScript = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
