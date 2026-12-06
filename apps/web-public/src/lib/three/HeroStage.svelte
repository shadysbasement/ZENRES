<script lang="ts">
	import { onMount } from 'svelte';
	import type { Component } from 'svelte';
	import { webglAvailable } from './shared';
	import { ui } from '$lib/stores/ui.svelte';
	import type { HotspotId } from './HeroScene.svelte';

	interface Props {
		play: boolean;
	}
	let { play }: Props = $props();

	type Hotspot = { n: string; pillar: string; title: string; body: string; stat: [string, string]; href: string };
	const EXPORT_HOTSPOTS: Record<HotspotId, { n: string; pillar: string; title: string; body: string; stat: [string, string]; href: string }> = {
		factory: {
			n: '01',
			pillar: 'Costing · Production · QC',
			title: 'Your plant, on autopilot',
			body: 'Quotes, T&A plans and three-tier inspections run from the records you already keep in Tally and on the floor.',
			stat: ['3', 'inspections per order — inline, midline, final'],
			href: '#lifecycle'
		},
		container: {
			n: '02',
			pillar: 'Compliance · Documents',
			title: 'Paperwork that files itself',
			body: 'Invoice, packing list, e-way bill and shipping bill are drafted from one order — and every batch carries a QR passport.',
			stat: ['28', 'documents per shipment, handled'],
			href: '#lifecycle'
		},
		freight: {
			n: '03',
			pillar: 'FreightLink network',
			title: 'No empty kilometres',
			body: 'Once your consignment is delivered, the freed container is re-dispatched to the next shipper’s load in the ZENRES network.',
			stat: ['0', 'empty runs back to base'],
			href: '#freightlink'
		},
		port: {
			n: '04',
			pillar: 'Shipping · Payment',
			title: 'From port to paid',
			body: 'FOB on board, B/L held until funds land, then e-BRC, RoDTEP and drawback filed — the cycle closes itself.',
			stat: ['$51,456', 'realised, loop closed'],
			href: '#lifecycle'
		}
	};

	/** The same four stations, told for a factory that sells within India. */
	const DOMESTIC_HOTSPOTS: Record<HotspotId, Hotspot> = {
		factory: {
			n: '01',
			pillar: 'Tally · Production · QC',
			title: 'Your plant, live in 3D',
			body: 'Orders, machines, crews and stock from your Tally books and the floor, on a live 3D twin of your own plant.',
			stat: ['1', 'twin of your whole plant, always current'],
			href: '#lifecycle'
		},
		container: {
			n: '02',
			pillar: 'GST · Dispatch documents',
			title: 'GST paperwork that files itself',
			body: 'Tax invoice, e-invoice IRN, e-way bill and delivery challan are drafted from one order — every batch still carries a QR passport.',
			stat: ['4', 'GST documents per dispatch, handled'],
			href: '#lifecycle'
		},
		freight: {
			n: '03',
			pillar: 'FreightLink India',
			title: 'No empty kilometres',
			body: 'Once your load is delivered, the freed truck is matched to the next shipper’s load in the ZENRES network.',
			stat: ['0', 'empty runs back to base'],
			href: '#freightlink'
		},
		port: {
			n: '04',
			pillar: 'Delivery · Collection',
			title: 'From dispatch to paid',
			body: 'Digital proof of delivery, invoice follow-up and payment matched back into Tally — the cycle closes itself.',
			stat: ['₹4.28 L', 'collected, loop closed'],
			href: '#lifecycle'
		}
	};
	const HOTSPOTS = $derived<Record<HotspotId, Hotspot>>(ui.mode === 'domestic' ? DOMESTIC_HOTSPOTS : EXPORT_HOTSPOTS);

	let host: HTMLDivElement;
	let Canvas: Component<Record<string, unknown>> | null = $state(null);
	let Scene: Component<Record<string, unknown>> | null = $state(null);
	let shadowMapType = $state<number>(1);
	let status = $state<'loading' | 'ready' | 'fallback'>('loading');
	let active = $state(true);
	let hovered = $state<HotspotId | null>(null);
	let selected = $state<HotspotId | null>(null);
	let interacted = $state(false);
	const focus = $derived(selected ?? hovered);
	const info = $derived(focus ? HOTSPOTS[focus] : null);

	onMount(() => {
		const io = new IntersectionObserver(([e]) => (active = e.isIntersecting), { rootMargin: '120px' });
		io.observe(host);
		if (!webglAvailable()) {
			status = 'fallback';
			return () => io.disconnect();
		}
		Promise.all([import('@threlte/core'), import('./HeroScene.svelte'), import('three')])
			.then(([core, scene, three]) => {
				Canvas = core.Canvas as unknown as Component<Record<string, unknown>>;
				Scene = scene.default as unknown as Component<Record<string, unknown>>;
				shadowMapType = three.PCFShadowMap;
				status = 'ready';
			})
			.catch(() => (status = 'fallback'));
		return () => io.disconnect();
	});

	function select(id: HotspotId) {
		selected = selected === id ? null : id;
		interacted = true;
	}
</script>

<div class="stage" bind:this={host} class:ready={status === 'ready' && play}>
	<div class="aura" aria-hidden="true"></div>
	<div class="canvas" role="img" aria-label="Interactive 3D model of a ZENRES-connected factory, container, freight loop and export port">
		{#if status === 'ready' && Canvas && Scene}
			<Canvas shadows={shadowMapType} dpr={[1, 1.75]}>
				<Scene {play} {active} {selected} {hovered} onhover={(id: HotspotId | null) => (hovered = id)} onselect={select} />
			</Canvas>
		{:else if status === 'fallback'}
			<div class="fallback">
				<svg viewBox="0 0 400 300" aria-hidden="true">
					<defs>
						<linearGradient id="hs-g" x1="0" x2="1"><stop offset="0" stop-color="#dcdce0" /><stop offset="1" stop-color="#b9bcc2" /></linearGradient>
					</defs>
					<path d="M40 200 L200 110 L360 200 L200 290 Z" fill="#f4f4f3" stroke="#e2e2e1" />
					<path d="M90 190 L170 145 L230 178 L150 223 Z" fill="#fafafa" stroke="#e6e6e6" />
					<rect x="230" y="190" width="60" height="26" rx="5" fill="url(#hs-g)" />
				</svg>
			</div>
		{:else}
			<div class="loading"><span></span></div>
		{/if}
	</div>

	{#if status === 'ready'}
		<div class="hint" class:gone={interacted}>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><circle cx="12" cy="12" r="3" /></svg>
			Drag to explore · tap a marker
		</div>
	{/if}

	<div class="legend" role="tablist" aria-label="Explore the platform">
		{#each Object.entries(HOTSPOTS) as [id, h] (id)}
			<button
				role="tab"
				aria-selected={focus === id}
				onpointerenter={() => (hovered = id as HotspotId)}
				onpointerleave={() => (hovered = null)}
				onclick={() => select(id as HotspotId)}
			>
				<span class="n">{h.n}</span>{h.pillar.replace('ZENRES ', '')}
			</button>
		{/each}
	</div>

	{#key focus}
		{#if info}
			<aside class="info" aria-live="polite">
				<span class="eyebrow">{info.n} — {info.pillar}</span>
				<h3>{info.title}</h3>
				<p>{info.body}</p>
				<div class="stat"><span class="num">{info.stat[0]}</span><span>{info.stat[1]}</span></div>
				<a href={info.href} class="more">Explore <span aria-hidden="true">→</span></a>
			</aside>
		{/if}
	{/key}
</div>

<style>
	.stage {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 520px;
		opacity: 0;
		transform: translateY(24px) scale(0.985);
		transition:
			opacity 1.4s var(--ease-expo) 0.35s,
			transform 1.6s var(--ease-expo) 0.35s;
	}
	.stage.ready {
		opacity: 1;
		transform: none;
	}
	.aura {
		position: absolute;
		inset: 8% 4% 10% 6%;
		border-radius: 50%;
		background:
			radial-gradient(closest-side at 38% 46%, rgba(220, 220, 224, 0.55), transparent 70%),
			radial-gradient(closest-side at 66% 58%, rgba(200, 201, 206, 0.35), transparent 72%);
		filter: blur(20px);
		pointer-events: none;
		animation: aura 12s ease-in-out infinite alternate;
	}
	@keyframes aura {
		to {
			transform: translate3d(2%, -2%, 0) scale(1.05);
		}
	}
	.canvas {
		position: absolute;
		inset: 0;
		touch-action: pan-y;
	}
	.canvas :global(canvas) {
		outline: none;
	}
	.loading {
		height: 100%;
		display: grid;
		place-items: center;
	}
	.loading span {
		width: 26px;
		height: 26px;
		border-radius: 50%;
		border: 2px solid var(--border-strong);
		border-top-color: var(--brand-emerald);
		animation: spin 0.9s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.fallback {
		height: 100%;
		display: grid;
		place-items: center;
	}
	.fallback svg {
		width: 80%;
	}
	.hint {
		position: absolute;
		left: 50%;
		bottom: 84px;
		transform: translateX(-50%);
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 7px 14px;
		border-radius: 999px;
		background: rgba(252, 253, 255, 0.6);
		border: 1px solid rgba(255, 255, 255, 0.85);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		font-size: 12px;
		font-weight: 500;
		color: var(--ink-secondary);
		pointer-events: none;
		transition: opacity 600ms var(--ease-out);
		animation: hint 2.4s ease-in-out infinite;
	}
	.hint.gone {
		opacity: 0;
	}
	@keyframes hint {
		50% {
			transform: translateX(-50%) translateY(-3px);
		}
	}
	.legend {
		position: absolute;
		left: 50%;
		bottom: 8px;
		transform: translateX(-50%);
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		width: max-content;
		max-width: calc(100% - 24px);
		gap: 4px;
		padding: 4px;
		border-radius: 22px;
		background: rgba(252, 253, 255, 0.62);
		border: 1px solid rgba(255, 255, 255, 0.9);
		box-shadow: 0 10px 30px -16px rgba(17, 17, 17, 0.45);
		backdrop-filter: blur(14px) saturate(1.4);
		-webkit-backdrop-filter: blur(14px) saturate(1.4);
	}
	.legend button {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		height: 28px;
		padding: 0 9px 0 4px;
		border-radius: 999px;
		font-size: 11px;
		font-weight: 600;
		color: var(--ink-secondary);
		white-space: nowrap;
		transition: background 300ms, color 300ms;
	}
	.legend .n {
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--surface-subtle);
		font-size: 9.5px;
		font-weight: 700;
		transition: background 300ms;
	}
	.legend button[aria-selected='true'] {
		background: #fff;
		color: var(--ink-primary);
		box-shadow: 0 2px 10px -4px rgba(17, 17, 17, 0.4);
	}
	.legend button[aria-selected='true'] .n {
		background: #111111;
		color: #f5f5f6;
	}
	.info {
		position: absolute;
		right: 2%;
		top: 4%;
		width: min(300px, 46%);
		padding: 18px 18px 16px;
		border-radius: var(--radius-md);
		background: rgba(252, 253, 255, 0.72);
		border: 1px solid rgba(255, 255, 255, 0.95);
		box-shadow: 0 24px 60px -28px rgba(17, 17, 17, 0.55);
		backdrop-filter: blur(18px) saturate(1.5);
		-webkit-backdrop-filter: blur(18px) saturate(1.5);
		display: flex;
		flex-direction: column;
		gap: 8px;
		animation: info-in 600ms var(--ease-expo);
	}
	@keyframes info-in {
		from {
			opacity: 0;
			transform: translateY(10px) scale(0.98);
		}
	}
	.info h3 {
		font-size: 1.2rem;
		letter-spacing: -0.02em;
	}
	.info p {
		font-size: 13px;
		line-height: 1.55;
	}
	.stat {
		display: flex;
		align-items: baseline;
		gap: 8px;
		padding-top: 8px;
		border-top: 1px solid rgba(201, 202, 207, 0.6);
		font-size: 11.5px;
		color: var(--ink-muted);
	}
	.stat .num {
		font-size: 1.5rem;
		font-weight: 600;
		letter-spacing: -0.03em;
		background: linear-gradient(105deg, var(--brand-emerald), var(--accent-cobalt));
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
	}
	.more {
		align-self: flex-start;
		font-size: 12.5px;
		font-weight: 600;
		color: var(--brand-emerald);
	}
	@media (max-width: 760px) {
		.legend button {
			padding: 0 8px 0 4px;
			font-size: 0;
			gap: 0;
		}
		.info {
			left: 4%;
			right: 4%;
			top: auto;
			bottom: 60px;
			width: auto;
		}
		.hint {
			display: none;
		}
	}
</style>
