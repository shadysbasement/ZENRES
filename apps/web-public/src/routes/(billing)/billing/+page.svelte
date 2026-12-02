<script lang="ts">
	import { onMount } from 'svelte';
	import { billing } from '$lib/auth';

	type Sub = { tier: string; tier_label: string; cycle: string; status: string; trial_ends_at?: string; current_period_end?: string; autopay: boolean };
	type Pay = { id: string; reference: string; payment_id: string; plan_label: string; cycle: string; currency: string; amount_minor: number; tax_minor: number; method: string; status: string; failure_reason: string; created_at: string; paid_at?: string };
	let sub = $state<Sub | null>(null);
	let payments = $state<Pay[]>([]);
	let orgName = $state('');
	let error = $state('');

	onMount(async () => {
		const r = await billing<{ subscription: Sub; payments: Pay[]; org: { name: string } }>('summary', undefined, 'GET');
		if (r.ok) {
			sub = r.data.subscription;
			payments = r.data.payments;
			orgName = r.data.org.name;
		} else error = r.status === 401 ? 'Your session ended. Sign in again.' : 'Billing is temporarily unavailable.';
	});

	const daysLeft = (iso?: string) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : 0);
	const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
	const money = (minor: number, c: string) =>
		`${{ INR: '₹', USD: '$', EUR: '€' }[c] ?? ''}${(minor / 100).toLocaleString(c === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
	const STATUS: Record<string, string> = { trialing: 'Free trial', active: 'Active', past_due: 'Payment due', cancelled: 'Cancelled', expired: 'Trial ended' };
	const METHOD: Record<string, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay later', international: 'International card', bank_transfer: 'Bank transfer' };
</script>

<svelte:head><title>Billing — ZENRES</title></svelte:head>

<header class="head">
	<span class="eyebrow">Billing · {orgName}</span>
	<h1>Membership & <span class="serif">payments.</span></h1>
</header>

{#if error}
	<p class="err">{error} <a href="/login?next=/billing">Sign in</a></p>
{:else if !sub}
	<div class="skeleton" aria-hidden="true"></div>
{:else}
	<section class="plan" class:warn={sub.status === 'expired' || sub.status === 'past_due'}>
		<div>
			<span class="status">{STATUS[sub.status] ?? sub.status}</span>
			<h2>{sub.tier_label}</h2>
			<p>
				{#if sub.status === 'trialing'}{daysLeft(sub.trial_ends_at)} days left in your free trial — ends {date(sub.trial_ends_at)}.
				{:else if sub.status === 'active'}{sub.cycle === 'annual' ? 'Annual' : 'Monthly'} plan · paid until {date(sub.current_period_end)}{sub.autopay ? ' · renews automatically' : ''}.
				{:else if sub.status === 'expired'}Your trial has ended. Choose a plan to keep your workspace running.
				{:else if sub.status === 'past_due'}Your last period ended on {date(sub.current_period_end)}. Renew to avoid interruption.
				{:else}This plan was cancelled.{/if}
			</p>
		</div>
		<div class="cta">
			<a class="btn btn-primary" href="/billing/checkout?plan={sub.tier}&cycle={sub.cycle}">{sub.status === 'active' ? 'Renew or change plan' : 'Choose a plan'} <span class="arrow">→</span></a>
		</div>
	</section>

	<section class="hist">
		<h2>Payment history</h2>
		{#if payments.length === 0}
			<p class="muted">No payments yet.</p>
		{:else}
			<div class="table" role="table">
				<div class="tr th" role="row"><span>Date</span><span>Plan</span><span>Method</span><span>Amount</span><span>Status</span><span>Reference</span></div>
				{#each payments as p, i (p.id)}
					<div class="tr" role="row" style="--i:{i}">
						<span>{date(p.paid_at ?? p.created_at)}</span>
						<span>{p.plan_label} · {p.cycle}</span>
						<span>{METHOD[p.method] ?? p.method ?? '—'}</span>
						<span class="mono">{money(p.amount_minor, p.currency)}</span>
						<span><i class="dot {p.status}"></i>{p.status === 'awaiting_transfer' ? 'Awaiting transfer' : p.status}</span>
						<span class="mono small" title={p.failure_reason || ''}>{p.payment_id || p.reference}</span>
					</div>
				{/each}
			</div>
		{/if}
	</section>
{/if}

<style>
	.head {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-bottom: 24px;
	}
	h1 {
		font-size: clamp(2rem, 3.6vw, 3rem);
		letter-spacing: -0.04em;
	}
	.plan {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 20px;
		flex-wrap: wrap;
		padding: 24px;
		border-radius: 20px;
		background: var(--surface-card);
		border: 1px solid var(--border-hairline, #e3e3e7);
		animation: rise 600ms var(--ease-expo) both;
	}
	.plan.warn {
		border-color: var(--status-terracotta, #c2703d);
	}
	.plan h2 {
		font-size: 1.6rem;
		letter-spacing: -0.03em;
		margin: 6px 0;
	}
	.plan p {
		font-size: 14px;
		color: var(--ink-secondary);
	}
	.status {
		font-size: 11px;
		font-weight: 600;
		padding: 4px 10px;
		border-radius: 999px;
		background: var(--surface-sunken, #ececef);
	}
	.hist {
		margin-top: 28px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.hist h2 {
		font-size: 1.05rem;
	}
	.table {
		border-radius: 16px;
		overflow: hidden;
		border: 1px solid var(--border-hairline, #e3e3e7);
		background: var(--surface-card);
	}
	.tr {
		display: grid;
		grid-template-columns: 1fr 1.4fr 1fr 1fr 1fr 1.4fr;
		gap: 10px;
		padding: 12px 16px;
		font-size: 13px;
		border-top: 1px solid var(--border-hairline, #e3e3e7);
		animation: rise 400ms var(--ease-expo) both;
		animation-delay: calc(var(--i, 0) * 40ms);
	}
	.th {
		border-top: none;
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ink-faint);
		background: var(--surface-canvas, #f5f5f6);
	}
	.small {
		font-size: 11px;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.dot {
		display: inline-block;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		margin-right: 6px;
		background: var(--ink-faint);
	}
	.dot.paid {
		background: var(--brand-emerald, #2f7d62);
	}
	.dot.failed {
		background: var(--status-crimson);
	}
	.dot.awaiting_transfer {
		background: var(--status-terracotta, #c2703d);
	}
	.muted {
		color: var(--ink-muted);
		font-size: 13px;
	}
	.err {
		color: var(--status-crimson);
	}
	.skeleton {
		height: 140px;
		border-radius: 20px;
		background: var(--surface-sunken, #ececef);
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
	@media (max-width: 760px) {
		.tr {
			grid-template-columns: 1fr 1fr;
		}
		.th {
			display: none;
		}
	}
</style>
