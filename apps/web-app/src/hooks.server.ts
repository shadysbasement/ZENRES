import { aspnLogin, aspnPolicy, aspnRoute } from '$lib/server/aspn-access';
import type { Handle } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';

const AUTH_API = env.AUTH_API_URL ?? 'http://localhost:8081';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.opsAdmin = null;
	event.locals.user = null;
	const route = event.route.id;
	const headers = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' };
	let authUnavailable = false;
	const session = event.cookies.get('zv_session');
	if (session) {
		try {
			const res = await fetch(`${AUTH_API}/api/v1/auth/me`, {
				headers: { cookie: `zv_session=${session}` },
				redirect: 'error',
				signal: AbortSignal.timeout(1500)
			});
			if (res.ok) event.locals.user = await res.json();
			else authUnavailable = res.status >= 500;
		} catch {
			authUnavailable = true;
		}
	}
	const policy = aspnPolicy(event.locals.user, event.url.hostname, env);
	event.locals.aspnOnly = policy.only;
	const aspn = route === '/(app)/aspn' || route?.startsWith('/api/aspn/');
	const gated = policy.only || (policy.hosted && aspn);
	if (policy.only && ['/', '/dashboard'].includes(event.url.pathname) && event.request.method === 'GET') {
		return new Response(null, { status: 303, headers: { ...headers, location: '/aspn' } });
	}
	if (policy.only && !aspnRoute(route)) return new Response('Not found', { status: 404, headers });
	if (gated) {
		if (authUnavailable) return new Response('Zenres sign-in is temporarily unavailable.', {status:503, headers});
		if (policy.status === 401 && route === '/(app)/aspn' && !event.isDataRequest) {
			const canonical = event.url.hostname === 'app.zenres.in';
			if (canonical && !session) return new Response(null, {status:303, headers:{...headers,location:aspnLogin}});
			const link = canonical ? aspnLogin : 'https://app.zenres.in/aspn';
			return new Response(`<title>ASPN</title><h1>Sign in to ASPN</h1><a href="${link}">Continue on Zenres</a>`,
				{ status:401, headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } });
		}
		if (policy.status !== 200) return new Response('Access denied', { status: policy.status, headers });
	}
	const response = await resolve(event);
	if (gated) for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
	if (event.url.protocol === 'https:') response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
	if (event.url.pathname.startsWith('/ops-vault')) {
		response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
		response.headers.set('Cache-Control', 'no-store');
	}
	return response;
};
