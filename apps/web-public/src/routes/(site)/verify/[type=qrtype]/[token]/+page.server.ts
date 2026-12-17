import type { PageServerLoad } from './$types';
import { env } from '$env/dynamic/private';
import { env as pub } from '$env/dynamic/public';
import { PASSPORT_DEMO } from '$lib/content';
import { PASSPORTS, type PublicBatch, type PublicContainer } from '$lib/server/passports';

const CORE_API = env.CORE_API_URL ?? 'http://localhost:8082';

export type PartnerContainerView = {
	viewer: string;
	mode: 'authenticated' | 'demo';
	batches: {
		code: string;
		token: string;
		product: string;
		cn_code: string;
		qty: string;
		intensity_tco2e_per_t: number | null;
		data_quality: string;
	}[];
	documents: { name: string; status: string }[];
	total_tonnes: string;
	avg_intensity: string;
};

function buildPartnerView(passport: PublicContainer, viewer: string, mode: 'authenticated' | 'demo'): PartnerContainerView {
	const linkedBatches = Object.values(PASSPORTS).filter(
		(p): p is PublicBatch => p.type === 'p' && p.status !== 'revoked' && p.container?.token === passport.token
	);
	const demoByCode = new Map(PASSPORT_DEMO.batches.map((b) => [b.code, b]));
	const batches = linkedBatches.map((b) => ({
		code: b.batch.code,
		token: b.token,
		product: b.product.name,
		cn_code: b.product.cn_code,
		qty: demoByCode.get(b.batch.code)?.qty ?? '—',
		intensity_tco2e_per_t: b.carbon.intensity_tco2e_per_t,
		data_quality: b.carbon.data_quality
	}));
	return {
		viewer,
		mode,
		batches,
		documents: [
			{ name: 'Commercial Invoice', status: 'Drafted · Ready' },
			{ name: 'Packing List', status: `Verified · ${passport.batch_count} batches` },
			{ name: 'e-Way Bill', status: `Linked · ${passport.container.code}` },
			{ name: 'Shipping Bill / B/L', status: 'Pending gate-in' }
		],
		total_tonnes: batches.length ? '18.0 t' : '—',
		avg_intensity: batches.length ? '5.47 tCO₂e / t' : '—'
	};
}

export const load: PageServerLoad = async ({ params, setHeaders, fetch, locals, url }) => {
	const demoPartner = pub.PUBLIC_DEMO_MODE !== 'false' && url.searchParams.get('demo_partner') === '1';
	const partnerAuthorized = Boolean(locals.user) || demoPartner;
	setHeaders({ 'cache-control': partnerAuthorized ? 'private, no-store' : 'public, max-age=60' });

	const token = params.token.toUpperCase();
	if (!/^[0-9A-Z]{26}$/.test(token)) return { state: 'not_found' as const, type: params.type };

	const resolveResult = (passport: PublicBatch | PublicContainer, source: 'live' | 'demo') => {
		const partner =
			passport.type === 'c' && partnerAuthorized
				? buildPartnerView(
						passport,
						locals.user?.email ?? 'Partner demo session',
						locals.user ? 'authenticated' : 'demo'
					)
				: null;
		return {
			state: passport.status === 'revoked' ? ('revoked' as const) : ('ok' as const),
			type: params.type,
			passport,
			source,
			partner
		};
	};

	try {
		const res = await fetch(`${CORE_API}/api/v1/public/verify/${params.type}/${token}`, { signal: AbortSignal.timeout(2000) });
		if (res.status === 404) return { state: 'not_found' as const, type: params.type };
		if (res.ok) {
			const passport = (await res.json()) as PublicBatch | PublicContainer;
			return resolveResult(passport, 'live');
		}
	} catch {
		/* fall through to demo fixtures */
	}

	if (pub.PUBLIC_DEMO_MODE !== 'false') {
		const passport = PASSPORTS[token];
		if (!passport || passport.type !== params.type) return { state: 'not_found' as const, type: params.type };
		return resolveResult(passport, 'demo');
	}
	return { state: 'unavailable' as const, type: params.type };
};
