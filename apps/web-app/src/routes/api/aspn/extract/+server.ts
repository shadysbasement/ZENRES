import { env } from '$env/dynamic/private';
import { error, json } from '@sveltejs/kit';
import { readLimited } from '$lib/server/aspn-body';
import { extractPdfContent, PDF_MAX_BYTES, PdfExtractError } from '$lib/server/aspn-pdf';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, url }) => {
	if (env.ASPN_LOCAL !== '1') {
		error(404);
	}
	if (request.headers.get('sec-fetch-site') === 'cross-site') {
		error(403);
	}
	const origin = request.headers.get('origin');
	if (origin && origin !== url.origin) {
		error(403);
	}
	const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
	if (contentType !== 'application/pdf') {
		error(415, 'Expected application/pdf');
	}

	const bytes = await readLimited(request, PDF_MAX_BYTES);
	try {
		const result = await extractPdfContent(bytes);
		return json(result, { headers: { 'cache-control': 'private, no-store' } });
	} catch (err) {
		if (err instanceof PdfExtractError) {
			error(err.status, err.message);
		}
		error(500, 'PDF extraction failed');
	}
};
