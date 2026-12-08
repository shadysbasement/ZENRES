import { redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { PageServerLoad } from './$types';
import { legalConfig } from '$lib/server/legal';
import { SUPPORT_EMAIL } from '$lib/support/contact';

export const load: PageServerLoad = ({ setHeaders }) => {
	const config = legalConfig();
	if (config.published) redirect(307, '/legal/privacy');

	setHeaders({ 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store' });
	const raw = env.ZENRES_LEGAL_PRIVACY_CONTACT?.trim() || env.SUPPORT_EMAIL?.trim() || SUPPORT_EMAIL;
	const privacyEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw) ? raw : SUPPORT_EMAIL;
	return { privacyEmail };
};
