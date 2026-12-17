<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { api } from '$lib/auth';
	import OtpInput from './OtpInput.svelte';
	import { SUPPORT_EMAIL } from '$lib/support/contact';

	export type MfaMethod = 'totp' | 'email' | 'backup';
	interface Props {
		challenge: string;
		methods: MfaMethod[];
		purpose: 'login' | 'verify_email';
		emailHint?: string;
		emailSent?: boolean;
		emailAvailable?: boolean;
		onsuccess: (data: { onboarded?: boolean; backup_remaining?: number }) => void;
		oncancel?: () => void;
	}
	let { challenge, methods, purpose, emailHint = 'your inbox', emailSent = false, emailAvailable = true, onsuccess, oncancel }: Props = $props();

	const usableMethods = $derived(methods.filter((m) => m !== 'email' || emailAvailable));
	let method = $state<MfaMethod>(untrack(() => methods.find((m) => m !== 'email' || emailAvailable) ?? 'email'));
	let code = $state('');
	let backup = $state('');
	let busy = $state(false);
	let invalid = $state(false);
	let error = $state('');
	let attemptsLeft = $state<number | null>(null);
	let cooldown = $state(0);
	let sentOnce = $state(untrack(() => emailSent && emailAvailable));
	let otp: OtpInput | undefined = $state();

	const LABEL: Record<MfaMethod, string> = { totp: 'Authenticator app', email: 'Email code', backup: 'Backup code' };
	const ERR: Record<string, string> = {
		invalid_code: 'That code didn’t match. Check it and try again.',
		challenge_expired: 'This sign-in step expired. Start again.',
		challenge_invalid: 'This sign-in step expired. Start again.',
		too_many_attempts: 'Too many wrong codes. Start again to get a new one.',
		resend_cooldown: 'Please wait a few seconds before asking for another code.',
		email_delivery_unavailable: 'Email sign-in codes are temporarily unavailable.',
		email_send_failed: 'We could not send the email. Please try again later.',
		rate_limited: 'Too many attempts. Wait a few minutes and try again.',
		network: 'Network error. Check your connection and retry.'
	};

	let timer: ReturnType<typeof setInterval> | undefined;
	function startCooldown(s = 30) {
		cooldown = s;
		clearInterval(timer);
		timer = setInterval(() => {
			cooldown = Math.max(0, cooldown - 1);
			if (!cooldown) clearInterval(timer);
		}, 1000);
	}

	onMount(() => {
		if (sentOnce) startCooldown();
		otp?.focus();
		return () => clearInterval(timer);
	});

	async function sendEmail() {
		error = '';
		if (!emailAvailable) return void (error = ERR.email_delivery_unavailable);
		busy = true;
		const r = await api<{ cooldown_seconds: number; email_hint: string }>(purpose === 'verify_email' ? 'verify-email/resend' : 'mfa/email', { challenge });
		busy = false;
		if (r.ok) {
			sentOnce = true;
			emailHint = r.data.email_hint ?? emailHint;
			startCooldown(r.data.cooldown_seconds ?? 30);
			otp?.clear();
		} else error = ERR[r.error] ?? 'Could not send a code. Try again shortly.';
	}

	async function switchTo(m: MfaMethod) {
		if (m === 'email' && !emailAvailable) return;
		method = m;
		code = backup = '';
		error = '';
		invalid = false;
		if (m === 'email' && !sentOnce) await sendEmail();
		setTimeout(() => otp?.focus(), 30);
	}

	async function submit(value = method === 'backup' ? backup : code) {
		if (busy) return;
		if (method === 'email' && !emailAvailable) return;
		error = '';
		invalid = false;
		busy = true;
		const r = await api<{ onboarded?: boolean; backup_remaining?: number }>('mfa/verify', { challenge, method, code: value });
		busy = false;
		if (r.ok) {
			onsuccess(r.data);
			return;
		}
		invalid = true;
		error = ERR[r.error] ?? 'Verification failed. Please try again.';
		if (r.error === 'invalid_code') {
			attemptsLeft = typeof r.body?.attempts_left === 'number' ? r.body.attempts_left : null;
			if (method !== 'backup') setTimeout(() => otp?.clear(), 420);
		}
	}
</script>

<div class="mfa">
	<div class="icon" aria-hidden="true">
		{#if method === 'totp'}
			<svg viewBox="0 0 48 48"><rect x="12" y="4" width="24" height="40" rx="5" /><circle cx="24" cy="24" r="7" class="ring" /><path d="M24 20v4l3 2" /></svg>
		{:else if method === 'backup'}
			<svg viewBox="0 0 48 48"><rect x="6" y="14" width="36" height="24" rx="4" /><path d="M14 22h8M14 28h20M30 22h4" /></svg>
		{:else}
			<svg viewBox="0 0 48 48"><rect x="5" y="10" width="38" height="28" rx="4" /><path d="M6 12l18 14 18-14" class="flap" /></svg>
		{/if}
	</div>

	<h2>
		{#if purpose === 'verify_email'}Confirm your email
		{:else if method === 'totp'}Enter your authenticator code
		{:else if method === 'backup'}Use a backup code
		{:else}Check your email{/if}
	</h2>
	<p class="lede">
		{#if method === 'totp'}Open Google Authenticator, Microsoft Authenticator, Authy, 1Password or Proton Pass and enter the 6-digit code for <strong>ZENRES</strong>.
		{:else if method === 'backup'}Enter one of the 10 backup codes you saved when you turned on two-factor authentication. Each works once.
		{:else if !emailAvailable}Email sign-in codes are temporarily unavailable. Passkey sign-in still works if you have one. Need help? <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>.
		{:else if sentOnce}We sent a 6-digit code to <strong>{emailHint}</strong>. It expires in 10 minutes.
		{:else}We'll email a 6-digit code to <strong>{emailHint}</strong>.{/if}
	</p>

	{#if usableMethods.length > 1}
		<div class="tabs" role="tablist" aria-label="Verification method">
			{#each usableMethods as m (m)}
				<button role="tab" type="button" aria-selected={method === m} class:on={method === m} onclick={() => switchTo(m)}>{LABEL[m]}</button>
			{/each}
		</div>
	{/if}

	{#if method !== 'email' || emailAvailable}<form
		onsubmit={(e) => {
			e.preventDefault();
			submit();
		}}
	>
		{#key method}
			<div class="field-swap">
				{#if method === 'backup'}
					<input class="input mono backup" bind:value={backup} placeholder="XXXXX-XXXXX" autocomplete="off" spellcheck="false" aria-label="Backup code" />
				{:else}
					<OtpInput bind:this={otp} bind:value={code} {invalid} disabled={busy} oncomplete={(c) => submit(c)} label={LABEL[method]} />
				{/if}
			</div>
		{/key}

		<button class="btn btn-primary btn-lg full" disabled={busy || (method === 'backup' ? backup.trim().length < 10 : code.length < 6)}>
			{busy ? 'Checking…' : purpose === 'verify_email' ? 'Verify & continue' : 'Verify & sign in'} <span class="arrow">→</span>
		</button>
	</form>{/if}

	{#if error}<p class="err" role="alert">{error}{#if attemptsLeft !== null && attemptsLeft > 0} {attemptsLeft} attempt{attemptsLeft === 1 ? '' : 's'} left.{/if}</p>{/if}

	<div class="foot">
		{#if method === 'email' && emailAvailable}
			<button type="button" class="linkbtn" disabled={busy || cooldown > 0} onclick={sendEmail}>
				{cooldown > 0 ? `Resend code in ${cooldown}s` : sentOnce ? 'Resend code' : 'Send code'}
			</button>
		{/if}
		{#if oncancel}<button type="button" class="linkbtn muted" onclick={oncancel}>{purpose === 'verify_email' ? 'Use a different email' : 'Back to sign in'}</button>{/if}
	</div>
</div>

<style>
	.mfa {
		display: flex;
		flex-direction: column;
		gap: 18px;
		animation: enter 600ms var(--ease-expo) both;
	}
	@keyframes enter {
		from {
			opacity: 0;
			transform: translateY(12px);
		}
	}
	.icon svg {
		width: 52px;
		height: 52px;
		fill: var(--surface-card);
		stroke: var(--ink-primary);
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.icon .flap {
		fill: none;
		stroke-dasharray: 60;
		animation: draw 900ms var(--ease-expo) both 150ms;
	}
	.icon .ring {
		fill: none;
		stroke-dasharray: 44;
		animation: draw 1.2s var(--ease-expo) both 150ms;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 60;
		}
	}
	h2 {
		font-size: clamp(1.6rem, 2.6vw, 2rem);
		letter-spacing: -0.03em;
		line-height: 1.1;
	}
	.lede {
		font-size: var(--fs-sm);
		color: var(--ink-secondary);
		line-height: 1.55;
	}
	.tabs {
		display: flex;
		gap: 4px;
		padding: 4px;
		border-radius: 12px;
		background: var(--surface-sunken, #ececef);
	}
	.tabs button {
		flex: 1;
		padding: 8px 10px;
		border-radius: 9px;
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-muted);
		transition:
			background 250ms,
			color 250ms,
			box-shadow 250ms;
	}
	.tabs button.on {
		background: var(--surface-card);
		color: var(--ink-primary);
		box-shadow: 0 1px 3px rgba(17, 17, 17, 0.08);
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.field-swap {
		animation: enter 400ms var(--ease-expo) both;
	}
	.backup {
		width: 100%;
		text-align: center;
		letter-spacing: 0.18em;
		font-size: 1.1rem;
		text-transform: uppercase;
	}
	.full {
		width: 100%;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	.linkbtn {
		font-size: 13px;
		text-decoration: underline;
		text-underline-offset: 3px;
		color: var(--ink-primary);
	}
	.linkbtn:disabled {
		color: var(--ink-faint);
		text-decoration: none;
		cursor: default;
	}
	.linkbtn.muted {
		color: var(--ink-muted);
	}
	.err {
		padding: 10px 12px;
		font-size: var(--fs-xs);
		color: var(--status-crimson);
		background: var(--status-crimson-tint);
		border-radius: var(--radius-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.mfa,
		.field-swap,
		.icon * {
			animation: none;
		}
	}
</style>
