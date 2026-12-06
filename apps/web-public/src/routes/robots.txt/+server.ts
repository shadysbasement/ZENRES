import type { RequestHandler } from './$types';
import { SITE_ORIGIN } from '$lib/seo/site';

export const prerender = false;

export const GET: RequestHandler = () =>
	new Response(
		`User-agent: *\nAllow: /\nDisallow: /onboarding\nDisallow: /auth/\nDisallow: /account/\nDisallow: /billing\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`,
		{ headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } }
	);
