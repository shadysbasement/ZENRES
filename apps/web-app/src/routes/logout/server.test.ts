import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_SITE_URL: 'https://www.zenres.in/' } }));

import { GET } from './+server';

describe('app sign-out entry point', () => {
	it('redirects to the public auth proxy for server revocation', () => {
		const response = GET({} as Parameters<typeof GET>[0]);
		expect(response).toBeInstanceOf(Response);
		expect((response as Response).status).toBe(303);
		expect((response as Response).headers.get('location')).toBe('https://www.zenres.in/api/auth/logout');
		expect((response as Response).headers.getSetCookie()).toEqual([]);
	});
});
