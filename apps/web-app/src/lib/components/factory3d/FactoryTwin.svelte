<script lang="ts">
	import { onMount } from 'svelte';
	import type { Component } from 'svelte';
	import FallbackSvgMap from './FallbackSvgMap.svelte';
	import ZoneInspector from './ZoneInspector.svelte';
	import { ws } from '$lib/stores/workspace.svelte';
	import { num } from '$lib/format';
	import type { TwinMode } from './palette';
	import { STATE_COLOR, STATE_LABEL, zoneStatus } from './kit';
	import { clock } from './clock.svelte';
	import type { AssetState } from '$lib/demo/seed';

	interface Props {
		initialZone?: string | null;
	}
	let { initialZone = null }: Props = $props();

	type Overlay = 'workers' | 'status' | 'energy' | 'orders' | 'clean';
	let mode = $state<TwinMode>('studio');
	let preset = $state('site');
	let overlay = $state<Overlay>('status');
	let renderer = $state<'loading' | '3d' | '2d'>('loading');
	let lowPower = $state(false);
	let visible = $state(true);
	let stage = $state<HTMLDivElement>();
	let Canvas: Component<Record<string, unknown>> | null = $state(null);
	let Scene: Component<Record<string, unknown>> | null = $state(null);

	const presets = [
		['site', 'Site'],
		['casthouse', 'Cast house'],
		['extrusion', 'Extrusion'],
		['finishing', 'Finishing'],
		['dispatch', 'Packing & dispatch'],
		['utilities', 'Utilities'],
		['cad', 'Top-down']
	];
	const overlays: [Overlay, string][] = [
		['status', 'Machines'],
		['workers', 'Workers'],
		['energy', 'Energy'],
		['orders', 'Orders'],
		['clean', 'Clean']
	];

	const assets = $derived(ws.zones.flatMap((z) => z.assets ?? []));
	const running = $derived(assets.filter((a) => a.state === 'run').length);
	const liveKw = $derived(ws.zones.reduce((s, z) => s + z.live_power_kw, 0));
	const attention = $derived(
		ws.zones
			.map((z) => ({ z, st: zoneStatus(z) }))
			.filter((x) => x.st !== 'ok')
			.sort((a, b) => (a.st === 'alert' ? -1 : 1) - (b.st === 'alert' ? -1 : 1))
	);
	function reason(z: (typeof ws.zones)[number]): string {
		if (z.alerts?.length) return z.alerts[0];
		const a = z.assets?.find((x) => x.state === 'down') ?? z.assets?.find((x) => x.state === 'setup');
		return a ? `${a.name} · ${STATE_LABEL[a.state]}${a.detail ? ` — ${a.detail}` : ''}` : 'Check zone';
	}

	function webgl2(): boolean {
		try {
			return !!document.createElement('canvas').getContext('webgl2');
		} catch {
			return false;
		}
	}

	onMount(() => {
		lowPower = localStorage.getItem('zv-lowpower') === '1';
		const q = new URLSearchParams(location.search);
		clock.still = q.get('still') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (clock.still) clock.t = 14.2;
		if (q.get('twinmode') === 'cad') mode = 'cad';
		if (initialZone) ws.selectedZone = initialZone;
		const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting && !document.hidden), { threshold: 0.05 });
		if (stage) io.observe(stage);
		const vis = () => (visible = !document.hidden);
		document.addEventListener('visibilitychange', vis);
		void boot();
		return () => {
			io.disconnect();
			document.removeEventListener('visibilitychange', vis);
		};
	});

	async function boot() {
		if (!webgl2() || lowPower) {
			renderer = '2d';
			return;
		}
		const [core, scene] = await Promise.all([import('@threlte/core'), import('./FactoryScene.svelte')]);
		Canvas = core.Canvas as unknown as Component<Record<string, unknown>>;
		Scene = scene.default as unknown as Component<Record<string, unknown>>;
		renderer = '3d';
	}

	function toggleLowPower() {
		lowPower = !lowPower;
		localStorage.setItem('zv-lowpower', lowPower ? '1' : '0');
		if (lowPower) renderer = '2d';
		else if (Canvas) renderer = '3d';
		else void boot();
	}

	function select(code: string) {
		ws.selectedZone = code;
	}
	// Top-down switches to the light CAD look; leaving it restores the look the owner had chosen.
	let chosenMode: TwinMode = 'studio';
	function pick(id: string) {
		if (id === 'cad' && preset !== 'cad') {
			chosenMode = mode;
			mode = 'cad';
		} else if (id !== 'cad' && preset === 'cad') mode = chosenMode;
		preset = id;
	}
	const STATES: AssetState[] = ['run', 'idle', 'setup', 'down'];
</script>

<section class="twin" class:cad={mode === 'cad'}>
	<div class="tbar">
		<div class="title">
			<span class="dot dot-live"></span>
			<span class="t">Factory Digital Twin</span>
			<span class="mono sub">{ws.plants[0]?.name ?? 'Plant'} · {ws.zones.length} zones</span>
		</div>
		<div class="kpis mono" aria-label="Plant at a glance">
			<span><b>{running}</b>/{assets.length} machines running</span>
			<span><b>{ws.totalWorkers}</b>/{ws.totalTarget} on shift</span>
			<span><b>{num(liveKw)}</b> kW live</span>
		</div>
		<div class="presets" role="tablist" aria-label="Camera presets">
			{#each presets as [id, label] (id)}
				<button role="tab" aria-selected={preset === id} onclick={() => pick(id)}>{label}</button>
			{/each}
		</div>
	</div>

	<div class="stage" bind:this={stage}>
		{#if renderer === '3d' && Canvas && Scene}
			<Canvas shadows>
				<Scene {mode} {preset} {overlay} {visible} onselect={select} />
			</Canvas>
		{:else if renderer === '2d'}
			<FallbackSvgMap {overlay} onselect={select} dark={mode === 'studio'} />
		{:else}
			<div class="boot mono"><span class="spin"></span>Building the plant model…</div>
		{/if}

		<div class="hud">
			<div class="group">
				<span class="eyebrow">Overlay</span>
				{#each overlays as [id, label] (id)}
					<button class:on={overlay === id} onclick={() => (overlay = id)}>{label}</button>
				{/each}
			</div>
			<div class="group">
				<button class:on={mode === 'studio'} onclick={() => (mode = 'studio')}>Studio</button>
				<button class:on={mode === 'cad'} onclick={() => (mode = 'cad')}>CAD</button>
				<button class:on={lowPower} onclick={toggleLowPower} title="2D fallback for low-power devices">2D</button>
			</div>
		</div>

		{#if attention.length}
			<div class="attn" aria-label="Needs attention">
				<span class="eyebrow">Needs attention</span>
				{#each attention.slice(0, 4) as a (a.z.id)}
					<button class="row" class:alert={a.st === 'alert'} onclick={() => select(a.z.code)}>
						<i></i><span class="mono code">{a.z.code}</span><span class="why">{reason(a.z)}</span>
					</button>
				{/each}
			</div>
		{/if}

		<div class="legend mono">
			{#each STATES as st (st)}
				<span><i class="sw" style="background:{STATE_COLOR[st]}"></i>{STATE_LABEL[st]}</span>
			{/each}
			<span class="hint">Drag to orbit · scroll to zoom · click a building</span>
		</div>
	</div>
</section>

<ZoneInspector />

<style>
	.twin {
		border-radius: var(--radius-lg);
		overflow: hidden;
		background: var(--obsidian);
		border: 1px solid var(--obsidian-line);
		color: var(--ink-inverse);
		transition: background 500ms, border-color 500ms, color 500ms;
	}
	.twin.cad {
		background: var(--surface-card);
		border-color: var(--border-hairline);
		color: var(--ink-primary);
	}
	.tbar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		padding: 12px 14px 12px 18px;
		border-bottom: 1px solid var(--obsidian-line);
		flex-wrap: wrap;
	}
	.cad .tbar {
		border-color: var(--border-hairline);
	}
	.title {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.title .dot {
		color: var(--vault-phosphor);
	}
	.t {
		font-weight: 600;
		font-size: 14px;
	}
	.sub {
		font-size: 11px;
		color: var(--vault-dim);
	}
	.cad .sub {
		color: var(--ink-muted);
	}
	.presets {
		display: flex;
		gap: 2px;
		padding: 3px;
		border-radius: var(--radius-sm);
		background: var(--obsidian-2);
		flex-wrap: wrap;
	}
	.cad .presets {
		background: var(--surface-subtle);
	}
	.presets button,
	.group button {
		height: 26px;
		padding: 0 10px;
		border-radius: 3px;
		font-size: 11.5px;
		color: #8fa39a;
		transition: all 200ms;
		white-space: nowrap;
	}
	.presets button:hover,
	.group button:hover {
		color: var(--ink-inverse);
	}
	.cad .presets button:hover,
	.cad .group button:hover {
		color: var(--ink-primary);
	}
	.presets button[aria-selected='true'],
	.group button.on {
		background: var(--brand-emerald);
		color: #fff;
	}
	.stage {
		position: relative;
		height: clamp(460px, 66vh, 720px);
	}
	.kpis {
		display: flex;
		gap: 14px;
		font-size: 11px;
		color: var(--vault-dim);
		flex-wrap: wrap;
	}
	.kpis b {
		color: var(--ink-inverse);
		font-weight: 600;
	}
	.cad .kpis {
		color: var(--ink-muted);
	}
	.cad .kpis b {
		color: var(--ink-primary);
	}
	.attn {
		position: absolute;
		right: 14px;
		top: 14px;
		width: min(320px, 46%);
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 8px;
		border-radius: var(--radius-sm);
		background: rgba(10, 14, 13, 0.72);
		border: 1px solid var(--obsidian-line);
		backdrop-filter: blur(8px);
	}
	.cad .attn {
		background: rgba(255, 255, 255, 0.88);
		border-color: var(--border-hairline);
	}
	.attn .eyebrow {
		color: var(--vault-dim);
		font-size: 9.5px;
		padding: 0 4px 4px;
	}
	.attn .row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 5px 6px;
		border-radius: 3px;
		text-align: left;
		font-size: 11.5px;
		color: inherit;
	}
	.attn .row:hover {
		background: rgba(153, 199, 242, 0.12);
	}
	.attn .row i {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #9b82c9;
		flex: none;
	}
	.attn .row.alert i {
		background: #e0607e;
		box-shadow: 0 0 0 3px rgba(224, 96, 126, 0.25);
	}
	.attn .code {
		font-size: 10.5px;
		opacity: 0.8;
		flex: none;
	}
	.attn .why {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.boot {
		height: 100%;
		display: grid;
		place-items: center;
		color: var(--vault-dim);
		font-size: 12px;
	}
	.spin {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 10px;
		border: 1.5px solid var(--obsidian-line);
		border-top-color: var(--vault-phosphor);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
		vertical-align: -2px;
	}
	@keyframes spin {
		to { transform: rotate(360deg); }
	}
	.hud {
		position: absolute;
		left: 14px;
		top: 14px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		pointer-events: none;
	}
	.group {
		display: flex;
		align-items: center;
		gap: 2px;
		padding: 3px;
		border-radius: var(--radius-sm);
		background: rgba(10, 14, 13, 0.72);
		border: 1px solid var(--obsidian-line);
		backdrop-filter: blur(8px);
		pointer-events: auto;
		width: fit-content;
	}
	.cad .group {
		background: rgba(255, 255, 255, 0.85);
		border-color: var(--border-hairline);
	}
	.group .eyebrow {
		padding: 0 8px;
		color: var(--vault-dim);
		font-size: 9.5px;
	}
	.cad .group button {
		color: var(--ink-muted);
	}
	.legend {
		position: absolute;
		left: 14px;
		right: 14px;
		bottom: 12px;
		display: flex;
		gap: 16px;
		flex-wrap: wrap;
		font-size: 10.5px;
		color: #8fa39a;
		pointer-events: none;
	}
	.cad .legend {
		color: var(--ink-muted);
	}
	.legend .hint {
		margin-left: auto;
	}
	.sw {
		display: inline-block;
		width: 10px;
		height: 3px;
		margin-right: 6px;
		vertical-align: middle;
	}
	.sw {
		height: 7px;
		width: 7px;
		border-radius: 50%;
	}
	@media (max-width: 700px) {
		.legend .hint { display: none; }
		.attn { display: none; }
	}
</style>
