import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/proxy', () => ({
	AUTH_API: 'https://auth.example',
	forward: vi.fn(),
	unavailable: vi.fn()
}));
vi.mock('$lib/server/legal', () => ({ legalConfig: () => ({ published: false }) }));
vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_DEMO_MODE: 'false' } }));

import { GET } from './+server';
import { forward } from '$lib/server/proxy';

const event = (site = 'same-site') => ({
	params: { path: 'logout' },
	request: new Request('https://www.zenres.in/api/auth/logout', { headers: { cookie: 'zv_session=secret; zv_csrf=token', 'sec-fetch-site': site } }),
	url: new URL('https://www.zenres.in/api/auth/logout'),
	cookies: { get: (name: string) => name === 'zv_csrf' ? 'token' : undefined },
	getClientAddress: () => '127.0.0.1'
}) as unknown as Parameters<typeof GET>[0];

describe('shared-domain sign-out', () => {
	it('forwards CSRF and retains both cookie Domain attributes on redirect', async () => {
		const upstream = new Response(null, { status: 204 });
		upstream.headers.append('set-cookie', 'zv_session=; Max-Age=0; Path=/; Domain=.zenres.in; Secure; HttpOnly; SameSite=Lax');
		upstream.headers.append('set-cookie', 'zv_csrf=; Max-Age=0; Path=/; Domain=.zenres.in; Secure; SameSite=Lax');
		vi.mocked(forward).mockResolvedValueOnce(upstream);
		const response = await GET(event());
		expect(response.status).toBe(303);
		expect(response.headers.get('location')).toBe('/login');
		expect(response.headers.getSetCookie()).toEqual(upstream.headers.getSetCookie());
		const request = vi.mocked(forward).mock.calls[0][0];
		expect(request.method).toBe('POST');
		expect(request.headers.get('x-csrf-token')).toBe('token');
	});

	it('rejects cross-site navigation', async () => {
		vi.mocked(forward).mockClear();
		const response = await GET(event('cross-site'));
		expect(response.status).toBe(403);
		expect(forward).not.toHaveBeenCalled();
	});

	it.each([null, new Response('{"error":"csrf_failed"}', { status: 403 })])('clears shared cookies and redirects on upstream failure %s', async (upstream) => {
		vi.mocked(forward).mockResolvedValueOnce(upstream);
		const response = await GET(event());
		expect(response.status).toBe(303);
		expect(response.headers.get('location')).toBe('/login?signed_out=error');
		const cookies = response.headers.getSetCookie();
		for (const name of ['zv_session', 'zv_csrf']) {
			expect(cookies).toContainEqual(expect.stringContaining(`${name}=; Max-Age=0`));
			expect(cookies).toContainEqual(expect.stringContaining(`${name}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; SameSite=Lax; Secure`));
			expect(cookies.some((cookie) => cookie.startsWith(`${name}=`) && cookie.includes('Domain=zenres.in'))).toBe(true);
		}
	});

	it('forwards Vercel location headers to auth without trusting client-provided Zenres headers', async () => {
		const fetchMock = vi.fn(async (_target: string, init: RequestInit) => {
			const headers = new Headers(init.headers);
			expect(headers.get('x-zenres-client-city')).toBe('Greater%20Noida');
			expect(headers.get('x-zenres-client-region')).toBe('UP');
			expect(headers.get('x-zenres-client-country')).toBe('IN');
			return new Response('{}', { status: 200 });
		});
		vi.stubGlobal('fetch', fetchMock);
		try {
			const e = event();
			const request = new Request(e.request, { headers: {
				cookie: 'zv_session=secret; zv_csrf=token',
				'x-vercel-ip-city': 'Greater%20Noida', 'x-vercel-ip-country-region': 'UP', 'x-vercel-ip-country': 'IN',
				'x-zenres-client-city': 'forged'
			} });
			const response = await GET({ ...e, request } as Parameters<typeof GET>[0]);
			expect(response.status).toBe(303);
			expect(fetchMock).toHaveBeenCalledOnce();
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
