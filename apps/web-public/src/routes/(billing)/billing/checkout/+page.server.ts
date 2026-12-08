import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(url.pathname + url.search)}`);
	// A workspace must exist before it can be billed; keep the chosen plan through onboarding.
	if (!locals.user.onboarded) redirect(303, `/onboarding${url.searchParams.get('plan') ? `?plan=${url.searchParams.get('plan')}` : ''}`);
	return {};
};
