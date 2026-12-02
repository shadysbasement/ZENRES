<script lang="ts">
	import { onMount } from 'svelte';
	import Brand from '$lib/components/Brand.svelte';
	import type { MarketMode } from '$lib/stores/ui.svelte';

	interface Props {
		open: boolean;
		onselect: (mode: MarketMode) => void;
	}
	let { open, onselect }: Props = $props();

	let hovered = $state<MarketMode | null>(null);
	let exiting = $state<MarketMode | null>(null);

	function choose(mode: MarketMode) {
		if (exiting) return;
		exiting = mode;
		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		setTimeout(() => onselect(mode), reduced ? 0 : 420);
	}

	onMount(() => {
		const onKey = (e: KeyboardEvent) => {
			if (!open || exiting) return;
			if (e.key === '1') choose('domestic');
			else if (e.key === '2') choose('international');
		};
		window.addEventListener('keydown', onKey);
		return () => {
			window.removeEventListener('keydown', onKey);
			document.documentElement.style.overflow = '';
		};
	});

	$effect(() => {
		if (open) document.documentElement.style.overflow = 'hidden';
		else document.documentElement.style.overflow = '';
	});
</script>

{#if open}
	<div
		class="gateway"
		class:exiting={exiting !== null}
		role="dialog"
		aria-modal="true"
		aria-labelledby="gateway-title"
	>
		<header class="gw-head container-wide">
			<Brand size={22} />
			<span class="gw-step mono">STEP 01 / SELECT WORKSPACE MODE</span>
		</header>

		<div class="gw-intro container-wide">
			<h2 id="gateway-title">Where do your shipments move?</h2>
			<p>
				Choose the interface tailored to your operation. Your preference is saved on this device, and you can switch between
				Domestic and International anytime from the top bar.
			</p>
		</div>

		<div class="gw-grid container-wide" class:dim-intl={hovered === 'domestic'} class:dim-dom={hovered === 'international'}>
			<button
				type="button"
				class="gw-card domestic"
				class:chosen={exiting === 'domestic'}
				onpointerenter={() => (hovered = 'domestic')}
				onpointerleave={() => (hovered = null)}
				onclick={() => choose('domestic')}
			>
				<div class="card-top">
					<span class="badge mono">01 // INDIA DOMESTIC</span>
					<span class="key mono" aria-hidden="true">PRESS 1</span>
				</div>

				<div class="card-body">
					<h3>Domestic Manufacturing &amp; Freight</h3>
					<p>
						Run your plant on top of Tally.ERP 9 — BOM costing, live 3D factory twin, GST e-invoice &amp; e-way bills, and
						FreightLink return-load dispatch across India.
					</p>
					<ul class="pts" role="list">
						<li>Tally.ERP 9 CSV / XML &amp; inventory sync</li>
						<li>3D plant twin, shifts &amp; Scope 1–2 meter logs</li>
						<li>GST e-Invoice, e-Way bill &amp; digital POD</li>
						<li>FreightLink backhaul corridors (INR pricing)</li>
					</ul>
				</div>

				<div class="card-foot">
					<span class="meta mono">DEL ↔ BOM · LDH ↔ DEL · ₹ INR</span>
					<span class="cta">Enter Domestic UI <span class="arrow">→</span></span>
				</div>
			</button>

			<button
				type="button"
				class="gw-card international"
				class:chosen={exiting === 'international'}
				onpointerenter={() => (hovered = 'international')}
				onpointerleave={() => (hovered = null)}
				onclick={() => choose('international')}
			>
				<div class="card-top">
					<span class="badge mono">02 // GLOBAL EXPORT OS</span>
					<span class="key mono" aria-hidden="true">PRESS 2</span>
				</div>

				<div class="card-body">
					<h3>International Export &amp; CBAM</h3>
					<p>
						Automate all 8 export stages from CAD sign-off to realisation — FOB quotes, 3-tier QC, ICEGATE filing, EU CBAM XML
						packs, Dual-QR passports and global buyer discovery.
					</p>
					<ul class="pts" role="list">
						<li>FOB costing with RoDTEP, drawback &amp; FX cover</li>
						<li>EU CBAM Registry XML &amp; Article 9 / CCTS engine</li>
						<li>Dual-QR product &amp; container passports (ZV-001)</li>
						<li>ICEGATE docs, e-BRC tracking &amp; ZENRES Connect</li>
					</ul>
				</div>

				<div class="card-foot">
					<span class="meta mono">EU CBAM · ICEGATE · $ USD / € EUR</span>
					<span class="cta">Enter International UI <span class="arrow">→</span></span>
				</div>
			</button>
		</div>

		<footer class="gw-foot container-wide">
			<span class="mono">ZENRES // ZERO EMISSION VISION, RESPONSIBLE ADVANCEMENT</span>
		</footer>
	</div>
{/if}

<style>
	.gateway {
		position: fixed;
		inset: 0;
		z-index: 9999;
		background: var(--surface-canvas, #f5f5f6);
		color: var(--ink-primary, #111111);
		display: grid;
		grid-template-rows: auto auto 1fr auto;
		gap: clamp(16px, 2.5vh, 28px);
		padding-block: clamp(18px, 3vh, 32px);
		overflow-y: auto;
		transition:
			opacity 420ms cubic-bezier(0.16, 1, 0.3, 1),
			transform 420ms cubic-bezier(0.16, 1, 0.3, 1);
	}
	.gateway.exiting {
		opacity: 0;
		transform: scale(0.985);
		pointer-events: none;
	}
	.gw-head,
	.gw-intro,
	.gw-grid,
	.gw-foot {
		animation: gw-in 500ms var(--ease-expo, cubic-bezier(0.16, 1, 0.3, 1)) both;
	}
	@keyframes gw-in {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}

	.gw-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}
	.gw-step {
		font-size: 11px;
		letter-spacing: 0.14em;
		color: var(--ink-muted, #6b6f77);
	}

	.gw-intro {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.gw-intro h2 {
		font-size: clamp(2rem, 4.2vw, 3.6rem);
		font-weight: 700;
		letter-spacing: -0.045em;
		line-height: 1;
	}
	.gw-intro p {
		max-width: 62ch;
		font-size: clamp(0.95rem, 1.3vw, 1.08rem);
		color: var(--ink-secondary, #45484f);
	}

	.gw-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: clamp(14px, 2vw, 24px);
		align-items: stretch;
	}

	.gw-card {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 24px;
		text-align: left;
		padding: clamp(22px, 3vw, 38px);
		border-radius: var(--radius-lg, 22px);
		border: 1px solid var(--border-hairline, #e3e3e7);
		transition:
			transform 450ms cubic-bezier(0.16, 1, 0.3, 1),
			border-color 300ms ease,
			box-shadow 450ms ease,
			opacity 300ms ease;
	}
	.gw-card.domestic {
		background: var(--surface-card, #ffffff);
		color: var(--ink-primary, #111111);
	}
	.gw-card.international {
		background: #0e0e0f;
		border-color: #2e3035;
		color: #f5f5f6;
	}

	.gw-card:hover,
	.gw-card:focus-visible {
		transform: translateY(-4px);
		box-shadow: 0 24px 60px -28px rgba(17, 17, 17, 0.35);
	}
	.gw-card.domestic:hover {
		border-color: var(--zr-blue, #436c9b);
	}
	.gw-card.international:hover {
		border-color: var(--zr-sky, #99c7f2);
	}
	.gw-grid.dim-dom .domestic,
	.gw-grid.dim-intl .international {
		opacity: 0.72;
	}
	.gw-card.chosen {
		transform: scale(1.015);
	}

	.card-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	.badge {
		font-size: 11px;
		letter-spacing: 0.14em;
		padding: 5px 10px;
		border-radius: 999px;
	}
	.domestic .badge {
		background: #e7f1fc;
		color: #436c9b;
	}
	.international .badge {
		background: rgba(153, 199, 242, 0.12);
		color: #99c7f2;
	}
	.key {
		font-size: 10.5px;
		letter-spacing: 0.1em;
		opacity: 0.55;
	}

	.card-body {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.card-body h3 {
		font-size: clamp(1.5rem, 2.4vw, 2.2rem);
		letter-spacing: -0.035em;
		line-height: 1.08;
		color: inherit;
	}
	.card-body p {
		font-size: 0.95rem;
		line-height: 1.55;
	}
	.domestic .card-body p {
		color: var(--ink-secondary, #45484f);
	}
	.international .card-body p {
		color: #b9bcc2;
	}

	.pts {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-top: 14px;
		border-top: 1px solid var(--border-hairline, #e3e3e7);
		font-size: 0.875rem;
	}
	.international .pts {
		border-top-color: #2e3035;
		color: #dcdce0;
	}
	.pts li {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.pts li::before {
		content: '';
		width: 6px;
		height: 6px;
		flex: none;
		transform: rotate(45deg);
		background: currentColor;
	}
	.domestic .pts li::before {
		background: #436c9b;
	}
	.international .pts li::before {
		background: #99c7f2;
	}

	.card-foot {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		padding-top: 16px;
		border-top: 1px solid var(--border-hairline, #e3e3e7);
	}
	.international .card-foot {
		border-top-color: #2e3035;
	}
	.meta {
		font-size: 11px;
		opacity: 0.65;
	}
	.cta {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 10px 18px;
		border-radius: 999px;
		font-size: 13.5px;
		font-weight: 600;
		transition: transform 300ms ease;
	}
	.domestic .cta {
		background: #111111;
		color: #f5f5f6;
	}
	.international .cta {
		background: #f5f5f6;
		color: #111111;
	}
	.gw-card:hover .cta .arrow {
		transform: translateX(3px);
		display: inline-block;
	}

	.gw-foot {
		font-size: 11px;
		letter-spacing: 0.12em;
		color: var(--ink-faint, #8a8f98);
	}

	@media (max-width: 900px) {
		.gw-head {
			flex-wrap: wrap;
			gap: 8px;
		}
		.gw-grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.key {
			display: none;
		}
	}
</style>
