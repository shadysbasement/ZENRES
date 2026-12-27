type Identity = {id: string; email: string} | null;

export function aspnAccess(user: Identity, allowed: string | undefined) {
	if (!user?.id) return 401;
	const email = user.email?.trim().toLowerCase();
	if (!email || !allowed?.split(',').some(entry => entry.trim().toLowerCase() === email)) return 403;
	return 200;
}

export function aspnRoute(route: string | null) {
	return route === '/(app)/aspn' || !!route && /^\/api\/aspn\/(analyses|search|rate)$/.test(route);
}

export const aspnLogin = 'https://www.zenres.in/login?next=%2Faspn';

export function aspnPolicy(user: Identity, host: string, config: Record<string,string|undefined>) {
	const dedicated = config.ASPN_DEDICATED === '1' || host === 'aspn.zenres.in';
	const client = aspnAccess(user, config.ASPN_CLIENT_EMAILS) === 200;
	const hosted = Boolean(dedicated || host === 'app.zenres.in' || config.VERCEL ||
		config.ASPN_ALLOWED_EMAILS || config.ASPN_CLIENT_EMAILS);
	return {
		hosted,
		only: dedicated || client,
		status: client ? 200 : aspnAccess(user, config.ASPN_ALLOWED_EMAILS)
	};
}
