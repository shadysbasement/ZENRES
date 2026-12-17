import { describe, expect, it, vi } from 'vitest';

const legalState = { published: false };
vi.mock('$lib/server/legal', () => ({ legalConfig: () => legalState }));
vi.mock('$env/dynamic/private', () => ({ env: {} }));

import { load } from './+page.server';

describe('/privacy +page.server.ts', () => {
	it('returns noindex headers and privacy email when unpublished', async () => {
		legalState.published = false;
		const setHeaders = vi.fn();
		const res = await load({ setHeaders } as unknown as Parameters<typeof load>[0]);
		expect(setHeaders).toHaveBeenCalledWith({ 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store' });
		expect(res).toEqual({ privacyEmail: 'support@zenres.in' });
	});

	it('redirects 307 to /legal/privacy when published', async () => {
		legalState.published = true;
		const setHeaders = vi.fn();
		let caught: unknown;
		try {
			await load({ setHeaders } as unknown as Parameters<typeof load>[0]);
		} catch (err) {
			caught = err;
		}
		expect(caught).toMatchObject({ status: 307, location: '/legal/privacy' });
		expect(setHeaders).not.toHaveBeenCalled();
	});
});
