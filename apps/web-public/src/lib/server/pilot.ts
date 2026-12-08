import { AUTH_API } from './proxy';

export type PilotRequestPayload = {
	name: string;
	work_email: string;
	company: string;
	role: string;
	segment: string;
	plant_location: string;
	message: string;
	source: string;
	consent: boolean;
	consent_text_version: 'pilot-consent-1';
	website: string;
};

export async function submitPilotRequest(payload: PilotRequestPayload, ip: string, userAgent: string): Promise<{ status: number; id?: string }> {
	try {
		const response = await fetch(`${AUTH_API}/api/v1/pilot-requests`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, 'user-agent': userAgent },
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(15_000)
		});
		if (response.status !== 201) return { status: response.status };
		const result = await response.json();
		return { status: 201, id: typeof result.id === 'string' ? result.id : undefined };
	} catch {
		return { status: 503 };
	}
}
