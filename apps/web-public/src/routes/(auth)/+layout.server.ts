import type { LayoutServerLoad } from './$types';
import { legalConfig } from '$lib/server/legal';
import { authProviders } from '$lib/server/providers';

export const load: LayoutServerLoad = async ({ locals }) => {
	const legal = legalConfig();
	return {
		legalAvailable: legal.visible,
		legalPublished: legal.published,
		legalTermsVersion: legal.termsVersion,
		legalPrivacyVersion: legal.privacyVersion,
		providers: await authProviders(),
		user: locals.user
	};
};
