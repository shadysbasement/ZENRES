import type { RequestHandler } from './$types';

/** Google Search Console ownership file for https://www.zenres.in/ — keep it, or verification lapses. */
export const prerender = true;

export const GET: RequestHandler = () =>
	new Response('google-site-verification: google2915e76bdcbed9c6.html', {
		headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=86400' }
	});
