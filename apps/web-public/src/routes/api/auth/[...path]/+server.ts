import type { RequestHandler } from './$types';
import { env as pub } from '$env/dynamic/public';
import { legalConfig } from '$lib/server/legal';
import { AUTH_API, forward, unavailable } from '$lib/server/proxy';

/**
 * Same-origin proxy to the Go auth service so session cookies stay first-party and the
 * browser never needs CORS. Only the public /api/v1/auth/* and onboarding surface is proxied.
 */
const ALLOWED =
	/^(register|login|logout|me|providers|consent(?:\/marketing)?|verify-email(?:\/resend)?|password\/(forgot|reset)|proton\/(magic-link|verify|wkd)|passkey\/(register|login)\/(start|finish)|oauth\/(google|apple)\/(start|callback)|onboarding\/complete|link\/confirm|mfa|mfa\/(verify|email|backup-codes|totp\/(setup|enable|disable)))$/;

const handler: RequestHandler = async ({ params, request, url, cookies, getClientAddress }) => {
	if (!ALLOWED.test(params.path)) return new Response('Not found', { status: 404 });
	const signOutLink = params.path === 'logout' && request.method === 'GET';
	if (signOutLink && request.headers.get('sec-fetch-site') === 'cross-site') return new Response('Forbidden', { status: 403 });
	const target = params.path === 'onboarding/complete' ? `${AUTH_API}/api/v1/onboarding/complete` : `${AUTH_API}/api/v1/auth/${params.path}${url.search}`;
	const signOutHeaders = new Headers(request.headers);
	if (signOutLink) signOutHeaders.set('x-csrf-token', cookies.get('zv_csrf') ?? '');
	const upstreamRequest = signOutLink
		? new Request(request, { method: 'POST', headers: signOutHeaders })
		: request;
	const res = await forward(upstreamRequest, target, getClientAddress(), url);
	if (res) {
		if (!signOutLink || !res.ok) return res;
		const headers = new Headers({ location: '/login', 'cache-control': 'no-store' });
		// The auth API's expired session and CSRF cookies retain their Domain and flags.
		for (const cookie of res.headers.getSetCookie()) headers.append('set-cookie', cookie);
		return new Response(null, { status: 303, headers });
	}
	// Demo fallback: when the auth service is not running locally, OAuth starts continue into onboarding or ?next.
	if (!legalConfig().published && pub.PUBLIC_DEMO_MODE !== 'false' && /^oauth\/(google|apple)\/start$/.test(params.path)) {
		const rawNext = url.searchParams.get('next');
		const safeNext = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
		const location = safeNext?.startsWith('/verify/')
			? `${safeNext}${safeNext.includes('?') ? '&' : '?'}demo_partner=1`
			: (safeNext ?? `/onboarding?via=${params.path.split('/')[1]}`);
		return new Response(null, { status: 303, headers: { location } });
	}
	return unavailable('auth_unavailable');
};

export const GET = handler;
export const POST = handler;
