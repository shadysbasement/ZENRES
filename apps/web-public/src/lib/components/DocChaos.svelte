<script lang="ts">
	/**
	 * "One shipment. 28 documents. A dozen parties." — the paperwork pile from the film.
	 * The cards start scattered; when the section reaches the middle of the viewport they snap into
	 * an ordered grid and tick to "Automated", and the headline swaps to the answer.
	 */
	import { onMount } from 'svelte';

	const DOCS: [string, string][] = [
		['CAD drawing', 'Buyer'],
		['BOM costing', 'Accounts'],
		['T&A plan', 'Merchandiser'],
		['Inline inspection', 'QA'],
		['Midline inspection', 'QA'],
		['Final inspection', 'Buyer QA'],
		['Drop test report', 'Lab'],
		['Sedex audit', 'Auditor'],
		['Env. clearance', 'State board'],
		['IEC', 'DGFT'],
		['AD code', 'Bank · ICEGATE'],
		['RCMC', 'EPCH'],
		['LUT', 'GST portal'],
		['ISPM-15 cert', 'Fumigator'],
		['Commercial invoice', 'Exporter'],
		['Packing list', 'Exporter'],
		['E-invoice · IRN', 'GST portal'],
		['E-way bill', 'GST portal'],
		['Shipping bill', 'CHA · ICEGATE'],
		['Let export order', 'Customs'],
		['Bill of lading', 'Forwarder'],
		['Cert. of origin', 'Chamber'],
		['Letter of credit', 'Bank'],
		['Forward contract', 'Bank'],
		['ECGC policy', 'ECGC'],
		['e-BRC', 'Bank · DGFT'],
		['RoDTEP claim', 'Customs'],
		['Duty drawback', 'Customs']
	];
	// Deterministic scatter so server and client render identically.
	const r = (i: number) => {
		const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
		return x - Math.floor(x);
	};
	const scatter = DOCS.map((_, i) => ({
		x: Math.round((r(i) - 0.5) * 220),
		y: Math.round((r(i + 40) - 0.5) * 200),
		rot: Math.round((r(i + 80) - 0.5) * 36),
		z: 0.75 + r(i + 120) * 0.4
	}));

	let root: HTMLElement;
	let ordered = $state(false);

	onMount(() => {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			ordered = true;
			return;
		}
		const io = new IntersectionObserver(
			([e]) => {
				if (e.isIntersecting) {
					ordered = true;
					io.disconnect();
				}
			},
			{ rootMargin: '0px 0px -45% 0px', threshold: 0.2 }
		);
		io.observe(root);
		return () => io.disconnect();
	});
</script>

<section class="chaos section container-wide" class:ordered bind:this={root} aria-labelledby="chaos-title">
	<div class="copy">
		<span class="eyebrow"><span class="idx">01</span> — The problem</span>
		<h2 id="chaos-title" class="swap">
			<span class="a" aria-hidden={ordered}>One shipment.<br />28 documents.<br /><em>A dozen parties.</em></span>
			<span class="b" aria-hidden={!ordered}>ZENRES maps<br /><em>every step.</em></span>
		</h2>
		<p>
			Buyers, CHAs, banks, labs, auditors, transporters and the GST portal all want something different, on a different day. ZENRES is designed
			to draft, track and link every one of them from a single order.
		</p>
	</div>
	<ol class="pile" role="list">
		{#each DOCS as [name, who], i (name)}
			{@const s = scatter[i]}
			<li style="--x:{s.x}px; --y:{s.y}px; --r:{s.rot}deg; --z:{s.z}; --i:{i}; --d:{(i % 7) + Math.floor(i / 7)}">
				<svg width="18" height="22" viewBox="0 0 22 26" aria-hidden="true"><path d="M2 2h12l6 6v16H2z" /><path d="M6 13h10M6 17h10M6 21h6" class="ln" /></svg>
				<span class="n">{name}</span>
				<span class="w"><span class="who">{who}</span><span class="auto">Mapped</span></span>
				<svg class="tick" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="M7 12.4l3.2 3.2L17 8.8" /></svg>
			</li>
		{/each}
	</ol>
</section>

<style>
	.chaos {
		overflow-x: clip; /* the scattered pile must never widen the page on phones */
		overflow-y: visible;
		display: grid;
		grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
		gap: clamp(32px, 5vw, 80px);
		align-items: center;
	}
	.copy {
		display: flex;
		flex-direction: column;
		gap: 24px;
		position: relative;
		z-index: 2;
	}
	.swap {
		display: grid;
		font-size: clamp(2.4rem, 4.4vw, 4.6rem);
		letter-spacing: -0.05em;
		line-height: 1;
	}
	.swap > span {
		grid-area: 1 / 1;
		transition:
			opacity 700ms var(--ease-expo),
			transform 900ms var(--ease-expo),
			filter 700ms var(--ease-expo);
	}
	.swap em {
		font-style: normal;
		color: var(--zr-terracotta);
	}
	.swap .b em {
		color: var(--zr-steel);
	}
	.swap .b {
		opacity: 0;
		transform: translateY(24px);
		filter: blur(8px);
	}
	.ordered .swap .a {
		opacity: 0;
		transform: translateY(-24px);
		filter: blur(8px);
	}
	.ordered .swap .b {
		opacity: 1;
		transform: none;
		filter: none;
		transition-delay: 700ms;
	}
	.copy p {
		max-width: 40ch;
		line-height: 1.65;
	}

	.pile {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 10px;
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.pile li {
		position: relative;
		display: grid;
		grid-template-columns: auto 1fr auto;
		grid-template-rows: auto auto;
		column-gap: 10px;
		align-items: center;
		padding: 14px 14px 13px;
		border-radius: 14px;
		background: var(--surface-card);
		border: 1px solid var(--border-hairline);
		box-shadow: 0 18px 40px -26px rgba(17, 17, 17, 0.45);
		transform: translate(var(--x), var(--y)) rotate(var(--r)) scale(var(--z));
		transition:
			transform 1100ms cubic-bezier(0.34, 1.3, 0.64, 1),
			box-shadow 900ms var(--ease-expo),
			border-color 500ms;
		transition-delay: calc(var(--i) * 14ms);
	}
	.ordered .pile li {
		transform: none;
		box-shadow: none;
		border-color: var(--border-hairline);
	}
	.pile svg path {
		fill: none;
		stroke: var(--ink-faint);
		stroke-width: 1.6;
		stroke-linejoin: round;
	}
	.pile svg .ln {
		stroke: var(--border-strong);
	}
	.n {
		grid-column: 2;
		font-weight: 700;
		font-size: 14px;
		line-height: 1.2;
		letter-spacing: -0.01em;
		color: var(--ink-primary);
	}
	.w {
		grid-column: 2;
		display: grid;
		font-size: 12px;
		color: var(--ink-faint);
	}
	.w > span {
		grid-area: 1 / 1;
		transition: opacity 400ms;
	}
	.auto {
		opacity: 0;
		color: var(--ink-primary);
		font-weight: 600;
	}
	.tick {
		grid-column: 3;
		grid-row: 1 / span 2;
		opacity: 0;
		transform: scale(0.4);
		transition:
			opacity 300ms,
			transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.tick circle {
		fill: var(--ink-primary);
	}
	.tick path {
		fill: none;
		stroke: var(--surface-card);
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.ordered .tick {
		opacity: 1;
		transform: none;
		transition-delay: calc(1000ms + var(--d) * 70ms);
	}
	.ordered .who {
		opacity: 0;
		transition-delay: calc(1000ms + var(--d) * 70ms);
	}
	.ordered .auto {
		opacity: 1;
		transition-delay: calc(1000ms + var(--d) * 70ms);
	}
	.ordered .pile li {
		border-color: var(--border-strong);
	}

	@media (max-width: 1100px) {
		.chaos {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 640px) {
		.pile {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.pile li {
			transform: translate(calc(var(--x) * 0.12), calc(var(--y) * 0.25)) rotate(calc(var(--r) * 0.5)) scale(min(var(--z), 1));
		}
	}
</style>
