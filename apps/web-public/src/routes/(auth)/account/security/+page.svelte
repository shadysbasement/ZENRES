<script lang="ts">
	import { onMount } from 'svelte';
	import { api, enrollPasskey, APP_URL } from '$lib/auth';
	import OtpInput from '$lib/components/OtpInput.svelte';

	let { data } = $props();

	type Status = { email: string; email_otp: boolean; totp_enabled: boolean; totp_enabled_at?: string; backup_remaining: number; passkeys: number; totp_available: boolean };
	let status = $state<Status | null>(null);
	let loadError = $state('');

	// Authenticator enrolment wizard: scan → confirm → save codes.
	let stage = $state<'idle' | 'scan' | 'codes' | 'disable' | 'regen'>('idle');
	let qrSvg = $state('');
	let secret = $state('');
	let code = $state('');
	let invalid = $state(false);
	let busy = $state(false);
	let error = $state('');
	let backupCodes = $state<string[]>([]);
	let copied = $state(false);
	let saved = $state(false);
	let passkeyMsg = $state('');

	async function load() {
		const r = await api<Status>('mfa', undefined, 'GET');
		if (r.ok) status = r.data;
		else loadError = r.status === 401 ? 'Your session ended. Sign in again.' : 'Security settings are temporarily unavailable.';
	}
	onMount(load);

	async function beginSetup() {
		error = '';
		busy = true;
		const r = await api<{ secret: string; otpauth_uri: string }>('mfa/totp/setup', {});
		busy = false;
		if (!r.ok) return void (error = r.error === 'mfa_unavailable' ? 'Authenticator apps are not enabled on this server yet.' : 'Could not start setup.');
		secret = r.data.secret;
		const QR = await import('qrcode');
		qrSvg = await QR.toString(r.data.otpauth_uri, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#00000000' } });
		code = '';
		stage = 'scan';
	}

	async function confirm(c = code) {
		if (busy) return;
		busy = true;
		invalid = false;
		error = '';
		const r = await api<{ backup_codes: string[] }>('mfa/totp/enable', { code: c });
		busy = false;
		if (!r.ok) {
			invalid = true;
			error = r.error === 'invalid_code' ? 'That code didn’t match. Make sure your phone’s clock is set automatically, then try the next code.' : 'Could not turn on two-factor authentication.';
			return;
		}
		backupCodes = r.data.backup_codes;
		saved = false;
		stage = 'codes';
		await load();
	}

	async function disable(c = code) {
		busy = true;
		invalid = false;
		error = '';
		const r = await api('mfa/totp/disable', { code: c });
		busy = false;
		if (!r.ok) {
			invalid = true;
			return void (error = 'Enter a current code from your authenticator app, or one unused backup code.');
		}
		stage = 'idle';
		await load();
	}

	async function regenerate(c = code) {
		busy = true;
		invalid = false;
		error = '';
		const r = await api<{ backup_codes: string[] }>('mfa/backup-codes', { code: c });
		busy = false;
		if (!r.ok) {
			invalid = true;
			return void (error = 'Enter a current code from your authenticator app.');
		}
		backupCodes = r.data.backup_codes;
		saved = false;
		stage = 'codes';
		await load();
	}

	async function copyCodes() {
		await navigator.clipboard.writeText(backupCodes.join('\n'));
		copied = true;
		saved = true;
		setTimeout(() => (copied = false), 1800);
	}

	function downloadCodes() {
		const text = `ZENRES backup codes for ${status?.email ?? data.user.email}\nGenerated ${new Date().toLocaleString()}\nEach code works once.\n\n${backupCodes.join('\n')}\n`;
		const a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
		a.download = 'zenres-backup-codes.txt';
		a.click();
		URL.revokeObjectURL(a.href);
		saved = true;
	}

	async function addPasskey() {
		passkeyMsg = '';
		const r = await enrollPasskey();
		passkeyMsg = r.ok ? 'Passkey saved. You can now sign in with it.' : r.error === 'cancelled' ? '' : 'Could not save the passkey.';
		if (r.ok) await load();
	}

	function reset() {
		stage = 'idle';
		code = '';
		error = '';
		invalid = false;
	}
</script>

<svelte:head><title>Security — ZENRES</title></svelte:head>

<div class="sec">
	<header>
		<span class="eyebrow">Account security</span>
		<h1>Keep your workspace <span class="serif">yours.</span></h1>
		<p class="lede">Signed in as <strong>{data.user.email}</strong>. An authenticator app adds a second step that works offline.</p>
	</header>

	{#if loadError}
		<p class="err" role="alert">{loadError} <a href="/login?next=/account/security">Sign in</a></p>
	{:else if !status}
		<div class="skeleton" aria-hidden="true"><span></span><span></span><span></span></div>
	{:else}
		<!-- Authenticator app -->
		<section class="card" class:on={status.totp_enabled}>
			<div class="row">
				<div class="glyph" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M12 9v3l2 1.5" /><circle cx="12" cy="12" r="4" /></svg></div>
				<div class="grow">
					<h2>Authenticator app</h2>
					<p>Google Authenticator, Microsoft Authenticator, Authy, 1Password, Bitwarden or Proton Pass.</p>
				</div>
				<span class="state" class:ok={status.totp_enabled}>{status.totp_enabled ? 'On' : 'Off'}</span>
			</div>

			{#if stage === 'idle'}
				<div class="actions">
					{#if status.totp_enabled}
						<button class="btn btn-sm" onclick={() => ((stage = 'regen'), (code = ''))}>New backup codes</button>
						<button class="btn btn-sm btn-ghost danger" onclick={() => ((stage = 'disable'), (code = ''))}>Turn off</button>
						<span class="meta mono">{status.backup_remaining} backup code{status.backup_remaining === 1 ? '' : 's'} left</span>
					{:else if status.totp_available}
						<button class="btn btn-primary btn-sm" onclick={beginSetup} disabled={busy}>{busy ? 'Preparing…' : 'Set up authenticator'} <span class="arrow">→</span></button>
					{:else}
						<span class="meta">Not enabled on this server yet (MFA_ENCRYPTION_KEY).</span>
					{/if}
				</div>
			{:else if stage === 'scan'}
				<div class="wizard">
					<ol class="steps mono" aria-label="Progress"><li class="cur">1 Scan</li><li>2 Confirm</li><li>3 Save codes</li></ol>
					<div class="scan">
						<div class="qr" aria-label="QR code for your authenticator app">{@html qrSvg}</div>
						<div class="scan-text">
							<p>Open your authenticator app, tap <strong>+</strong> and scan this code.</p>
							<details>
								<summary>Can't scan? Enter this key</summary>
								<code class="key mono">{secret}</code>
								<span class="hint">Time-based · 6 digits · 30 seconds</span>
							</details>
							<p class="label">Then enter the 6-digit code it shows</p>
							<OtpInput bind:value={code} {invalid} disabled={busy} oncomplete={(c) => confirm(c)} />
						</div>
					</div>
					<div class="actions">
						<button class="btn btn-primary btn-sm" onclick={() => confirm()} disabled={busy || code.length < 6}>{busy ? 'Checking…' : 'Turn on'}</button>
						<button class="btn btn-ghost btn-sm" onclick={reset}>Cancel</button>
					</div>
				</div>
			{:else if stage === 'codes'}
				<div class="wizard">
					<ol class="steps mono"><li class="done">1 Scan</li><li class="done">2 Confirm</li><li class="cur">3 Save codes</li></ol>
					<p>Save these backup codes somewhere safe — a password manager is ideal. Each one signs you in once if you lose your phone. <strong>They won't be shown again.</strong></p>
					<ul class="codes mono" role="list">{#each backupCodes as c, i (c)}<li style="--i:{i}">{c}</li>{/each}</ul>
					<div class="actions">
						<button class="btn btn-sm" onclick={copyCodes}>{copied ? 'Copied ✓' : 'Copy all'}</button>
						<button class="btn btn-sm" onclick={downloadCodes}>Download .txt</button>
						<button class="btn btn-primary btn-sm" disabled={!saved} onclick={reset} title={saved ? '' : 'Copy or download the codes first'}>I've saved them</button>
					</div>
				</div>
			{:else}
				<div class="wizard">
					<p>{stage === 'disable' ? 'To turn off the authenticator, enter a current code from it (or one backup code).' : 'Enter a current code from your authenticator to replace all backup codes.'}</p>
					{#if stage === 'disable'}
						<input class="input mono backup" bind:value={code} placeholder="123456 or XXXXX-XXXXX" autocomplete="one-time-code" />
					{:else}
						<OtpInput bind:value={code} {invalid} disabled={busy} oncomplete={(c) => regenerate(c)} />
					{/if}
					<div class="actions">
						<button class="btn btn-sm {stage === 'disable' ? 'danger-solid' : 'btn-primary'}" disabled={busy || code.trim().length < 6} onclick={() => (stage === 'disable' ? disable() : regenerate())}>
							{busy ? 'Checking…' : stage === 'disable' ? 'Turn off authenticator' : 'Generate new codes'}
						</button>
						<button class="btn btn-ghost btn-sm" onclick={reset}>Cancel</button>
					</div>
				</div>
			{/if}
			{#if error}<p class="err" role="alert">{error}</p>{/if}
		</section>

		<!-- Email codes -->
		<section class="card" class:on={status.email_otp}>
			<div class="row">
				<div class="glyph" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 6.5 12 13l8.5-6.5" /></svg></div>
				<div class="grow">
					<h2>Email one-time codes</h2>
					<p>{#if status.email_otp}{status.totp_enabled ? 'Fallback codes are sent to' : 'Sent to'} <strong>{status.email}</strong>{status.totp_enabled ? '.' : ' when you sign in with a password.'}{:else}Email codes are temporarily unavailable. Use an enrolled authenticator or passkey to sign in.{/if}</p>
				</div>
				<span class="state" class:ok={status.email_otp}>{status.email_otp ? 'Available' : 'Unavailable'}</span>
			</div>
		</section>

		<!-- Passkeys -->
		<section class="card" class:on={status.passkeys > 0}>
			<div class="row">
				<div class="glyph" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="4" /><path d="M11.5 11 21 20.5M17 16.5l2-2M19 18.5l2-2" /></svg></div>
				<div class="grow">
					<h2>Passkeys</h2>
					<p>Sign in with Face ID, Touch ID, Windows Hello or Proton Pass — phishing-resistant, no code needed.</p>
				</div>
				<span class="state" class:ok={status.passkeys > 0}>{status.passkeys > 0 ? `${status.passkeys} saved` : 'None'}</span>
			</div>
			<div class="actions"><button class="btn btn-sm" onclick={addPasskey}>Add a passkey</button>{#if passkeyMsg}<span class="meta">{passkeyMsg}</span>{/if}</div>
		</section>

		<div class="links">
			<a class="link-u" href="/billing">Membership & billing</a>
			<a class="link-u" href="{APP_URL}/dashboard">Back to workspace →</a>
		</div>
	{/if}
</div>

<style>
	.sec {
		display: flex;
		flex-direction: column;
		gap: 18px;
		animation: in 600ms var(--ease-expo) both;
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
	header {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-bottom: 6px;
	}
	h1 {
		font-size: clamp(1.9rem, 3vw, 2.5rem);
		letter-spacing: -0.035em;
		line-height: 1.05;
	}
	.lede {
		font-size: var(--fs-sm);
		color: var(--ink-secondary);
	}
	.card {
		border: 1px solid var(--border-hairline, #e3e3e7);
		border-radius: 16px;
		padding: 18px;
		background: var(--surface-card);
		display: flex;
		flex-direction: column;
		gap: 14px;
		transition: border-color 300ms;
	}
	.card.on {
		border-color: color-mix(in srgb, var(--brand-emerald, #2f7d62) 35%, transparent);
	}
	.row {
		display: flex;
		gap: 14px;
		align-items: flex-start;
	}
	.grow {
		flex: 1;
		min-width: 0;
	}
	h2 {
		font-size: 1rem;
		letter-spacing: -0.01em;
	}
	.row p {
		font-size: 13px;
		color: var(--ink-muted);
		margin-top: 2px;
	}
	.glyph {
		flex: none;
		width: 40px;
		height: 40px;
		border-radius: 12px;
		display: grid;
		place-items: center;
		background: var(--surface-canvas, #f5f5f6);
	}
	.glyph svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: var(--ink-primary);
		stroke-width: 1.6;
		stroke-linecap: round;
	}
	.state {
		flex: none;
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.04em;
		padding: 4px 10px;
		border-radius: 999px;
		background: var(--surface-sunken, #ececef);
		color: var(--ink-muted);
	}
	.state.ok {
		background: color-mix(in srgb, var(--brand-emerald, #2f7d62) 12%, transparent);
		color: var(--brand-emerald, #2f7d62);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.meta {
		font-size: 12px;
		color: var(--ink-muted);
	}
	.danger {
		color: var(--status-crimson);
	}
	.danger-solid {
		background: var(--status-crimson);
		color: #fff;
	}
	.wizard {
		display: flex;
		flex-direction: column;
		gap: 14px;
		animation: in 450ms var(--ease-expo) both;
	}
	.wizard > p {
		font-size: 13.5px;
		line-height: 1.55;
	}
	.steps {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		font-size: 11px;
		list-style: none;
		padding: 0;
	}
	.steps li {
		white-space: nowrap;
		padding: 4px 9px;
		border-radius: 999px;
		background: var(--surface-sunken, #ececef);
		color: var(--ink-faint);
	}
	.steps li.cur {
		background: var(--ink-primary);
		color: #fff;
	}
	.steps li.done {
		color: var(--brand-emerald, #2f7d62);
	}
	.scan {
		display: grid;
		grid-template-columns: 168px 1fr;
		gap: 20px;
		align-items: start;
	}
	.qr {
		padding: 12px;
		border-radius: 14px;
		background: #fff;
		border: 1px solid var(--border-hairline, #e3e3e7);
		animation: qr 700ms var(--ease-expo) both;
	}
	@keyframes qr {
		from {
			opacity: 0;
			transform: scale(0.92);
			filter: blur(4px);
		}
	}
	.qr :global(svg) {
		display: block;
		width: 100%;
		height: auto;
	}
	.scan-text {
		display: flex;
		flex-direction: column;
		gap: 12px;
		font-size: 13.5px;
	}
	details summary {
		cursor: pointer;
		font-size: 12.5px;
		color: var(--ink-muted);
	}
	.key {
		display: block;
		margin-top: 8px;
		padding: 10px 12px;
		border-radius: 10px;
		background: var(--surface-canvas, #f5f5f6);
		font-size: 13px;
		letter-spacing: 0.08em;
		word-break: break-all;
		user-select: all;
	}
	.codes {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 6px 14px;
		padding: 14px;
		border-radius: 12px;
		background: var(--surface-canvas, #f5f5f6);
		font-size: 14px;
		letter-spacing: 0.06em;
	}
	.codes li {
		animation: in 400ms var(--ease-expo) both;
		animation-delay: calc(var(--i) * 35ms);
	}
	.backup {
		max-width: 320px;
		letter-spacing: 0.1em;
	}
	.err {
		padding: 10px 12px;
		font-size: var(--fs-xs);
		color: var(--status-crimson);
		background: var(--status-crimson-tint);
		border-radius: var(--radius-sm);
	}
	.skeleton {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.skeleton span {
		height: 92px;
		border-radius: 16px;
		background: linear-gradient(90deg, var(--surface-sunken, #ececef), var(--surface-canvas, #f5f5f6), var(--surface-sunken, #ececef));
		background-size: 200% 100%;
		animation: shimmer 1.4s linear infinite;
	}
	@keyframes shimmer {
		to {
			background-position: -200% 0;
		}
	}
	.links {
		display: flex;
		justify-content: space-between;
		font-size: 13px;
		margin-top: 4px;
	}
	@media (max-width: 560px) {
		.scan {
			grid-template-columns: 1fr;
		}
		.qr {
			max-width: 200px;
		}
	}
</style>
