import type { Handle } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';

const AUTH_API = env.AUTH_API_URL ?? 'http://localhost:8081';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.opsAdmin = null;
	event.locals.user = null;
	const session = event.cookies.get('zv_session');
	if (session) {
		try {
			const res = await fetch(`${AUTH_API}/api/v1/auth/me`, {
				headers: { cookie: `zv_session=${session}` },
				signal: AbortSignal.timeout(1500)
			});
			if (res.ok) event.locals.user = await res.json();
		} catch {
			/* auth service unreachable — the sample workspace remains available */
		}
	}
	const response = await resolve(event);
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
