<script lang="ts">
	import { TIERS, COMPARISON, DISCLAIMERS, FX, type Billing, type Currency } from '$lib/content';
	import Segmented from '$design/components/Segmented.svelte';
	import { reveal, tweenNumber } from '$design/motion';
	import { untrack } from 'svelte';

	interface Props {
		expanded?: boolean;
		defaultCurrency?: Currency;
	}
	let { expanded = false, defaultCurrency = 'USD' }: Props = $props();

	let billing = $state<Billing>('monthly');
	let currency = $state<Currency>('USD');
	let showMatrix = $state(false);
	$effect(() => {
		currency = defaultCurrency;
	});
	$effect(() => {
		if (expanded) showMatrix = true;
	});

	// animated displayed amounts per tier
	let shown = $state(TIERS.map((t) => t.monthly));
	let stops: (() => void)[] = [];
	$effect(() => {
		const targets = TIERS.map((t) => (billing === 'monthly' ? t.monthly : t.annual) * FX[currency].rate);
		stops.forEach((s) => s());
		stops = untrack(() => targets.map((to, i) => tweenNumber(shown[i], to, 700, (v) => (shown[i] = v))));
	});

	const fmt = (v: number) => `${FX[currency].symbol}${Math.round(v).toLocaleString(FX[currency].locale)}`;
	/** Convert every USD amount written inside copy (add-ons, the comparison matrix) to the display currency. */
	const money = (text: string) => (currency === 'USD' ? text : text.replace(/\$(\d[\d,]*(?:\.\d+)?)/g, (_, n: string) => fmt(Number(n.replace(/,/g, '')) * FX[currency].rate)));
</script>

<div class="pricing">
	<div class="controls" use:reveal>
		<Segmented
			label="Billing cycle"
			bind:value={billing}
			options={[
				{ value: 'monthly', label: 'Monthly' },
				{ value: 'annual', label: 'Annual — 2 months free' }
			]}
		/>
		<Segmented
			label="Display currency"
			bind:value={currency}
			options={[
				{ value: 'USD', label: 'USD' },
				{ value: 'INR', label: 'INR' },
				{ value: 'EUR', label: 'EUR' }
			]}
		/>
	</div>

	<div class="cards">
		{#each TIERS as tier, i (tier.id)}
			<article class="tier" class:flagship={tier.flagship} id={tier.id} use:reveal={{ delay: i * 90 }}>
				<div class="tier-inner" class:on-dark={tier.flagship}>
					<div class="tier-head">
						<span class="tier-kicker">
							<span class="tier-num mark-font">{String(i + 1).padStart(2, '0')}</span>
							<span class="tier-sep" aria-hidden="true">—</span>
							<span class="tier-tag">{tier.tagline}</span>
						</span>
						{#if tier.flagship}
							<span class="pill flagship-pill"><span class="flagship-dot" aria-hidden="true"></span>Flagship</span>
						{/if}
					</div>

					<h3 class="tier-name">{tier.name}</h3>

					<div class="price-block">
						<div class="price">
							<span class="amount">{fmt(shown[i])}</span>
							<span class="per mono">/ {billing === 'monthly' ? 'mo' : 'yr'}</span>
						</div>
						<p class="alt mono">
							{#if billing === 'monthly'}
								or {fmt(tier.annual * FX[currency].rate)} billed annually
							{:else}
								equivalent to {fmt((tier.annual / 12) * FX[currency].rate)} / mo
							{/if}
							{#if currency !== 'USD'}<span class="ind">· indicative</span>{/if}
						</p>
					</div>

					<p class="segment">{tier.segment}</p>

					<a
						href="/signup?plan={tier.id}"
						class="btn {tier.flagship ? 'btn-primary' : 'btn-outline'} btn-lg cta"
						data-cursor="Select"
					>
						{'Start with ' + tier.name.replace('MSME ', '').replace('Export ', '')}
						<span class="arrow" aria-hidden="true">→</span>
					</a>

					<ul role="list" class="feats">
						{#each tier.features as f (f.text)}
							<li class:planned={f.status === 'planned'}><span class="tick" aria-hidden="true"></span><span class="feat-text">{f.text}{#if f.status !== 'limit'}<span class="status {f.status}">{f.status === 'planned' ? 'Planned' : 'Preview'}</span>{/if}</span></li>
						{/each}
					</ul>

					<div class="addon">
						<span class="eyebrow">Add-ons & setup</span>
						<p>{money(tier.addons)}{#if currency !== 'USD'}<span class="ind"> · indicative</span>{/if}</p>
					</div>
				</div>
			</article>
		{/each}
	</div>

	<div class="disclosure" use:reveal>
		<span class="pill pill-cobalt">Commercial disclosure</span>
		<p>{DISCLAIMERS.commercial}</p>
	</div>

	<div class="matrix-wrap" id="compare">
		<button class="matrix-toggle" onclick={() => (showMatrix = !showMatrix)} aria-expanded={showMatrix}>
			<span class="eyebrow">Plan comparison — planned contents, 14 dimensions</span>
			<span class="plus" class:open={showMatrix} aria-hidden="true"></span>
		</button>
		<div class="matrix" class:open={showMatrix}>
			<div class="matrix-inner">
				<div class="table-scroll">
					<table class="table">
						<caption>Planned plan contents. Most rows are not launched yet; see <a href="/features">feature availability</a> for what you can try today.</caption>
						<thead>
							<tr>
								<th>Dimension</th>
								{#each TIERS as t (t.id)}<th>{t.name}</th>{/each}
							</tr>
						</thead>
						<tbody>
							{#each COMPARISON as row (row.dimension)}
								<tr>
									<td class="strong">{row.dimension}</td>
									{#each row.values as v, j (j)}
										<td class:dash={v === '—' || v === 'Not included'}>{money(v)}</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>
		</div>
		<p class="fine">{DISCLAIMERS.pricing}{#if currency !== 'USD'} {currency} amounts are indicative conversions at {FX[currency].symbol}{FX[currency].rate} per USD.{/if}</p>
	</div>
</div>

<style>
	.controls {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 32px;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		grid-template-rows: auto auto auto auto auto 1fr auto;
		column-gap: clamp(16px, 2vw, 24px);
		row-gap: 0;
		align-items: stretch;
	}
	.tier {
		display: grid;
		grid-row: 1 / span 7;
		grid-template-rows: subgrid;
	}
	.tier-inner {
		position: relative;
		display: grid;
		grid-row: 1 / -1;
		grid-template-rows: subgrid;
		padding: 30px 28px 26px;
		background: var(--surface-card);
		border: 1px solid var(--border-hairline);
		border-radius: var(--radius-lg);
		box-shadow:
			0 1px 0 rgba(17, 17, 17, 0.03),
			0 14px 34px -24px rgba(17, 17, 17, 0.16);
		overflow: hidden;
		transition:
			transform 450ms var(--ease-expo),
			border-color 280ms var(--ease-out),
			box-shadow 450ms var(--ease-expo);
	}
	.tier-inner::before {
		content: '';
		position: absolute;
		inset: 0;
		background: radial-gradient(380px circle at 50% 0%, rgba(17, 17, 17, 0.03), transparent 65%);
		opacity: 0;
		transition: opacity 350ms var(--ease-out);
		pointer-events: none;
	}
	.tier-inner:hover {
		transform: translateY(-3px);
		border-color: var(--border-strong);
		box-shadow:
			0 1px 0 rgba(17, 17, 17, 0.04),
			0 24px 48px -24px rgba(17, 17, 17, 0.22);
	}
	.tier-inner:hover::before {
		opacity: 1;
	}
	.flagship .tier-inner {
		background: linear-gradient(175deg, #181a1f 0%, #111111 48%, #0d0e11 100%);
		border-color: #2b2e35;
		color: #c6cad3;
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.08),
			0 28px 64px -26px rgba(17, 17, 17, 0.56),
			0 6px 16px -6px rgba(17, 17, 17, 0.28);
	}
	.flagship .tier-inner::before {
		background: radial-gradient(420px circle at 50% 0%, rgba(153, 199, 242, 0.1), transparent 65%);
		opacity: 0.7;
	}
	.flagship .tier-inner::after {
		content: '';
		position: absolute;
		top: 0;
		left: 24px;
		right: 24px;
		height: 1px;
		background: linear-gradient(90deg, transparent, rgba(153, 199, 242, 0.55), transparent);
		pointer-events: none;
	}
	.flagship .tier-inner:hover {
		border-color: #3f4450;
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.12),
			0 32px 72px -24px rgba(17, 17, 17, 0.64),
			0 8px 20px -6px rgba(17, 17, 17, 0.34);
	}
	.flagship .tier-inner:hover::before {
		opacity: 1;
	}
	.tier-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		min-height: 26px;
		align-self: start;
	}
	.tier-kicker {
		display: flex;
		align-items: baseline;
		gap: 8px;
		min-width: 0;
	}
	.tier-num {
		flex: none;
		font-size: 11px;
		letter-spacing: 0.04em;
		color: var(--ink-primary);
	}
	.tier-sep {
		flex: none;
		font-size: 11px;
		color: var(--border-strong);
	}
	.tier-tag {
		font-size: 12.5px;
		font-weight: 500;
		line-height: 1.35;
		color: var(--ink-muted);
	}
	.flagship .tier-num {
		color: var(--ink-inverse);
	}
	.flagship .tier-sep {
		color: #4f5562;
	}
	.flagship .tier-tag {
		color: #9ea4b0;
	}
	.flagship-pill {
		flex: none;
		height: 24px;
		padding: 0 10px;
		font-size: 11px;
		letter-spacing: 0.03em;
		background: rgba(153, 199, 242, 0.12);
		border-color: rgba(153, 199, 242, 0.3);
		color: var(--zr-sky);
	}
	.flagship-dot {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: var(--zr-sky);
	}
	.tier-name {
		margin-top: 18px;
		font-size: clamp(1.45rem, 1.8vw, 1.7rem);
		font-weight: 700;
		letter-spacing: -0.03em;
		line-height: 1.12;
		color: var(--ink-primary);
	}
	.flagship .tier-name,
	.flagship .amount {
		color: var(--ink-inverse);
	}
	.price-block {
		margin-top: 18px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.price {
		display: flex;
		align-items: baseline;
		gap: 6px;
	}
	.amount {
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: clamp(2.25rem, 3.2vw, 3.25rem);
		font-weight: 700;
		letter-spacing: -0.045em;
		color: var(--ink-primary);
		line-height: 0.96;
	}
	.per {
		font-size: 12.5px;
		color: var(--ink-muted);
	}
	.alt {
		font-size: 11.5px;
		line-height: 1.4;
		color: var(--ink-muted);
	}
	.flagship .per {
		color: #9ea4b0;
	}
	.flagship .alt {
		color: #8e94a0;
	}
	.ind {
		color: var(--ink-muted);
	}
	.flagship .ind {
		color: #9ea4b0;
	}
	.segment {
		margin-top: 16px;
		font-size: var(--fs-sm);
		line-height: 1.5;
		color: var(--ink-secondary);
	}
	.flagship .segment {
		color: #cfd3dc;
	}
	.cta {
		margin-top: 22px;
		width: 100%;
		height: 48px;
		padding: 0 22px;
		font-size: 14.5px;
		font-weight: 600;
		align-self: start;
	}
	.tier:not(.flagship) .cta {
		background: var(--surface-canvas);
		border-color: #b8bcc4;
		color: var(--ink-primary);
		box-shadow: 0 1px 2px rgba(17, 17, 17, 0.04);
	}
	.tier:not(.flagship) .cta:hover {
		background: var(--ink-primary);
		border-color: var(--ink-primary);
		color: var(--ink-inverse);
	}
	.flagship .cta {
		--btn-bd: #f5f5f6;
		border-color: #f5f5f6;
		box-shadow: 0 8px 24px -10px rgba(255, 255, 255, 0.25);
	}
	.flagship .cta:hover {
		box-shadow: 0 12px 28px -8px rgba(255, 255, 255, 0.36);
	}
	.cta:focus-visible {
		outline: 2px solid var(--ink-primary);
		outline-offset: 3px;
		border-radius: 999px;
	}
	.flagship .cta:focus-visible {
		outline: 2px solid var(--zr-sky);
		outline-offset: 3px;
		border-radius: 999px;
	}
	.feats {
		margin-top: 24px;
		padding-top: 22px;
		border-top: 1px solid var(--border-hairline);
		display: flex;
		flex-direction: column;
		gap: 11px;
	}
	.flagship .feats {
		border-top-color: #262930;
	}
	.feats li {
		display: flex;
		align-items: flex-start;
		gap: 11px;
		font-size: 13.75px;
		line-height: 1.45;
		color: var(--ink-primary);
	}
	.flagship .feats li {
		color: #e8eaef;
	}
	.tick {
		width: 18px;
		height: 18px;
		flex: none;
		margin-top: 1px;
		border-radius: 50%;
		background: var(--surface-subtle)
			url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='8' fill='none'%3E%3Cpath stroke='%23111111' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round' d='M1.5 4.2 3.8 6.5 8.5 1.5'/%3E%3C/svg%3E")
			center no-repeat;
	}
	.flagship .tick {
		background-color: rgba(153, 199, 242, 0.14);
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='8' fill='none'%3E%3Cpath stroke='%2399c7f2' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round' d='M1.5 4.2 3.8 6.5 8.5 1.5'/%3E%3C/svg%3E");
	}
	.status {
		display: inline-block;
		margin-left: 8px;
		padding: 1px 7px;
		border-radius: 999px;
		border: 1px solid var(--border-hairline);
		font-size: 10.5px;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		vertical-align: 1px;
		color: var(--ink-secondary);
		white-space: nowrap;
	}
	.flagship .status {
		border-color: #3a3e47;
		color: #b9bec9;
	}
	.feats li.planned .feat-text {
		color: var(--ink-secondary);
	}
	.flagship .feats li.planned .feat-text {
		color: #b9bec9;
	}
	.feats li.planned .tick {
		background-image: none;
		box-shadow: inset 0 0 0 1.5px var(--border-hairline);
	}
	.flagship .feats li.planned .tick {
		background-image: none;
		box-shadow: inset 0 0 0 1.5px #3a3e47;
	}
	.table caption {
		caption-side: top;
		text-align: left;
		padding: 0 0 14px;
		font-size: 13px;
		color: var(--ink-secondary);
	}
	.table caption a {
		color: inherit;
		text-decoration: underline;
	}
	.addon {
		margin-top: 24px;
		padding-top: 16px;
		border-top: 1px solid var(--border-hairline);
		font-size: var(--fs-xs);
		line-height: 1.5;
	}
	.addon .eyebrow {
		font-size: 10.5px;
		letter-spacing: 0.14em;
		color: var(--ink-muted);
	}
	.addon p {
		margin-top: 5px;
		color: var(--ink-secondary);
	}
	.flagship .addon {
		border-top-color: #262930;
	}
	.flagship .addon .eyebrow {
		color: #8e94a0;
	}
	.flagship .addon p {
		color: #c6cad3;
	}
	.disclosure {
		margin-top: 28px;
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 16px 20px;
		background: var(--surface-subtle);
		border: var(--hairline);
		border-radius: var(--radius-md);
		font-size: var(--fs-sm);
	}
	.matrix-wrap {
		margin-top: 28px;
		border-top: var(--hairline);
	}
	.matrix-toggle {
		width: 100%;
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 22px 0;
	}
	.matrix-toggle:focus-visible {
		outline: 2px solid var(--ink-primary);
		outline-offset: 3px;
		border-radius: var(--radius-xs);
	}
	.matrix-toggle .eyebrow {
		color: var(--ink-primary);
	}
	.plus {
		position: relative;
		width: 14px;
		height: 14px;
	}
	.plus::before,
	.plus::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 1.5px;
		background: var(--ink-primary);
		transition: transform 500ms var(--ease-expo);
	}
	.plus::after {
		transform: rotate(90deg);
	}
	.plus.open::after {
		transform: rotate(0);
	}
	.matrix {
		display: grid;
		grid-template-rows: 0fr;
		transition: grid-template-rows 700ms var(--ease-expo);
	}
	.matrix.open {
		grid-template-rows: 1fr;
	}
	.matrix-inner {
		overflow: hidden;
	}
	.table-scroll {
		overflow-x: auto;
		border: var(--hairline);
		border-radius: var(--radius-md);
		background: var(--surface-card);
	}
	.table {
		min-width: 860px;
	}
	.table td {
		font-size: var(--fs-xs);
		line-height: 1.5;
	}
	.table td.dash {
		color: var(--ink-faint);
	}
	.table th:not(:first-child),
	.table td:not(:first-child) {
		width: 28%;
	}
	.fine {
		margin-top: 14px;
		font-size: 11.5px;
		color: var(--ink-muted);
	}
	@media (max-width: 1180px) and (min-width: 981px) {
		.cards {
			column-gap: 16px;
		}
		.tier-inner {
			padding: 26px 22px 22px;
		}
	}
	@media (max-width: 980px) {
		.cards {
			grid-template-columns: 1fr;
			grid-template-rows: auto;
			gap: 20px;
		}
		.tier {
			display: block;
			grid-row: auto;
		}
		.tier-inner {
			display: grid;
			grid-template-columns: minmax(235px, 0.92fr) minmax(0, 1.08fr);
			grid-template-rows: auto auto auto auto 1fr auto;
			grid-row: auto;
			column-gap: 28px;
			row-gap: 0;
			padding: 26px;
		}
		.tier-head {
			grid-column: 1;
			grid-row: 1;
		}
		.tier-name {
			grid-column: 1;
			grid-row: 2;
		}
		.price-block {
			grid-column: 1;
			grid-row: 3;
		}
		.segment {
			grid-column: 1;
			grid-row: 4;
		}
		.cta {
			grid-column: 1;
			grid-row: 5;
			align-self: start;
		}
		.feats {
			grid-column: 2;
			grid-row: 1 / span 5;
			margin-top: 0;
			padding-top: 0;
			border-top: 0;
			padding-left: 26px;
			border-left: 1px solid var(--border-hairline);
			justify-content: center;
		}
		.flagship .feats {
			border-left-color: #262930;
		}
		.addon {
			grid-column: 1 / -1;
			grid-row: 6;
			margin-top: 22px;
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 4px 16px;
		}
		.addon p {
			margin-top: 0;
		}
	}
	@media (max-width: 640px) {
		.cards {
			gap: 18px;
		}
		.tier-inner {
			display: flex;
			flex-direction: column;
			padding: 24px 20px;
		}
		.feats {
			margin-top: 22px;
			padding-top: 20px;
			border-top: 1px solid var(--border-hairline);
			padding-left: 0;
			border-left: 0;
			justify-content: flex-start;
		}
		.flagship .feats {
			border-top-color: #262930;
		}
		.addon {
			display: block;
			margin-top: 22px;
		}
		.addon p {
			margin-top: 5px;
		}
		.disclosure {
			flex-direction: column;
			align-items: flex-start;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tier-inner,
		.tier-inner::before {
			transition: none;
		}
		.tier-inner:hover {
			transform: none;
		}
	}
</style>
