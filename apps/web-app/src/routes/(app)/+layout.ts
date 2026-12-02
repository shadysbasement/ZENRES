import { error } from '@sveltejs/kit';
import { ws } from '$lib/stores/workspace.svelte';
import { moduleForPath } from '$lib/entitlements/manifest';
import type { LayoutLoad } from './$types';

// The authenticated workspace is a client-rendered SPA shell.
export const ssr = false;

let initialised = false;

export const load: LayoutLoad = ({ url }) => {
	if (!initialised) {
		ws.init(url);
		initialised = true;
	}
	// Zero-lock: modules outside the manifest or hidden in Domestic mode simply do not exist for this tenant.
	const mod = moduleForPath(url.pathname);
	if (mod && !ws.isModuleVisible(mod)) error(404, { message: 'Not Found' });
	return {};
};
