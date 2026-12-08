import type { RequestHandler } from './$types';
import { AUTH_API, forward, unavailable } from '$lib/server/proxy';

/** Same-origin proxy to the membership billing API (checkout, confirmation, history). */
const ALLOWED = /^(plans|summary|checkout|confirm|sandbox\/pay|webhook)$/;

const handler: RequestHandler = async ({ params, request, url, getClientAddress }) => {
	if (!ALLOWED.test(params.path)) return new Response('Not found', { status: 404 });
	const res = await forward(request, `${AUTH_API}/api/v1/billing/${params.path}`, getClientAddress(), url);
	return res ?? unavailable('billing_unavailable');
};

export const GET = handler;
export const POST = handler;
