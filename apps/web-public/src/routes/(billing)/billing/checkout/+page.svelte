<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly, fade, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { page } from '$app/state';
	import { billing, APP_URL } from '$lib/auth';
	import { TIERS } from '$lib/content';
	import { SUPPORT_EMAIL } from '$lib/support/contact';

	type Plan = 'starter' | 'growth' | 'importer_hub';
	type Cycle = 'monthly' | 'annual';
	type Ccy = 'INR' | 'USD' | 'EUR';
	type Method = 'upi' | 'card' | 'netbanking' | 'wallet' | 'emi' | 'paylater' | 'international' | 'bank_transfer';

	const qp = page.url.searchParams;
	const isPlan = (p: string | null): p is Plan => p === 'starter' || p === 'growth' || p === 'importer_hub';
	const savedMode = typeof localStorage !== 'undefined' ? localStorage.getItem('zr-mode') : null;

	let plan = $state<Plan>(isPlan(qp.get('plan')) ? (qp.get('plan') as Plan) : 'growth');
	let cycle = $state<Cycle>(qp.get('cycle') === 'monthly' ? 'monthly' : 'annual');
	let currency = $state<Ccy>((['INR', 'USD', 'EUR'] as const).find((c) => c === qp.get('currency')?.toUpperCase()) ?? (savedMode === 'international' ? 'USD' : 'INR'));
	let method = $state<Method>(untrack(() => (currency === 'INR' ? 'upi' : 'international')));
	let autopay = $state(false);
	let billingName = $state(page.data.user?.org?.name ?? '');
	let gstin = $state('');

	let phase = $state<'form' | 'paying' | 'sandbox' | 'success' | 'invoice'>('form');
	let error = $state('');
	let result = $state<{ tier_label?: string; current_period_end?: string; redirect?: string }>({});
	let invoice = $state<{ invoice: string; amount_minor: number; currency: Ccy; bank_details: string; email_sent: boolean } | null>(null);
	let pending = $state<{ ref: string; kind: 'order' | 'subscription' } | null>(null);

	type PlanRow = Record<string, { subtotal: number; tax: number; total: number }> & { label: string };
	let catalogue = $state<Record<Plan, PlanRow> | null>(null);

	const METHODS: { id: Method; title: string; sub: string; ccy: Ccy[]; autopay?: boolean; icon: string }[] = [
		{ id: 'upi', title: 'UPI', sub: 'GPay · PhonePe · Paytm · BHIM · any UPI app or QR', ccy: ['INR'], autopay: true, icon: 'upi' },
		{ id: 'card', title: 'Debit / credit card', sub: 'Visa · Mastercard · RuPay · Amex · Diners', ccy: ['INR', 'USD', 'EUR'], autopay: true, icon: 'card' },
		{ id: 'netbanking', title: 'Net banking', sub: 'SBI · HDFC · ICICI · Axis · Kotak + 50 banks', ccy: ['INR'], autopay: true, icon: 'bank' },
		{ id: 'wallet', title: 'Wallets', sub: 'Amazon Pay · Paytm · Mobikwik · Airtel', ccy: ['INR'], icon: 'wallet' },
		{ id: 'emi', title: 'EMI', sub: 'Card EMI & cardless EMI (annual plans)', ccy: ['INR'], icon: 'emi' },
		{ id: 'paylater', title: 'Pay later', sub: 'Simpl · LazyPay · ICICI PayLater', ccy: ['INR'], icon: 'later' },
		{ id: 'international', title: 'International card / PayPal', sub: 'Cards issued outside India, Apple Pay, PayPal', ccy: ['USD', 'EUR'], icon: 'globe' },
		{ id: 'bank_transfer', title: 'Bank transfer / invoice', sub: 'NEFT · RTGS · IMPS · SWIFT — activates on receipt', ccy: ['INR', 'USD', 'EUR'], icon: 'invoice' }
	];
	const SYMBOL: Record<Ccy, string> = { INR: '₹', USD: '$', EUR: '€' };
	const LOCALE: Record<Ccy, string> = { INR: 'en-IN', USD: 'en-US', EUR: 'de-DE' };
	const FX: Record<Ccy, number> = { INR: 88, USD: 1, EUR: 0.86 };
	const onlineAvailable = page.data.providers?.billing === true;
	const bankTransferAvailable = page.data.providers?.bank_transfer === true;
	const methodEnabled = (m: Method) => m === 'bank_transfer' ? bankTransferAvailable : onlineAvailable;

	const visibleMethods = $derived(METHODS.filter((m) => m.ccy.includes(currency)));
	const current = $derived(METHODS.find((m) => m.id === method)!);
	const canAutopay = $derived(methodEnabled(method) && !!current?.autopay && method !== 'bank_transfer');
	const tier = $derived(TIERS.find((t) => t.id === plan)!);
	const subscribeHref = $derived(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Subscribe to ${tier.name}`)}`);

	// Server catalogue is the source of truth; local maths only fills the gap while it loads.
	const price = $derived.by(() => {
		const row = catalogue?.[plan]?.[`${currency}_${cycle}`];
		if (row) return row;
		const usd = cycle === 'monthly' ? tier.monthly : tier.annual;
		const subtotal = Math.round(usd * FX[currency]) * 100;
		const tax = currency === 'INR' ? Math.round(subtotal * 0.18) : 0;
		return { subtotal, tax, total: subtotal + tax };
	});
	const fmt = (minor: number) => `${SYMBOL[currency]}${(minor / 100).toLocaleString(LOCALE[currency], { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
	const perMonth = $derived(cycle === 'annual' ? fmt(Math.round(price.total / 12)) : null);
	const gstOk = $derived(!gstin || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin.toUpperCase()));

	// Keep the method valid when the currency changes (UPI is INR-only, international is USD/EUR).
	$effect(() => {
		if (!current?.ccy.includes(currency) || !methodEnabled(method)) method = visibleMethods.find((m) => methodEnabled(m.id))?.id ?? (currency === 'INR' ? 'upi' : 'international');
	});
	$effect(() => {
		if (!canAutopay) autopay = false;
	});

	onMount(async () => {
		const r = await billing<{ plans: Record<Plan, PlanRow> }>('plans', undefined, 'GET');
		if (r.ok) catalogue = r.data.plans;
	});

	function loadRazorpay(): Promise<void> {
		if ((window as unknown as { Razorpay?: unknown }).Razorpay) return Promise.resolve();
		return new Promise((resolve, reject) => {
			const s = document.createElement('script');
			s.src = 'https://checkout.razorpay.com/v1/checkout.js';
			s.onload = () => resolve();
			s.onerror = () => reject(new Error('razorpay_load'));
			document.head.appendChild(s);
		});
	}

	const ERR: Record<string, string> = {
		billing_unavailable: "Online payment isn't available yet. Email support to subscribe.",
		bank_transfer_unavailable: "Bank transfer isn't available yet. Email support to subscribe.",
		method_currency_mismatch: 'That payment method is not available in this currency.',
		invalid_gstin: 'That GSTIN doesn’t look right — it should be 15 characters, e.g. 27AAACD1234F1Z5.',
		provider_error: 'The payment provider did not respond. Please try again.',
		signature_invalid: 'We couldn’t verify that payment, so nothing was charged to your plan. If money left your account it will be refunded automatically.',
		rate_limited: 'Too many attempts. Please wait a few minutes.',
		onboarding_required: 'Finish setting up your workspace first.',
		unauthenticated: 'Your session ended. Sign in again to continue.'
	};

	async function confirm(resp: Record<string, string>) {
		const r = await billing<{ tier_label: string; current_period_end: string; redirect: string }>('confirm', { ...resp, method });
		if (r.ok) {
			result = r.data;
			phase = 'success';
		} else {
			phase = 'form';
			error = ERR[r.error] ?? 'Payment could not be confirmed. Contact support with your payment ID.';
		}
	}

	async function pay() {
		error = '';
		if (!methodEnabled(method)) return void (error = method === 'bank_transfer' ? ERR.bank_transfer_unavailable : ERR.billing_unavailable);
		if (!gstOk) return void (error = ERR.invalid_gstin);
		phase = 'paying';
		const r = await billing<{
			provider: string;
			key: string;
			kind: 'order' | 'subscription';
			order_id?: string;
			subscription_id?: string;
			amount_minor: number;
			currency: Ccy;
			name: string;
			description: string;
			prefill: { name: string; email: string };
			notes: Record<string, string>;
			invoice?: string;
			bank_details?: string;
			email_sent?: boolean;
		}>('checkout', { plan, cycle, currency, method, autopay, gstin: gstin.toUpperCase(), billing_name: billingName });
		if (!r.ok) {
			phase = 'form';
			if (r.status === 401) window.location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
			return void (error = ERR[r.error] ?? 'Could not start checkout. Please try again.');
		}
		const d = r.data;
		if (d.provider === 'bank_transfer') {
			invoice = { invoice: d.invoice!, amount_minor: d.amount_minor, currency: d.currency, bank_details: d.bank_details ?? '', email_sent: d.email_sent === true };
			phase = 'invoice';
			return;
		}
		const ref = (d.order_id ?? d.subscription_id)!;
		if (d.provider === 'sandbox') {
			pending = { ref, kind: d.kind };
			phase = 'sandbox';
			return;
		}
		try {
			await loadRazorpay();
		} catch {
			phase = 'form';
			return void (error = 'Could not load the secure payment window. Check your connection or disable content blockers for checkout.razorpay.com.');
		}
		const prefillMethod = method === 'international' ? 'card' : method;
		const RZP = (window as unknown as { Razorpay: new (o: unknown) => { open(): void; on(e: string, cb: (x: { error: { description: string } }) => void): void } }).Razorpay;
		const rzp = new RZP({
			key: d.key,
			...(d.kind === 'subscription' ? { subscription_id: d.subscription_id } : { order_id: d.order_id, amount: d.amount_minor, currency: d.currency }),
			name: 'ZENRES',
			description: d.description,
			prefill: { ...d.prefill, method: prefillMethod },
			notes: d.notes,
			theme: { color: '#111111' },
			retry: { enabled: true, max_count: 3 },
			remember_customer: true,
			handler: (resp: Record<string, string>) => void confirm(resp),
			modal: { ondismiss: () => (phase = 'form'), confirm_close: true }
		});
		rzp.on('payment.failed', (x) => {
			error = `Payment failed: ${x.error.description}. You haven't been charged — try another method.`;
		});
		rzp.open();
	}

	async function sandboxComplete(outcome: 'success' | 'fail') {
		if (!pending) return;
		const r = await billing<{ razorpay_payment_id: string; razorpay_signature: string }>('sandbox/pay', { ref: pending.ref, outcome });
		if (!r.ok) {
			phase = 'form';
			error = 'Payment failed: the sandbox bank declined it. You haven’t been charged — try another method.';
			return;
		}
		await confirm({
			...(pending.kind === 'subscription' ? { razorpay_subscription_id: pending.ref } : { razorpay_order_id: pending.ref }),
			razorpay_payment_id: r.data.razorpay_payment_id,
			razorpay_signature: r.data.razorpay_signature
		});
	}
</script>

<svelte:head><title>Checkout — ZENRES</title></svelte:head>

{#if phase === 'success'}
	<section class="done" in:scale={{ start: 0.96, duration: 500, easing: cubicOut }}>
		<svg class="tick" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" /><path d="M19 33l9 9 18-20" /></svg>
		<span class="eyebrow">Payment received</span>
		<h1>{result.tier_label ?? tier.name} is <span class="serif">active.</span></h1>
		<p>
			Paid until <strong>{result.current_period_end ? new Date(result.current_period_end).toLocaleDateString(LOCALE[currency], { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</strong>. View payment details in billing history. Need a receipt? Contact <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>.
		</p>
		<div class="row">
			<a class="btn btn-primary btn-lg" href={result.redirect ?? `${APP_URL}/dashboard`}>Open my workspace <span class="arrow">→</span></a>
			<a class="btn btn-lg" href="/billing">Billing history</a>
		</div>
	</section>
{:else if phase === 'invoice' && invoice}
	<section class="done" in:fly={{ y: 12, duration: 450 }}>
		<span class="eyebrow">Invoice {invoice.invoice}</span>
		<h1>Pay by <span class="serif">bank transfer.</span></h1>
		<p>Transfer <strong>{fmt(invoice.amount_minor)}</strong> using <strong class="mono">{invoice.invoice}</strong> as the payment reference. {#if invoice.email_sent}We also emailed the invoice.{:else}We could not email the invoice. Save this reference and contact <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a> if you need help.{/if}</p>
		<pre class="bank mono">{invoice.bank_details}</pre>
		<p class="muted">Your workspace keeps its current access and switches to {tier.name} as soon as the transfer is reconciled — usually within one business day.</p>
		<div class="row"><a class="btn btn-lg" href="/billing">View billing</a></div>
	</section>
{:else}
	<div class="checkout">
		<section class="left">
			<header>
				<span class="eyebrow">Membership</span>
				<h1>Choose your plan, <span class="serif">pay your way.</span></h1>
			</header>

			<!-- 1. Plan -->
			<div class="block">
				<div class="block-head"><span class="num mono">01</span><h2>Plan</h2></div>
				<div class="plans" role="radiogroup" aria-label="Plan">
					{#each TIERS as t (t.id)}
						<button type="button" role="radio" aria-checked={plan === t.id} class="plan" class:sel={plan === t.id} onclick={() => (plan = t.id as Plan)}>
							<span class="pname">{t.name}</span>
							<span class="ptag">{t.tagline}</span>
							<span class="pprice mono">{SYMBOL[currency]}{Math.round((cycle === 'monthly' ? t.monthly : t.annual / 12) * FX[currency]).toLocaleString(LOCALE[currency])}<small>/mo</small></span>
						</button>
					{/each}
				</div>
				<div class="toggles">
					<div class="seg" role="radiogroup" aria-label="Billing cycle">
						<span class="pill-bg" style="transform: translateX({cycle === 'monthly' ? 0 : 100}%)"></span>
						<button type="button" role="radio" aria-checked={cycle === 'monthly'} class:on={cycle === 'monthly'} onclick={() => (cycle = 'monthly')}>Monthly</button>
						<button type="button" role="radio" aria-checked={cycle === 'annual'} class:on={cycle === 'annual'} onclick={() => (cycle = 'annual')}>Annual <em>2 months free</em></button>
					</div>
					<div class="seg three" role="radiogroup" aria-label="Currency">
						<span class="pill-bg" style="transform: translateX({['INR', 'USD', 'EUR'].indexOf(currency) * 100}%)"></span>
						{#each ['INR', 'USD', 'EUR'] as const as c (c)}
							<button type="button" role="radio" aria-checked={currency === c} class:on={currency === c} onclick={() => (currency = c)}>{SYMBOL[c]} {c}</button>
						{/each}
					</div>
				</div>
			</div>

			<!-- 2. Method -->
			<div class="block">
				<div class="block-head"><span class="num mono">02</span><h2>Payment method</h2></div>
				<div class="methods" role="radiogroup" aria-label="Payment method">
					{#each visibleMethods as m (m.id)}
						<button type="button" role="radio" aria-checked={method === m.id && methodEnabled(m.id)} class="method" class:sel={method === m.id && methodEnabled(m.id)} disabled={!methodEnabled(m.id)} onclick={() => (method = m.id)} in:fly={{ y: 8, duration: 300 }}>
							<span class="micon" aria-hidden="true">
								{#if m.icon === 'upi'}<svg viewBox="0 0 24 24"><path d="M7 3l6 9-6 9M12 3l6 9-6 9" /></svg>
								{:else if m.icon === 'card'}<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 9.5h19M6 15h4" /></svg>
								{:else if m.icon === 'bank'}<svg viewBox="0 0 24 24"><path d="M3 9l9-5 9 5M4 9h16M6 9v8M10 9v8M14 9v8M18 9v8M3 20h18" /></svg>
								{:else if m.icon === 'wallet'}<svg viewBox="0 0 24 24"><path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7zM4 7l11-3v3" /><circle cx="16" cy="13.5" r="1.2" /></svg>
								{:else if m.icon === 'emi'}<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M8 13h2M12 13h2M16 13h2M8 16h2" /></svg>
								{:else if m.icon === 'later'}<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></svg>
								{:else if m.icon === 'globe'}<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" /></svg>
								{:else}<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 12h7M9 16h7" /></svg>{/if}
							</span>
							<span class="mtext"><span class="mtitle">{m.title}</span><span class="msub">{methodEnabled(m.id) ? m.sub : 'Not available yet'}</span></span>
							<span class="radio" aria-hidden="true"></span>
						</button>
					{/each}
				</div>
				{#if currency !== 'INR'}<p class="note" transition:fade>UPI, net banking, wallets, EMI and pay-later need INR. Switch currency to ₹ INR to see them.</p>{/if}
				{#if canAutopay}
					<label class="auto" transition:fade>
						<input type="checkbox" bind:checked={autopay} />
						<span class="sw" aria-hidden="true"></span>
						<span><strong>Renew automatically</strong><span class="hint">{method === 'upi' ? 'UPI AutoPay mandate' : method === 'netbanking' ? 'e-NACH mandate from your bank' : 'Card mandate (RBI e-mandate compliant)'} — cancel anytime from billing.</span></span>
					</label>
				{/if}
			</div>

			<!-- 3. Billing details -->
			<div class="block">
				<div class="block-head"><span class="num mono">03</span><h2>Invoice details</h2></div>
				<div class="fields">
					<label class="field"><span class="label">Legal business name</span><input class="input" bind:value={billingName} placeholder="Deccan Alloy Works Pvt Ltd" autocomplete="organization" /></label>
					{#if currency === 'INR'}
						<label class="field" transition:fade>
							<span class="label">GSTIN <span class="hint">optional — claim input tax credit</span></span>
							<input class="input mono" bind:value={gstin} maxlength="15" placeholder="27AAACD1234F1Z5" aria-invalid={!gstOk} style="text-transform:uppercase" />
						</label>
					{/if}
				</div>
			</div>
		</section>

		<aside class="summary">
			<div class="card">
				<span class="eyebrow">Order summary</span>
				{#key plan}
					<div class="sum-plan" in:fly={{ y: 6, duration: 300 }}>
						<strong>{tier.name}</strong>
						<span class="muted">{cycle === 'annual' ? 'Billed yearly' : 'Billed monthly'} · {tier.coverage}</span>
					</div>
				{/key}
				<ul class="feat" role="list">{#each tier.features.slice(0, 4) as f (f.text)}<li>{f.text}{#if f.status === 'planned'} <small>(planned)</small>{/if}</li>{/each}</ul>
				<dl class="lines">
					<div><dt>Subtotal</dt><dd class="mono">{fmt(price.subtotal)}</dd></div>
					{#if currency === 'INR'}<div><dt>GST 18%</dt><dd class="mono">{fmt(price.tax)}</dd></div>{:else}<div><dt>Tax</dt><dd class="mono muted">Export of services · 0%</dd></div>{/if}
					<div class="total"><dt>{methodEnabled(method) ? 'Total today' : 'Estimated total'}</dt><dd class="mono">{#key price.total}<span in:fly={{ y: -8, duration: 260 }}>{fmt(price.total)}</span>{/key}</dd></div>
				</dl>
				{#if perMonth}<p class="per mono">≈ {perMonth} / month</p>{/if}
				<button class="btn btn-primary btn-lg pay" onclick={pay} disabled={phase === 'paying' || !gstOk || !methodEnabled(method)}>
					{#if phase === 'paying'}<span class="spin" aria-hidden="true"></span> Opening secure checkout…
					{:else if !methodEnabled(method)}Not available yet
					{:else if method === 'bank_transfer'}Get invoice · {fmt(price.total)}
					{:else}Pay {fmt(price.total)} with {current.title.split(' /')[0]}{/if}
				</button>
				{#if error}<p class="err" role="alert" transition:fade>{error}</p>{/if}
				{#if methodEnabled(method)}<ul class="trust" role="list">
					<li>256-bit TLS · PCI-DSS checkout</li>
					<li>{autopay ? 'Auto-renews · cancel anytime' : 'One-time payment · no auto-renewal'}</li>
					<li>Payment details in billing history</li>
				</ul>{/if}
				{#if !onlineAvailable}<p class="note">Online payment isn't available yet. Email <a href={subscribeHref}>{SUPPORT_EMAIL}</a> to subscribe.</p>{/if}
				{#if !bankTransferAvailable}<p class="note">Bank transfer isn't available yet. Email <a href={subscribeHref}>{SUPPORT_EMAIL}</a> to subscribe.</p>{/if}
			</div>
		</aside>
	</div>
{/if}

{#if phase === 'sandbox' && pending}
	<div class="sbx-back" transition:fade={{ duration: 180 }}>
		<div class="sbx" role="dialog" aria-modal="true" aria-labelledby="sbx-t" in:scale={{ start: 0.94, duration: 320, easing: cubicOut }}>
			<span class="pill">Sandbox gateway · no real money</span>
			<h3 id="sbx-t">{current.title}</h3>
			<p class="mono big">{fmt(price.total)}</p>
			<p class="muted">Local development: payment keys aren't configured, so this simulates the bank's response. Production uses Razorpay Checkout.</p>
			<div class="row">
				<button class="btn btn-primary" onclick={() => sandboxComplete('success')}>Simulate success</button>
				<button class="btn" onclick={() => sandboxComplete('fail')}>Simulate failure</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.checkout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 380px;
		gap: clamp(20px, 3vw, 40px);
		align-items: start;
	}
	header {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-bottom: 8px;
	}
	h1 {
		font-size: clamp(2rem, 3.6vw, 3rem);
		letter-spacing: -0.04em;
		line-height: 1.02;
	}
	.left {
		display: flex;
		flex-direction: column;
		gap: 22px;
	}
	.block {
		background: var(--surface-card);
		border: 1px solid var(--border-hairline, #e3e3e7);
		border-radius: 20px;
		padding: clamp(16px, 2vw, 24px);
		display: flex;
		flex-direction: column;
		gap: 16px;
		animation: rise 600ms var(--ease-expo) both;
	}
	.block:nth-child(3) {
		animation-delay: 80ms;
	}
	.block:nth-child(4) {
		animation-delay: 160ms;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
	}
	.block-head {
		display: flex;
		align-items: baseline;
		gap: 10px;
	}
	.block-head h2 {
		font-size: 1.05rem;
		letter-spacing: -0.01em;
	}
	.num {
		font-size: 11px;
		color: var(--ink-faint);
	}
	.plans {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
	}
	.plan,
	.method {
		position: relative;
		text-align: left;
		border: 1px solid var(--border-hairline, #e3e3e7);
		border-radius: 14px;
		background: var(--surface-card);
		transition:
			border-color 220ms,
			box-shadow 300ms,
			transform 300ms var(--ease-expo);
	}
	.plan {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 14px;
	}
	.plan:hover,
	.method:hover {
		transform: translateY(-2px);
		border-color: var(--border-strong, #c9cad0);
	}
	.plan.sel,
	.method.sel {
		border-color: var(--ink-primary);
		box-shadow: 0 0 0 3px rgba(17, 17, 17, 0.06);
	}
	.pname {
		font-weight: 600;
		font-size: 14px;
	}
	.ptag {
		font-size: 12px;
		color: var(--ink-muted);
	}
	.pprice {
		margin-top: 6px;
		font-size: 1.05rem;
	}
	.pprice small {
		font-size: 11px;
		color: var(--ink-muted);
	}
	.toggles {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}
	.seg {
		position: relative;
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		padding: 4px;
		border-radius: 12px;
		background: var(--surface-sunken, #ececef);
		isolation: isolate;
	}
	.seg.three {
		grid-template-columns: repeat(3, 1fr);
	}
	.pill-bg {
		position: absolute;
		top: 4px;
		bottom: 4px;
		left: 4px;
		width: calc((100% - 8px) / 2);
		border-radius: 9px;
		background: var(--surface-card);
		box-shadow: 0 1px 3px rgba(17, 17, 17, 0.1);
		transition: transform 380ms var(--ease-expo);
		z-index: -1;
	}
	.three .pill-bg {
		width: calc((100% - 8px) / 3);
	}
	.seg button {
		padding: 8px 14px;
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-muted);
		transition: color 250ms;
		white-space: nowrap;
	}
	.seg button.on {
		color: var(--ink-primary);
	}
	.seg em {
		font-style: normal;
		font-size: 10.5px;
		color: var(--brand-emerald, #2f7d62);
		margin-left: 4px;
	}
	.methods {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 10px;
	}
	.method {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 12px;
		padding: 13px 14px;
	}
	.method:disabled { opacity: .55; cursor: not-allowed; }
	.micon {
		width: 38px;
		height: 38px;
		border-radius: 11px;
		display: grid;
		place-items: center;
		background: var(--surface-canvas, #f5f5f6);
		transition: background 250ms;
	}
	.method.sel .micon {
		background: var(--ink-primary);
	}
	.micon svg {
		width: 19px;
		height: 19px;
		fill: none;
		stroke: var(--ink-primary);
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: stroke 250ms;
	}
	.method.sel .micon svg {
		stroke: #fff;
	}
	.mtext {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.mtitle {
		font-size: 14px;
		font-weight: 600;
	}
	.msub {
		font-size: 11.5px;
		color: var(--ink-muted);
		line-height: 1.35;
	}
	.radio {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		border: 1.5px solid var(--border-strong, #c9cad0);
		position: relative;
		transition: border-color 200ms;
	}
	.radio::after {
		content: '';
		position: absolute;
		inset: 3px;
		border-radius: 50%;
		background: var(--ink-primary);
		transform: scale(0);
		transition: transform 300ms var(--ease-expo);
	}
	.sel .radio {
		border-color: var(--ink-primary);
	}
	.sel .radio::after {
		transform: scale(1);
	}
	.note {
		font-size: 12px;
		color: var(--ink-muted);
	}
	.auto {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 12px;
		align-items: start;
		cursor: pointer;
		font-size: 13px;
	}
	.auto input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.auto > span:last-child {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.sw {
		position: relative;
		width: 34px;
		height: 20px;
		border-radius: 10px;
		background: var(--surface-sunken, #ececef);
		transition: background 300ms;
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
	.auto input:checked + .sw {
		background: var(--ink-primary);
	}
	.auto input:checked + .sw::after {
		transform: translateX(14px);
	}
	.auto input:focus-visible + .sw {
		outline: 2px solid var(--ink-primary);
		outline-offset: 2px;
	}
	.fields {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}
	.summary {
		position: sticky;
		top: 24px;
	}
	.card {
		background: var(--ink-primary, #111);
		color: #f5f5f6;
		border-radius: 22px;
		padding: 24px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		animation: rise 700ms var(--ease-expo) both 120ms;
	}
	.card .eyebrow {
		color: #9a9ca3;
	}
	.sum-plan {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.sum-plan strong {
		font-size: 1.35rem;
		letter-spacing: -0.02em;
	}
	.card .muted {
		color: #9a9ca3;
		font-size: 12.5px;
	}
	.feat {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 12.5px;
		color: #cfd0d4;
		padding-bottom: 14px;
		border-bottom: 1px solid #2e3035;
	}
	.feat li::before {
		content: '✓ ';
		color: #99c7f2;
	}
	.lines {
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 13.5px;
	}
	.lines div {
		display: flex;
		justify-content: space-between;
		gap: 12px;
	}
	.lines dt {
		color: #b9bcc2;
	}
	.total {
		padding-top: 10px;
		border-top: 1px solid #2e3035;
		font-size: 1.1rem;
		font-weight: 600;
	}
	.total dt {
		color: #f5f5f6 !important;
	}
	.total dd {
		overflow: hidden;
	}
	.total dd span {
		display: inline-block;
	}
	.per {
		font-size: 12px;
		color: #9a9ca3;
		margin-top: -8px;
		text-align: right;
	}
	.pay {
		width: 100%;
		background: #f5f5f6;
		color: #111;
		justify-content: center;
		gap: 10px;
	}
	.pay:disabled {
		opacity: 0.7;
	}
	.spin {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		border: 2px solid currentColor;
		border-right-color: transparent;
		animation: spin 700ms linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.trust {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 11.5px;
		color: #8a8f98;
	}
	.card .note {
		color: #b9bcc2;
	}
	.err {
		padding: 10px 12px;
		font-size: 12.5px;
		color: #ffb4a9;
		background: rgba(192, 57, 43, 0.18);
		border-radius: 10px;
	}
	.done {
		max-width: 620px;
		margin: 4vh auto;
		display: flex;
		flex-direction: column;
		gap: 16px;
		align-items: flex-start;
	}
	.tick {
		width: 64px;
		height: 64px;
		fill: none;
		stroke: var(--brand-emerald, #2f7d62);
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.tick circle {
		stroke-dasharray: 190;
		animation: draw 800ms var(--ease-expo) both;
	}
	.tick path {
		stroke-dasharray: 50;
		animation: draw 500ms var(--ease-expo) both 450ms;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 190;
		}
	}
	.row {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}
	.bank {
		width: 100%;
		padding: 16px;
		border-radius: 14px;
		background: var(--surface-card);
		border: 1px solid var(--border-hairline, #e3e3e7);
		font-size: 13px;
		white-space: pre-wrap;
	}
	.sbx-back {
		position: fixed;
		inset: 0;
		background: rgba(10, 10, 12, 0.55);
		backdrop-filter: blur(4px);
		display: grid;
		place-items: center;
		z-index: 50;
	}
	.sbx {
		width: min(420px, 92vw);
		background: var(--surface-card);
		border-radius: 20px;
		padding: 24px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.sbx .big {
		font-size: 2rem;
	}
	.sbx .muted {
		font-size: 12.5px;
		color: var(--ink-muted);
	}
	@media (max-width: 980px) {
		.checkout {
			grid-template-columns: 1fr;
		}
		.summary {
			position: static;
		}
	}
	@media (max-width: 640px) {
		.plans,
		.methods,
		.fields {
			grid-template-columns: 1fr;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.block,
		.card,
		.tick * {
			animation: none;
		}
	}
</style>
