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

// The shared forwarder has a fixed header allowlist. Keep the geo forwarding
// confined to this route, where the incoming Vercel fields are available.
async function forwardWithGeo(request: Request, target: string, clientIP: string, url: URL): Promise<Response | null> {
	const headers = new Headers();
	for (const name of ['content-type', 'cookie', 'user-agent', 'x-csrf-token', 'accept']) {
		const value = request.headers.get(name);
		if (value) headers.set(name, value);
	}
	for (const [source, dest] of [
		['x-vercel-ip-city', 'x-zenres-client-city'],
		['x-vercel-ip-country-region', 'x-zenres-client-region'],
		['x-vercel-ip-country', 'x-zenres-client-country']
	]) {
		const value = request.headers.get(source);
		if (value) headers.set(dest, value);
	}
	headers.set('x-forwarded-for', clientIP);
	headers.set('x-forwarded-host', url.host);
	headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
	try {
		const res = await fetch(target, {
			method: request.method,
			headers,
			body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
			redirect: 'manual',
			signal: AbortSignal.timeout(15_000)
		});
		const out = new Headers();
		res.headers.forEach((value, name) => {
			if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie'].includes(name)) out.append(name, value);
		});
		for (const cookie of res.headers.getSetCookie()) out.append('set-cookie', cookie);
		return new Response(res.body, { status: res.status, headers: out });
	} catch {
		return null;
	}
}

function signOutRedirect(upstream: Response | null, url: URL): Response {
	const success = upstream?.ok === true;
	const headers = new Headers({ location: success ? '/login' : '/login?signed_out=error', 'cache-control': 'no-store' });
	// Keep the auth API's expired cookies when it handled the request.
	for (const cookie of upstream?.headers.getSetCookie() ?? []) headers.append('set-cookie', cookie);
	if (!success) {
		// The API may be unavailable or reject a stale CSRF token. Clear both cookie
		// variants locally so a shared-domain session cannot remain in this browser.
		const sharedDomain = url.hostname === 'zenres.in' || url.hostname.endsWith('.zenres.in') ? '; Domain=zenres.in' : '';
		const secure = url.protocol === 'https:' ? '; Secure' : '';
		for (const name of ['zv_session', 'zv_csrf']) {
			const httpOnly = name === 'zv_session' ? '; HttpOnly' : '';
			const expiry = `${name}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; SameSite=Lax${secure}${httpOnly}`;
			headers.append('set-cookie', expiry);
			if (sharedDomain) headers.append('set-cookie', `${expiry}${sharedDomain}`);
		}
	}
	return new Response(null, { status: 303, headers });
}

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
	const hasGeo = ['x-vercel-ip-city', 'x-vercel-ip-country-region', 'x-vercel-ip-country'].some((name) => request.headers.has(name));
	const res = hasGeo
		? await forwardWithGeo(upstreamRequest, target, getClientAddress(), url)
		: await forward(upstreamRequest, target, getClientAddress(), url);
	if (signOutLink) return signOutRedirect(res, url);
	if (res) {
		return res;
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
