import { env } from '$env/dynamic/private';

/** Base URL of the Go auth service (sessions, MFA, billing). */
export const AUTH_API = env.AUTH_API_URL ?? 'http://localhost:8081';

const FORWARD = ['content-type', 'cookie', 'user-agent', 'x-csrf-token', 'accept', 'x-razorpay-signature'];
const DROP = ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie'];

/**
 * Same-origin forwarder: session cookies stay first-party and the browser never needs CORS.
 * Returns null when the upstream is unreachable so callers can decide on a fallback.
 */
export async function forward(request: Request, target: string, clientIP: string, url: URL): Promise<Response | null> {
	const headers = new Headers();
	for (const h of FORWARD) {
		const v = request.headers.get(h);
		if (v) headers.set(h, v);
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
		res.headers.forEach((v, k) => {
			if (!DROP.includes(k)) out.append(k, v);
		});
		for (const c of res.headers.getSetCookie?.() ?? []) out.append('set-cookie', c);
		return new Response(res.body, { status: res.status, headers: out });
	} catch {
		return null;
	}
}

export const unavailable = (error: string) =>
	new Response(JSON.stringify({ error }), { status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
