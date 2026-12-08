import { AUTH_API } from './proxy';

export type AuthProviders = {
	google: boolean;
	apple: boolean;
	proton: boolean;
	passkeys: boolean;
	totp: boolean;
	email_delivery: boolean;
	billing: boolean;
	bank_transfer: boolean;
	billing_provider?: string;
	/** False when the auth service could not be reached (demo / local without Go). */
	reachable: boolean;
};

const OFFLINE: AuthProviders = { google: false, apple: false, proton: true, passkeys: true, totp: false, email_delivery: false, billing: false, bank_transfer: false, reachable: false };

let cache: { at: number; value: AuthProviders } | null = null;

/** Which sign-in methods and payment rails are really configured — cached for a minute. */
export async function authProviders(): Promise<AuthProviders> {
	if (cache && Date.now() - cache.at < 60_000) return cache.value;
	try {
		const res = await fetch(`${AUTH_API}/api/v1/auth/providers`, { signal: AbortSignal.timeout(1500) });
		if (!res.ok) throw new Error(String(res.status));
		const value = { ...OFFLINE, ...(await res.json()), reachable: true } as AuthProviders;
		cache = { at: Date.now(), value };
		return value;
	} catch {
		return OFFLINE;
	}
}
