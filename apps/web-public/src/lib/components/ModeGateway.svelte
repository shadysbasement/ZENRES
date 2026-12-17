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
	let chosen = $state<MarketMode | null>(null);

	const OPTIONS: { id: MarketMode; title: string; line: string; key: string; tone: 'light' | 'dark' }[] = [
		{ id: 'domestic', title: 'Within India', line: 'GST invoices, e-way bills and return loads between Indian cities.', key: '1', tone: 'light' },
		{ id: 'international', title: 'Worldwide', line: 'Export paperwork, EU CBAM reports and overseas buyers.', key: '2', tone: 'dark' }
	];

	function choose(mode: MarketMode) {
		if (chosen) return;
		chosen = mode;
		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		setTimeout(() => onselect(mode), reduced ? 0 : 720);
	}

	onMount(() => {
		const onKey = (e: KeyboardEvent) => {
			if (!open || chosen) return;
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
		document.documentElement.style.overflow = open ? 'hidden' : '';
	});
</script>

{#if open}
	<div class="gateway" class:leaving={chosen !== null} role="dialog" aria-modal="true" aria-labelledby="gw-title">
		<header class="head">
			<Brand size={22} />
			<span class="switch-note">You can switch anytime</span>
		</header>

		<h2 id="gw-title" class="title">
			<span class="w" style="--d:0">Where</span>
			<span class="w" style="--d:1">do</span>
			<span class="w" style="--d:2">you</span>
			<span class="w" style="--d:3">ship?</span>
		</h2>

		<div class="tiles" class:has-hover={hovered !== null}>
			{#each OPTIONS as o, i (o.id)}
				<button
					type="button"
					class="tile {o.tone}"
					class:hot={hovered === o.id}
					class:chosen={chosen === o.id}
					class:faded={chosen !== null && chosen !== o.id}
					style="--i:{i}"
					aria-keyshortcuts={o.key}
					onpointerenter={() => (hovered = o.id)}
					onpointerleave={() => (hovered = null)}
					onfocus={() => (hovered = o.id)}
					onblur={() => (hovered = null)}
					onclick={() => choose(o.id)}
				>
					<span class="art" aria-hidden="true">
						{#if o.id === 'domestic'}
							<svg viewBox="0 0 320 180">
								<path class="road" d="M30 140 C 100 140, 110 60, 180 60 S 270 40, 290 40" />
								<circle class="pin a" cx="30" cy="140" r="6" />
								<circle class="pin b" cx="290" cy="40" r="6" />
								<circle class="pulse a" cx="30" cy="140" r="6" />
								<circle class="pulse b" cx="290" cy="40" r="6" />
								<g class="truck">
									<rect x="-14" y="-8" width="18" height="12" rx="2" />
									<path d="M4 -5 h6 l4 5 v4 h-10 z" />
									<circle cx="-8" cy="6" r="2.6" /><circle cx="8" cy="6" r="2.6" />
								</g>
								<text x="30" y="166" class="lbl">DEL</text>
								<text x="290" y="24" class="lbl" text-anchor="end">BOM</text>
							</svg>
						{:else}
							<svg viewBox="0 0 320 180">
								<circle class="globe" cx="160" cy="210" r="150" />
								<path class="lat" d="M20 150 Q160 110 300 150" />
								<path class="lat" d="M48 108 Q160 74 272 108" />
								<path class="arc" d="M70 136 Q160 -10 262 92" />
								<circle class="pin a" cx="70" cy="136" r="6" />
								<circle class="pin b" cx="262" cy="92" r="6" />
								<circle class="pulse b" cx="262" cy="92" r="6" />
								<g class="ship"><path d="M-10 -3 h20 l-4 7 h-12 z" /><rect x="-4" y="-9" width="7" height="6" rx="1" /></g>
								<text x="70" y="162" class="lbl">JNPT</text>
								<text x="262" y="76" class="lbl" text-anchor="middle">RTM</text>
							</svg>
						{/if}
					</span>
					<span class="copy">
						<span class="t">{o.title}</span>
						<span class="l">{o.line}</span>
					</span>
					<span class="go">
						<span class="key">{o.key}</span>
						<span class="arrow" aria-hidden="true">→</span>
					</span>
				</button>
			{/each}
		</div>
	</div>
{/if}

<style>
	.gateway {
		position: fixed;
		inset: 0;
		z-index: 9999;
		display: grid;
		grid-template-rows: auto auto 1fr;
		gap: clamp(14px, 3vh, 32px);
		padding: clamp(18px, 3vh, 32px) clamp(16px, 4vw, 56px) clamp(16px, 4vh, 40px);
		background: var(--surface-canvas, #f5f5f6);
		color: var(--ink-primary, #111);
		overflow: hidden;
		transition: opacity 400ms ease 360ms;
	}
	.gateway.leaving {
		opacity: 0;
		pointer-events: none;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		animation: fade 600ms ease both;
	}
	.switch-note {
		font-size: 12.5px;
		color: var(--ink-muted, #6b6f77);
	}
	.title {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.28em;
		font-size: clamp(2.6rem, 7vw, 6rem);
		font-weight: 700;
		letter-spacing: -0.055em;
		line-height: 0.95;
	}
	.w {
		display: inline-block;
		animation: word 800ms cubic-bezier(0.16, 1, 0.3, 1) both;
		animation-delay: calc(var(--d) * 70ms + 80ms);
	}
	@keyframes word {
		from {
			opacity: 0;
			transform: translateY(0.45em) rotate(2deg);
			filter: blur(6px);
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}

	/* ---------- tiles ---------- */
	.tiles {
		display: flex;
		gap: clamp(10px, 1.6vw, 20px);
		min-height: 0;
	}
	.tile {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		display: grid;
		grid-template-rows: 1fr auto;
		gap: 18px;
		padding: clamp(18px, 2.6vw, 36px);
		border-radius: 28px;
		text-align: left;
		overflow: hidden;
		cursor: pointer;
		transition:
			flex-grow 700ms cubic-bezier(0.16, 1, 0.3, 1),
			transform 700ms cubic-bezier(0.16, 1, 0.3, 1),
			opacity 400ms ease,
			box-shadow 500ms ease;
		animation: tile-in 900ms cubic-bezier(0.16, 1, 0.3, 1) both;
		animation-delay: calc(var(--i) * 110ms + 260ms);
	}
	@keyframes tile-in {
		from {
			opacity: 0;
			transform: translateY(40px) scale(0.97);
		}
	}
	.tile.light {
		background: #fff;
		border: 1px solid var(--border-hairline, #e3e3e7);
	}
	.tile.dark {
		background: #0e0e0f;
		color: #f5f5f6;
	}
	.tile.hot {
		flex-grow: 1.45;
		box-shadow: 0 40px 80px -40px rgba(17, 17, 17, 0.45);
	}
	.tile:focus-visible {
		outline: 3px solid var(--zr-blue, #436c9b);
		outline-offset: 4px;
	}
	.tile.chosen {
		flex-grow: 8;
		transform: scale(1.01);
	}
	.tile.faded {
		flex-grow: 0.0001;
		opacity: 0;
		padding-inline: 0;
	}

	/* ---------- illustrations ---------- */
	.art {
		display: grid;
		place-items: center;
		min-height: 0;
	}
	.art svg {
		width: min(100%, 520px);
		height: 100%;
		max-height: 46vh;
		overflow: visible;
		transition: transform 700ms cubic-bezier(0.16, 1, 0.3, 1);
	}
	.tile.hot .art svg {
		transform: scale(1.06);
	}
	.road,
	.arc,
	.lat {
		fill: none;
		stroke-linecap: round;
	}
	.road {
		stroke: #c9cad0;
		stroke-width: 3;
		stroke-dasharray: 2 9;
	}
	.arc {
		stroke: #99c7f2;
		stroke-width: 2.5;
		stroke-dasharray: 360;
		stroke-dashoffset: 360;
		animation: draw 1.6s cubic-bezier(0.65, 0, 0.35, 1) 700ms forwards;
	}
	@keyframes draw {
		to {
			stroke-dashoffset: 0;
		}
	}
	.globe {
		fill: none;
		stroke: #2e3035;
		stroke-width: 1.5;
	}
	.lat {
		stroke: #26282c;
		stroke-width: 1.2;
	}
	.pin {
		stroke-width: 3;
	}
	.light .pin {
		fill: #fff;
		stroke: #111;
	}
	.dark .pin {
		fill: #0e0e0f;
		stroke: #99c7f2;
	}
	.pulse {
		fill: none;
		stroke-width: 2;
		transform-box: fill-box;
		transform-origin: center;
		animation: pulse 2.4s ease-out infinite;
	}
	.light .pulse {
		stroke: #436c9b;
	}
	.dark .pulse {
		stroke: #99c7f2;
	}
	.pulse.b {
		animation-delay: 1.2s;
	}
	@keyframes pulse {
		from {
			transform: scale(1);
			opacity: 0.8;
		}
		to {
			transform: scale(4);
			opacity: 0;
		}
	}
	.truck,
	.ship {
		offset-rotate: auto;
		animation: travel 5.5s cubic-bezier(0.65, 0, 0.35, 1) infinite;
	}
	.truck {
		offset-path: path('M30 140 C 100 140, 110 60, 180 60 S 270 40, 290 40');
		fill: #111;
	}
	.truck circle {
		fill: #fff;
		stroke: #111;
		stroke-width: 1.5;
	}
	.ship {
		offset-path: path('M70 136 Q160 -10 262 92');
		fill: #f5f5f6;
		animation-delay: 1.2s;
		animation-duration: 6.5s;
	}
	@keyframes travel {
		0% {
			offset-distance: 0%;
			opacity: 0;
		}
		8%,
		88% {
			opacity: 1;
		}
		100% {
			offset-distance: 100%;
			opacity: 0;
		}
	}
	.tile.hot .truck,
	.tile.hot .ship {
		animation-duration: 3.2s;
	}
	.lbl {
		font: 600 10px var(--font-mono, ui-monospace, monospace);
		letter-spacing: 0.12em;
	}
	.light .lbl {
		fill: #8a8f98;
	}
	.dark .lbl {
		fill: #6b6f77;
	}

	/* ---------- copy ---------- */
	.copy {
		display: flex;
		flex-direction: column;
		gap: 8px;
		max-width: 34ch;
	}
	.t {
		font-size: clamp(1.8rem, 3.4vw, 3rem);
		font-weight: 700;
		letter-spacing: -0.045em;
		line-height: 1;
	}
	.l {
		font-size: clamp(0.92rem, 1.1vw, 1.05rem);
		line-height: 1.45;
		opacity: 0.7;
	}
	.go {
		position: absolute;
		right: clamp(18px, 2.6vw, 36px);
		bottom: clamp(18px, 2.6vw, 36px);
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.key {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 8px;
		font: 600 12px var(--font-mono, ui-monospace, monospace);
		border: 1px solid currentColor;
		opacity: 0.35;
	}
	.arrow {
		display: grid;
		place-items: center;
		width: 52px;
		height: 52px;
		border-radius: 50%;
		font-size: 20px;
		transition:
			transform 500ms cubic-bezier(0.16, 1, 0.3, 1),
			background 300ms;
	}
	.light .arrow {
		background: #111;
		color: #fff;
	}
	.dark .arrow {
		background: #f5f5f6;
		color: #111;
	}
	.tile.hot .arrow {
		transform: translateX(4px) scale(1.08);
	}

	@media (max-width: 760px) {
		.tiles {
			flex-direction: column;
		}
		.tile.hot {
			flex-grow: 1.2;
		}
		.tile.faded {
			padding-block: 0;
		}
		.art svg {
			max-height: 22vh;
		}
		.key {
			display: none;
		}
		.copy {
			padding-right: 56px; /* keep the line clear of the arrow button */
		}
		.arrow {
			width: 44px;
			height: 44px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.w,
		.tile,
		.head,
		.arc,
		.pulse,
		.truck,
		.ship {
			animation: none;
		}
		.arc {
			stroke-dashoffset: 0;
		}
		.truck {
			offset-distance: 55%;
		}
		.ship {
			offset-distance: 60%;
		}
		.tile,
		.gateway {
			transition: none;
		}
	}
</style>
