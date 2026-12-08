import type { RequestHandler } from './$types';
import { legalConfig } from '$lib/server/legal';
import { LEGAL_LINKS } from '$lib/legal/policies';
import { SITE_ORIGIN } from '$lib/seo/site';

/** Indexable public pages. Sign-in, onboarding, account and billing pages are noindex and left out. */
const PAGES: { path: string; priority: string; changefreq: string }[] = [
	{ path: '/', priority: '1.0', changefreq: 'weekly' },
	{ path: '/solutions/critical-cooling', priority: '0.8', changefreq: 'weekly' },
	{ path: '/solutions/export-operations', priority: '0.8', changefreq: 'weekly' },
	{ path: '/features', priority: '0.8', changefreq: 'weekly' },
	{ path: '/pricing', priority: '0.8', changefreq: 'monthly' },
	{ path: '/request-pilot', priority: '0.8', changefreq: 'monthly' },
	{ path: '/freightlink', priority: '0.7', changefreq: 'monthly' },
	{ path: '/about', priority: '0.6', changefreq: 'monthly' },
	{ path: '/contact', priority: '0.6', changefreq: 'monthly' },
	{ path: '/security', priority: '0.6', changefreq: 'monthly' },
	{ path: '/support', priority: '0.6', changefreq: 'weekly' },
	{ path: '/status', priority: '0.3', changefreq: 'daily' }
];
const LASTMOD = new Date().toISOString().slice(0, 10);

export const GET: RequestHandler = () => {
	const legal = legalConfig().published ? LEGAL_LINKS.map(({ slug }) => ({ path: `/legal/${slug}`, priority: '0.3', changefreq: 'yearly' })) : [];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...PAGES, ...legal]
	.map((p) => `  <url><loc>${SITE_ORIGIN}${p.path}</loc><lastmod>${LASTMOD}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`)
	.join('\n')}
</urlset>`;
	return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
};
