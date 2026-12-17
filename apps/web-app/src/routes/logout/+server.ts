import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/public';
export const GET: RequestHandler = () => {
	const publicSite = (env.PUBLIC_SITE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
	return new Response(null, { status: 303, headers: { location: `${publicSite}/api/auth/logout`, 'cache-control': 'no-store' } });
};
