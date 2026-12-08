<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { api, DEMO, APP_URL, isProtonDomain, passwordScore, loginWithPasskey } from '$lib/auth';
	import Segmented from '$design/components/Segmented.svelte';
	import MfaStep, { type MfaMethod } from './MfaStep.svelte';
	import { SUPPORT_EMAIL } from '$lib/support/contact';
	import { onMount } from 'svelte';

	interface Props {
		mode: 'login' | 'signup';
	}
	let { mode }: Props = $props();

	const roles = [
		{ value: 'msme', label: 'Manufacturer' },
		{ value: 'eu_importer', label: 'EU Importer' },
		{ value: 'transporter', label: 'Transporter' },
		{ value: 'buyer', label: 'Buyer' }
	] as const;
	type Role = (typeof roles)[number]['value'];
	const roleParam = page.url.searchParams.get('role');
	let role = $state<Role>(roles.find((r) => r.value === roleParam)?.value ?? 'msme');

	const legalPublished = page.data.legalPublished ?? false;
	const termsVersion = page.data.legalTermsVersion ?? '';
	const privacyVersion = page.data.legalPrivacyVersion ?? '';
	let method = $state<'email' | 'proton'>(page.url.searchParams.get('method') === 'proton' ? 'proton' : 'email');
	$effect(() => { if (mode === 'signup' && legalPublished) method = 'email'; });
	let fullName = $state('');
	let email = $state('');
	let password = $state('');
	let termsAccepted = $state(false);
	let marketingOptIn = $state(false);
	let showPw = $state(false);
	let busy = $state(false);
	let error = $state('');
	let sent = $state<null | { email: string; encrypted: boolean; demo: boolean }>(null);
	type Mfa = { challenge: string; methods: MfaMethod[]; purpose: 'login' | 'verify_email'; emailHint?: string; emailSent?: boolean };
	let mfa = $state<Mfa | null>(null);

	// Only show buttons that can actually work. If the auth service is unreachable (local demo) keep them for the demo flow.
	const prov = page.data.providers ?? { google: false, apple: false, proton: true, passkeys: false, totp: false, email_delivery: false, billing: false, reachable: false };
	// Google and Apple are always offered. Until the auth service has them configured the button explains that instead of failing.
	const oauth = [
		{ id: 'google', name: 'Google', on: !prov.reachable ? DEMO : prov.google },
		{ id: 'apple', name: 'Apple', on: !prov.reachable ? DEMO : prov.apple }
	] as const;
	let soon = $state<'google' | 'apple' | null>(null);
	const emailActionsAvailable = prov.email_delivery || (!prov.reachable && DEMO);
	const passwordLoginAvailable = emailActionsAvailable || prov.totp;

	onMount(() => {
		// OAuth / magic-link logins with an authenticator enrolled land here as /login#challenge=…&methods=…
		const h = new URLSearchParams(location.hash.slice(1));
		const ch = h.get('challenge');
		if (ch) {
			const ms = (h.get('methods') ?? 'totp,email').split(',').filter((m): m is MfaMethod => m === 'totp' || m === 'email' || m === 'backup');
			mfa = { challenge: ch, methods: ms, purpose: 'login' };
			history.replaceState(null, '', location.pathname + location.search);
		}
	});

	function afterAuth(onboarded?: boolean) {
		if (next) goto(next);
		else if (onboarded) window.location.assign(`${APP_URL}/dashboard?mode=${resolvedMode}`);
		else goto(`/onboarding?mode=${resolvedMode}${plan ? `&plan=${plan}` : ''}${mode === 'signup' ? `&role=${role}` : ''}`);
	}

	// Proton flow
	let protonEmail = $state(page.url.searchParams.get('email') ?? '');
	let wkd = $state<'idle' | 'checking' | 'found' | 'none'>('idle');
	let encryptEmail = $state(true);
	let customDomain = $state<'unknown' | 'proton' | 'not_proton'>('unknown');
	let insist = $state(false);

	const strength = $derived(passwordScore(password));
	const rawNext = page.url.searchParams.get('next');
	const next = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
	const plan = page.url.searchParams.get('plan');
	const modeParam = page.url.searchParams.get('mode');
	const resolvedMode =
		modeParam === 'domestic' || modeParam === 'international'
			? modeParam
			: typeof localStorage !== 'undefined' && (localStorage.getItem('zr-mode') === 'domestic' || localStorage.getItem('zr-mode') === 'international')
				? localStorage.getItem('zr-mode')!
				: 'international';

	const errors: Record<string, string> = {
		invalid_credentials: 'That email and password combination was not recognised.',
		email_taken: 'An account already exists for this email. Sign in instead.',
		weak_password: 'Use at least 12 characters with a mix of words, numbers or symbols.',
		email_unverified: 'Please verify your email first.',
		email_delivery_unavailable: 'Email sign-in codes are temporarily unavailable. Please try a passkey or contact support.',
		email_send_failed: 'We could not send the email. Please try again later or contact support.',
		auth_unavailable: 'Sign-in is temporarily unavailable. Please try again in a minute.',
		rate_limited: 'Too many attempts. Please wait a few minutes and try again.',
		link_required: 'This email already has a password account. Confirm your password to link it.',
		legal_terms_required: 'Please accept the current terms and acknowledge the privacy notice.',
		legal_signup_requires_email: 'Create your account with email so your legal choices can be recorded.',
		not_proton: 'This domain does not appear to be hosted by Proton.',
		oauth_state: 'That sign-in took too long or was opened in another tab. Please try again.',
		oauth_failed: 'We could not finish signing you in with that account. Please try again.',
		link_expired: 'That request expired. Please continue with Google again.',
		network: 'Network error. Check your connection and retry.'
	};

	async function submitEmail(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		if (mode === 'signup' ? !emailActionsAvailable : !passwordLoginAvailable) {
			error = errors.email_delivery_unavailable;
			return;
		}
		if (mode === 'signup' && password.length < 12) {
			error = errors.weak_password;
			return;
		}
		if (mode === 'signup' && legalPublished && !termsAccepted) {
			error = errors.legal_terms_required;
			return;
		}
		busy = true;
		const r =
			mode === 'signup'
				? await api('register', { full_name: fullName, email, password, role, plan, terms_accepted: termsAccepted, terms_version: termsVersion, privacy_version: privacyVersion, marketing_opt_in: marketingOptIn })
				: await api<{ redirect?: string; onboarded?: boolean }>('login', { email, password });
		busy = false;
		if (r.ok) {
			const d = r.data as { onboarded?: boolean; challenge?: string; mfa_required?: boolean; methods?: MfaMethod[]; email_hint?: string; email_sent?: boolean };
			if (mode === 'signup') {
				if (d.challenge) mfa = { challenge: d.challenge, methods: ['email'], purpose: 'verify_email', emailHint: d.email_hint, emailSent: true };
				else sent = { email, encrypted: false, demo: false };
			} else if (d.mfa_required && d.challenge) {
				mfa = { challenge: d.challenge, methods: d.methods ?? ['email'], purpose: 'login', emailHint: d.email_hint, emailSent: d.email_sent };
			} else afterAuth(d.onboarded);
			return;
		}
		if (r.error === 'email_unverified' && typeof r.body?.challenge === 'string') {
			mfa = { challenge: r.body.challenge, methods: ['email'], purpose: 'verify_email', emailHint: r.body.email_hint as string, emailSent: true };
			return;
		}
		if (r.offline && DEMO && !prov.reachable && !(mode === 'signup' && legalPublished)) {
			// Local demo without the Go auth service running.
			if (mode === 'signup') goto(`/onboarding?role=${role}${plan ? `&plan=${plan}` : ''}&name=${encodeURIComponent(fullName)}&mode=${resolvedMode}`);
			else if (next) goto(next.startsWith('/verify/') ? `${next}${next.includes('?') ? '&' : '?'}demo_partner=1` : next);
			else window.location.assign(`${APP_URL}/dashboard?mode=${resolvedMode}`);
			return;
		}
		error = r.error === 'email_send_failed' && mode === 'signup'
			? `We could not send the verification email. Your account may already exist; try signing in after email service is restored or contact ${SUPPORT_EMAIL}.`
			: errors[r.error] ?? 'Something went wrong. Please try again.';
	}

	// An OAuth login whose email already has a password account lands here as /login?link=…&provider=…
	// and must be confirmed with that account's password before the two are connected.
	const linkToken = page.url.searchParams.get('link');
	const linkProvider = page.url.searchParams.get('provider') === 'apple' ? 'Apple' : 'Google';
	let linking = $state(linkToken !== null);
	let linkPassword = $state('');
	let linkDead = $state(false);
	const urlError = page.url.searchParams.get('error');

	function stopLinking() {
		linking = false;
		linkPassword = '';
		error = '';
		history.replaceState(null, '', '/login' + (next ? `?next=${encodeURIComponent(next)}` : ''));
	}

	async function confirmLink(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		busy = true;
		const r = await api<{ redirect?: string; mfa_required?: boolean }>('link/confirm', { link_token: linkToken, password: linkPassword });
		busy = false;
		if (r.ok) {
			const dest = r.data.redirect ?? '';
			if (r.data.mfa_required) {
				const h = new URLSearchParams(dest.includes('#') ? dest.slice(dest.indexOf('#') + 1) : '');
				const ch = h.get('challenge');
				if (ch) {
					linking = false;
					mfa = { challenge: ch, methods: ['totp', 'email', 'backup'], purpose: 'login' };
					return;
				}
			}
			if (next && dest.endsWith('/dashboard')) goto(next);
			else window.location.assign(dest || `${APP_URL}/dashboard?mode=${resolvedMode}`);
			return;
		}
		linkPassword = '';
		if (r.error === 'link_expired') linkDead = true;
		error = errors[r.error] ?? 'Something went wrong. Please try again.';
	}

	function protonDomainOk(addr: string) {
		return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr);
	}

	let wkdTimer: ReturnType<typeof setTimeout>;
	$effect(() => {
		const addr = protonEmail.trim().toLowerCase();
		clearTimeout(wkdTimer);
		wkd = 'idle';
		customDomain = 'unknown';
		if (!protonDomainOk(addr)) return;
		wkdTimer = setTimeout(async () => {
			wkd = 'checking';
			const r = await api<{ proton: boolean; wkd_key: boolean; fingerprint?: string }>('proton/wkd', { email: addr });
			if (r.ok) {
				customDomain = r.data.proton ? 'proton' : 'not_proton';
				wkd = r.data.wkd_key ? 'found' : 'none';
			} else {
				customDomain = isProtonDomain(addr) ? 'proton' : 'unknown';
				wkd = 'none';
			}
		}, 450);
	});

	async function submitProton(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		if (!emailActionsAvailable) {
			error = errors.email_delivery_unavailable;
			return;
		}
		const addr = protonEmail.trim().toLowerCase();
		if (!protonDomainOk(addr)) {
			error = 'Enter your Proton email address.';
			return;
		}
		if (customDomain === 'not_proton' && !insist) {
			error = errors.not_proton;
			return;
		}
		busy = true;
		const r = await api('proton/magic-link', { email: addr, encrypt: wkd === 'found' && encryptEmail, role: mode === 'signup' ? role : undefined, override: insist });
		busy = false;
		if (r.ok) {
			sent = { email: addr, encrypted: wkd === 'found' && encryptEmail, demo: false };
			return;
		}
		if (r.offline && DEMO && !prov.reachable) {
			sent = { email: addr, encrypted: wkd === 'found' && encryptEmail, demo: true };
			return;
		}
		error = errors[r.error] ?? 'Could not send the sign-in link.';
	}

	async function passkey() {
		error = '';
		if (!('credentials' in navigator) || !window.PublicKeyCredential) {
			error = 'This browser does not support passkeys.';
			return;
		}
		busy = true;
		const r = await loginWithPasskey(protonEmail || email || undefined);
		busy = false;
		if (r.ok) afterAuth(true);
		else if (r.error !== 'cancelled') error = r.offline ? 'Passkey sign-in needs the auth service running.' : 'Passkey not recognised.';
	}
</script>

{#if mfa}
	{#key mfa.challenge}
		<MfaStep
			challenge={mfa.challenge}
			methods={mfa.methods}
			purpose={mfa.purpose}
			emailHint={mfa.emailHint}
			emailSent={mfa.emailSent}
			emailAvailable={prov.email_delivery}
			onsuccess={(d) => afterAuth(d.onboarded)}
			oncancel={() => {
				mfa = null;
				password = '';
			}}
		/>
	{/key}
{:else if linking}
	<form class="link-panel" onsubmit={confirmLink}>
		<div class="pp-head">
			<span class="eyebrow">Connect {linkProvider}</span>
			<span class="pp-sub">You already have a ZENRES account with this email. Enter its password once to connect {linkProvider}. After that, {linkProvider} signs you straight in.</span>
		</div>
		{#if linkDead}
			<a class="btn btn-dark" data-sveltekit-reload href="/api/auth/oauth/{linkProvider.toLowerCase()}/start{next ? `?next=${encodeURIComponent(next)}` : ''}">Continue with {linkProvider} again <span class="arrow">→</span></a>
		{:else}
			<label class="field">
				<span class="label">Password</span>
				<input class="input" type="password" bind:value={linkPassword} autocomplete="current-password" required />
			</label>
			<button class="btn btn-dark" type="submit" disabled={busy || !linkPassword}>{busy ? 'Connecting…' : `Connect ${linkProvider}`}</button>
		{/if}
		{#if error}<p class="err" role="alert">{error}</p>{/if}
		<p class="link-foot">
			<a class="link-u" href="/auth/verify-email?purpose=password_reset">Forgot your password?</a>
			<button type="button" class="linkish" onclick={stopLinking}>Sign in another way</button>
		</p>
	</form>
{:else if sent}
	<div class="sent">
		<div class="env" aria-hidden="true">
			<svg viewBox="0 0 64 48"><rect x="1" y="1" width="62" height="46" rx="4" /><path d="M2 3l30 22L62 3" /></svg>
			{#if sent.encrypted}<span class="lock mono">Locked</span>{/if}
		</div>
		<h2>{sent.demo ? 'Continue the demo' : 'Check your inbox'}</h2>
		<p>
			{sent.demo ? 'This is a demo; no email was sent to' : `We sent a single-use ${method === 'proton' ? 'sign-in link (valid 15 minutes)' : 'verification link (valid 24 hours)'} to`}
			<strong>{sent.email}</strong>.
			{#if sent.encrypted && !sent.demo}It is encrypted so only you can read it.{/if}
		</p>
		{#if sent.demo}
			<a class="btn btn-dark" href="/auth/verify-email?purpose={method === 'proton' ? 'proton_magic' : 'email_verify'}&demo=1&role={role}{next ? `&next=${encodeURIComponent(next)}` : ''}">Open demo link <span class="arrow">→</span></a>
		{/if}
		<button class="btn btn-ghost btn-sm" onclick={() => (sent = null)}>Use a different address</button>
	</div>
{:else}
		{#if !prov.reachable && !DEMO}
			<p class="signup-note" role="status">Sign-in is temporarily unavailable. Email <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a> for help.</p>
		{:else if prov.reachable && !prov.email_delivery}
		<p class="signup-note" role="status">Email sign-in codes are temporarily unavailable. {#if prov.passkeys}Passkey sign-in still works if you have one. {/if}Need help? <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>.</p>
	{/if}
	{#if urlError && ['legal_signup_requires_email', 'oauth_state', 'oauth_failed'].includes(urlError) && !error}<p class="err" role="alert">{errors[urlError]}</p>{/if}
	{#if mode === 'signup' && legalPublished}<p class="signup-note">For now, create a new account with work email. Other sign-in methods remain available for existing accounts.</p>{/if}
	{#if mode !== 'signup' || !legalPublished}
	<div class="providers" role="group" aria-label="Continue with">
		{#each oauth as o (o.id)}
			{#if o.on}
				<a class="prov" data-sveltekit-reload href="/api/auth/oauth/{o.id}/start{next ? `?next=${encodeURIComponent(next)}` : ''}" aria-label="Continue with {o.name}">
					{@render logo(o.id)}<span>{o.name}</span>
				</a>
			{:else}
				<button type="button" class="prov" class:soon={soon === o.id} aria-label="Continue with {o.name}" aria-describedby={soon === o.id ? 'prov-soon' : undefined} onclick={() => (soon = soon === o.id ? null : o.id)}>
					{@render logo(o.id)}<span>{o.name}</span>
				</button>
			{/if}
		{/each}
		<button class="prov proton" class:active={method === 'proton'} onclick={() => { soon = null; method = method === 'proton' ? 'email' : 'proton'; }} aria-expanded={method === 'proton'} aria-label="Continue with Proton">
			{@render logo('proton')}<span>Proton</span>
		</button>
	</div>
	{#if soon}
		<p class="soon-note" id="prov-soon" role="status">{soon === 'google' ? 'Google' : 'Apple'} sign-in is being switched on. For now, use your work email or Proton.</p>
	{/if}
	{/if}

	{#if mode === 'signup'}
		<div class="role">
			<span class="label">I am signing up as</span>
			<Segmented label="Role" bind:value={role} options={[...roles]} size="sm" />
		</div>
	{/if}

	{#if method === 'proton'}
		<form class="proton-panel" onsubmit={submitProton}>
			<div class="pp-head">
				<span class="eyebrow">Sign in with Proton</span>
				<span class="pp-sub">We'll email you a one-tap sign-in link.</span>
			</div>
			<label class="field">
				<span class="label">Proton email address</span>
				<input class="input" type="email" bind:value={protonEmail} placeholder="you@proton.me" autocomplete="email" required />
				<span class="hint">
					{#if wkd === 'checking'}Checking your address…
					{:else if customDomain === 'not_proton'}<span class="text-terracotta">This doesn't look like a Proton address.</span>
						<button type="button" class="linkbtn" onclick={() => (insist = !insist)}>{insist ? 'Undo override' : 'Continue anyway'}</button>
					{:else if customDomain === 'proton' || isProtonDomain(protonEmail)}<span class="text-emerald">Proton address recognised.</span>
					{:else}Works with any Proton address, including your own domain.{/if}
				</span>
			</label>
			<label class="toggle" class:disabled={wkd !== 'found'}>
				<input type="checkbox" bind:checked={encryptEmail} disabled={wkd !== 'found'} />
				<span class="sw" aria-hidden="true"></span>
				<span>
					<span class="label">Encrypt my sign-in email</span>
					<span class="hint">
						{#if wkd === 'found'}Only you will be able to read it.{:else}Available for Proton addresses that support it.{/if}
					</span>
				</span>
			</label>
			<button class="btn btn-primary btn-lg full" disabled={busy || !emailActionsAvailable}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
			{#if mode === 'login'}
				<button type="button" class="btn btn-lg full" onclick={passkey} disabled={busy}>Sign in with a passkey</button>
			{/if}
		</form>
	{:else}
		<div class="or"><span>or with email</span></div>
		<form class="email" onsubmit={submitEmail}>
			{#if mode === 'signup'}
				<label class="field">
					<span class="label">Full name</span>
					<input class="input" bind:value={fullName} autocomplete="name" required placeholder="Ananya Deshpande" />
				</label>
			{/if}
			<label class="field">
				<span class="label">Work email</span>
				<input class="input" type="email" bind:value={email} autocomplete="email" required placeholder="you@company.in" />
			</label>
			<label class="field">
				<span class="label-row"><span class="label">Password</span>{#if mode === 'login'}<a class="hint link-u" href="/auth/verify-email?purpose=password_reset">Forgot?</a>{/if}</span>
				<span class="pw">
					<input class="input" type={showPw ? 'text' : 'password'} bind:value={password} autocomplete={mode === 'signup' ? 'new-password' : 'current-password'} required minlength={mode === 'signup' ? 12 : 1} aria-invalid={mode === 'signup' && password.length > 0 && password.length < 12} />
					<button type="button" class="show mono" onclick={() => (showPw = !showPw)}>{showPw ? 'hide' : 'show'}</button>
				</span>
				{#if mode === 'signup'}
					<span class="meter" aria-hidden="true">
						{#each [1, 2, 3, 4] as n (n)}<span class:on={strength.score >= n} class="s{strength.score}"></span>{/each}
					</span>
					<span class="hint">Minimum 12 characters. {strength.label}</span>
				{/if}
			</label>
			{#if mode === 'signup' && legalPublished}
				<label class="legal-choice"><input type="checkbox" bind:checked={termsAccepted} required /><span>I agree to the <a href="/legal/terms" target="_blank" rel="noopener">Terms and Conditions</a> and acknowledge the <a href="/legal/privacy" target="_blank" rel="noopener">Privacy Notice</a>.</span></label>
				<label class="legal-choice"><input type="checkbox" bind:checked={marketingOptIn} /><span>Email me optional ZENRES product updates. I can withdraw this choice later.</span></label>
			{/if}
			<button class="btn btn-primary btn-lg full" disabled={busy || (mode === 'signup' ? !emailActionsAvailable : !passwordLoginAvailable)}>
				{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'} <span class="arrow">→</span>
			</button>
			{#if mode === 'login' && DEMO && next?.startsWith('/verify/')}
				<a class="btn btn-ghost btn-sm full" href="{next}{next.includes('?') ? '&' : '?'}demo_partner=1">Preview partner view (demo) <span class="arrow">→</span></a>
			{/if}
		</form>
	{/if}

	{#if error}<p class="err" role="alert">{error}</p>{/if}
{/if}

{#snippet logo(id: 'google' | 'apple' | 'proton')}
	{#if id === 'google'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" /></svg>
	{:else if id === 'apple'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></svg>
	{:else}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#6D4AFF" d="M4 3h9.2a6.3 6.3 0 0 1 0 12.6H9.6V21H4V3Z" /><path fill="#fff" fill-opacity=".9" d="M9.6 8h3.4a1.7 1.7 0 0 1 0 3.4H9.6z" /></svg>
	{/if}
{/snippet}

<style>
	.legal-choice { display: flex; align-items: flex-start; gap: 10px; margin: 14px 0; font-size: 13px; line-height: 1.5; }
	.legal-choice input { margin-top: 3px; accent-color: #6ab8ff; flex: none; }
	.legal-choice a { text-decoration: underline; text-underline-offset: 2px; }
	.signup-note { font-size: 13px; color: var(--ink-muted); margin-bottom: 16px; }
	.providers {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
	}
	@media (max-width: 380px) {
		.providers {
			grid-template-columns: 1fr;
		}
	}
	.soon-note {
		margin-top: 10px;
		padding: 10px 12px;
		font-size: var(--fs-xs);
		color: var(--ink-muted);
		background: var(--surface-sunken);
		border-radius: var(--radius-sm);
		animation: open 400ms var(--ease-expo);
	}
	.prov {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		height: 50px;
		padding: 0 10px;
		border: var(--hairline);
		background: var(--surface-card);
		border-radius: var(--radius-sm);
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--ink-primary);
		transition: border-color var(--dur-2), background var(--dur-2), transform var(--dur-2) var(--ease-out);
	}
	.prov:hover {
		border-color: var(--border-strong);
		background: var(--surface-canvas);
		transform: translateY(-1px);
		box-shadow: 0 6px 16px -10px rgba(41, 52, 72, 0.35);
	}
	.prov.soon {
		border-color: var(--border-strong);
		background: var(--surface-canvas);
	}
	.prov:active {
		transform: translateY(1px);
	}
	.prov svg {
		width: 18px;
		height: 18px;
		flex: none;
	}
	.prov.proton.active {
		border-color: #6d4aff;
		box-shadow: 0 0 0 3px rgba(109, 74, 255, 0.1);
	}
	.role {
		margin-top: 22px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.or {
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 22px 0 18px;
		font-family: var(--font-mono);
		font-size: 10.5px;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-faint);
	}
	.or::before,
	.or::after {
		content: '';
		flex: 1;
		border-top: var(--hairline);
	}
	.email,
	.proton-panel {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.proton-panel {
		margin-top: 18px;
		padding: 18px;
		border: 1px solid rgba(109, 74, 255, 0.25);
		border-radius: var(--radius-md);
		background: linear-gradient(180deg, rgba(109, 74, 255, 0.04), transparent 50%);
		animation: open 600ms var(--ease-expo);
	}
	@keyframes open {
		from {
			opacity: 0;
			transform: translateY(-8px);
		}
	}
	.link-panel {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 18px;
		border: 1px solid var(--border-hairline);
		border-radius: var(--radius-md);
		animation: open 600ms var(--ease-expo);
	}
	.link-foot {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		font-size: var(--fs-xs);
		color: var(--ink-muted);
	}
	.linkish {
		font: inherit;
		color: inherit;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.pp-head {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.pp-sub {
		font-size: var(--fs-xs);
		color: var(--ink-muted);
	}
	.label-row {
		display: flex;
		justify-content: space-between;
	}
	.pw {
		position: relative;
		display: block;
	}
	.pw .input {
		padding-right: 56px;
	}
	.show {
		position: absolute;
		right: 10px;
		top: 50%;
		transform: translateY(-50%);
		font-size: 11px;
		color: var(--ink-muted);
	}
	.meter {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 4px;
	}
	.meter span {
		height: 3px;
		border-radius: 2px;
		background: var(--surface-sunken);
		transition: background 300ms;
	}
	.meter span.on.s1 {
		background: var(--status-crimson);
	}
	.meter span.on.s2 {
		background: var(--status-terracotta);
	}
	.meter span.on.s3,
	.meter span.on.s4 {
		background: var(--brand-emerald);
	}
	.full {
		width: 100%;
	}
	.toggle {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 12px;
		align-items: start;
		cursor: pointer;
	}
	.toggle.disabled {
		opacity: 0.55;
		cursor: default;
	}
	.toggle input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.toggle > span:last-child {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.sw {
		position: relative;
		width: 34px;
		height: 20px;
		border-radius: 10px;
		background: var(--surface-sunken);
		transition: background 300ms;
		margin-top: 1px;
	}
	.sw::after {
		content: '';
		position: absolute;
		top: 2px;
		left: 2px;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
		transition: transform 400ms var(--ease-expo);
	}
	.toggle input:checked + .sw {
		background: var(--brand-emerald);
	}
	.toggle input:checked + .sw::after {
		transform: translateX(14px);
	}
	.toggle input:focus-visible + .sw {
		outline: 2px solid var(--brand-emerald);
		outline-offset: 2px;
	}
	.linkbtn {
		margin-left: 6px;
		text-decoration: underline;
		font-size: inherit;
		color: var(--ink-primary);
	}
	.err {
		margin-top: 14px;
		padding: 10px 12px;
		font-size: var(--fs-xs);
		color: var(--status-crimson);
		background: var(--status-crimson-tint);
		border-radius: var(--radius-sm);
	}
	.sent {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 16px;
		animation: open 700ms var(--ease-expo);
	}
	.sent h2 {
		font-size: 1.8rem;
	}
	.sent p {
		font-size: var(--fs-sm);
	}
	.env {
		position: relative;
		width: 64px;
	}
	.env svg {
		fill: var(--surface-card);
		stroke: var(--ink-primary);
		stroke-width: 1.2;
	}
	.lock {
		position: absolute;
		right: -10px;
		bottom: -6px;
		font-size: 9px;
		background: var(--brand-emerald);
		color: #fff;
		padding: 2px 5px;
		border-radius: 3px;
	}
</style>
