import { fail } from '@sveltejs/kit';
import { clientIP } from '$lib/server/gate';
import { submitPilotRequest, type PilotRequestPayload } from '$lib/server/pilot';
import type { Actions, PageServerLoad } from './$types';

const segment = (value: string | null) =>
	value === 'critical-cooling' || value === 'export' || value === 'other' ? value : '';

const source = (value: string | null) =>
	value && /^[a-zA-Z0-9_-]{1,120}$/.test(value) ? value : 'direct';

export const load: PageServerLoad = ({ url }) => ({
	segment: segment(url.searchParams.get('segment')),
	source: source(url.searchParams.get('from'))
});

export const actions: Actions = {
	default: async ({ request, getClientAddress, url }) => {
		const form = await request.formData();
		const field = (key: string) => String(form.get(key) ?? '').trim();
		const payload: PilotRequestPayload = {
			name: field('name'), work_email: field('work_email'), company: field('company'),
			role: field('role'), segment: field('segment'), plant_location: field('plant_location'),
			message: field('message'), source: source(field('source') || url.searchParams.get('from')),
			consent: form.get('consent') === 'on', consent_text_version: 'pilot-consent-1',
			website: field('website')
		};
		const values = { ...payload, website: '' };
		const missingRequired = !payload.name || !payload.work_email || !payload.company || !payload.consent ||
			!['critical-cooling', 'export', 'other'].includes(payload.segment);
		if (!payload.website && missingRequired) {
			return fail(400, { error: 'Please complete the required fields and consent before sending.', values });
		}
		const result = await submitPilotRequest(payload, clientIP(request, getClientAddress), request.headers.get('user-agent') ?? '');
		if (result.status === 201 && result.id) return { success: true, id: result.id };
		if (result.status === 400) return fail(400, { error: 'Please check your details and try again.', values });
		if (result.status === 429) return fail(429, { error: 'Please wait before sending another request.', values, fallback: true });
		return fail(503, { error: 'The request form is unavailable right now.', values, fallback: true });
	}
};
