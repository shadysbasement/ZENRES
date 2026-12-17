import type { LayoutServerLoad } from './$types';
import { authProviders } from '$lib/server/providers';

export const load: LayoutServerLoad = async ({ locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	return { user: locals.user, providers: await authProviders() };
};
