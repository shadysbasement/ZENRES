<script lang="ts">
	import { onMount, untrack, type Component } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { PCFShadowMap } from 'three';
	import Icon from '$lib/components/ui/Icon.svelte';
	import PlanSvg from './PlanSvg.svelte';
	import Inspector from './Inspector.svelte';
	import { clock } from './kit.svelte';
	import type { Overlay, CamRequest } from './Scene.svelte';
	import { VIEWS, resolveZone } from '$lib/flakt/plant';
	import { plant } from '$lib/flakt/store.svelte';
	import { theme } from '$lib/stores/theme.svelte';

	interface Props {
		compact?: boolean;
		height?: string;
	}
	let { compact = false, height = 'min(78vh, 820px)' }: Props = $props();

	/** The preset the camera is resting on; null once a zone fly-to or a manual orbit moves it away. */
	let activeView = $state<string | null>('site');
	/** Every camera move is a new request, so re-clicking the same preset always fires. */
	let cam = $state<CamRequest>({ seq: 0, view: 'site' });
	let overlay = $state<Overlay>('status');
	let cutaway = $state(true);
	let labels = $state(true);
	let paused = $state(false);
	let mode = $state<'loading' | '3d' | 'plan'>('loading');
	let lowPower = $state(false);
	let visible = $state(true);
	let full = $state(false);
	let stage = $state<HTMLDivElement>();
	let root = $state<HTMLDivElement>();
	let Canvas: Component<Record<string, unknown>> | null = $state(null);
	let Scene: Component<Record<string, unknown>> | null = $state(null);

	const look = $derived(theme.dark ? 'night' : 'day');
	const overlays: [Overlay, string, string][] = [
		['status', 'Machines', 'activity'],
		['wip', 'Orders', 'clipboard'],
		['energy', 'Energy', 'zap'],
		['sensors', 'Sensors', 'thermo'],
		['people', 'Crew', 'users'],
		['source', 'Fidelity', 'eye']
	];
	const LEGEND: Record<Overlay, [string, string][]> = {
		status: [['var(--ok)', 'Running'], ['var(--violet)', 'Setup / sensor out of range'], ['var(--alert)', 'Machine down']],
		wip: [['var(--text)', 'Cell holding open work orders (darker = more)']],
		energy: [['#5b9bff', '< 4 kW'], ['#14a3b8', '4–12 kW'], ['#e2702c', '12–25 kW'], ['#ef4b5f', '> 25 kW']],
		sensors: [['#5b9bff', 'Product-embedded'], ['#8f74e0', 'QA lab & rigs'], ['#14a3b8', 'Shop floor & machines'], ['#ef4b5f', 'Out of range']],
		people: [['var(--ok)', 'Crewed to plan'], ['var(--warn)', 'Below 85 % of plan']],
		source: [['#2f6fd8', 'Read verbatim off the plaque'], ['#14a3b8', 'Correlated from the tour video'], ['#e2702c', 'Inferred (not on public drawings)']]
	};

	// The URL is the single source of truth for the selected zone on the full twin page.
	const urlZone = $derived(compact ? null : resolveZone(page.url.searchParams.get('zone')));
	const selected = $derived(compact ? null : plant.selectedZone);

	$effect(() => {
		const z = urlZone;
		if (compact) return;
		untrack(() => {
			if (z === plant.selectedZone) return;
			plant.selectedZone = z;
			if (z) flyToZone(z);
		});
	});

	function flyToZone(z: string) {
		activeView = null;
		cam = { seq: cam.seq + 1, zone: z };
	}
	function setView(v: string) {
		activeView = v;
		cam = { seq: cam.seq + 1, view: v };
		if (v === 'plan') labels = true;
	}

	function webgl2() {
		try {
			return !!document.createElement('canvas').getContext('webgl2');
		} catch {
			return false;
		}
	}
	async function boot() {
		if (!webgl2() || lowPower) {
			mode = 'plan';
			return;
		}
		const [core, scene] = await Promise.all([import('@threlte/core'), import('./Scene.svelte')]);
		Canvas = core.Canvas as unknown as Component<Record<string, unknown>>;
		Scene = scene.default as unknown as Component<Record<string, unknown>>;
		mode = '3d';
	}

	onMount(() => {
		lowPower = localStorage.getItem('zr-twin-lowpower') === '1';
		const q = new URLSearchParams(location.search);
		clock.still = q.get('still') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (clock.still) clock.t = 12;
		const v = q.get('view');
		if (v && VIEWS[v] && !compact) setView(v);
		const ov = q.get('overlay') as Overlay | null;
		if (ov && overlays.some(([id]) => id === ov)) overlay = ov;
		// Canonicalise aliases such as ?zone=UPR → ?zone=upper so the address bar matches the selection.
		const raw = q.get('zone');
		if (!compact && raw && urlZone && raw !== urlZone) setZoneUrl(urlZone);
		const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting && !document.hidden), { threshold: 0.02 });
		if (stage) io.observe(stage);
		const vis = () => (visible = !document.hidden);
		document.addEventListener('visibilitychange', vis);
		const fs = () => (full = document.fullscreenElement === root);
		document.addEventListener('fullscreenchange', fs);
		void boot();
		return () => {
			io.disconnect();
			document.removeEventListener('visibilitychange', vis);
			document.removeEventListener('fullscreenchange', fs);
		};
	});

	function setZoneUrl(id: string | null) {
		const url = new URL(page.url);
		if (id) url.searchParams.set('zone', id);
		else url.searchParams.delete('zone');
		goto(url.pathname + url.search, { replaceState: true, noScroll: true, keepFocus: true });
	}
	function select(id: string | null) {
		if (compact) {
			if (id) goto(`/twin?zone=${id}`);
			return;
		}
		if (id && id === plant.selectedZone) flyToZone(id);
		else setZoneUrl(id);
	}
	function toggleMode() {
		if (mode === 'plan') {
			if (Canvas) mode = '3d';
			else {
				lowPower = false;
				localStorage.setItem('zr-twin-lowpower', '0');
				void boot();
			}
		} else mode = 'plan';
	}
	async function toggleFull() {
		if (document.fullscreenElement) await document.exitFullscreen();
		else await root?.requestFullscreen?.();
	}
</script>

<div class="twin" class:compact class:full bind:this={root} style="--h:{height}">
	<div class="tbar">
		{#if !compact}
			<div class="views" role="group" aria-label="Camera views">
				{#each Object.entries(VIEWS) as [id, v] (id)}
					<button class="chip" aria-pressed={activeView === id && mode === '3d'} onclick={() => setView(id)} disabled={mode !== '3d'}>{v.label}</button>
				{/each}
			</div>
		{/if}
		<div class="tabs ov" role="group" aria-label="Overlay">
			{#each overlays as [id, label, icon] (id)}
				<button aria-pressed={overlay === id} onclick={() => (overlay = id)} title={label}><Icon name={icon} size={13} /><span>{label}</span></button>
			{/each}
		</div>
		<div class="tg">
			{#if !compact}
				<button class="icon-btn" aria-pressed={cutaway} onclick={() => (cutaway = !cutaway)} title={cutaway ? 'Show roof & walls' : 'Cut away roof & front walls'} aria-label="Toggle cutaway"><Icon name="layers" size={16} /></button>
				<button class="icon-btn" aria-pressed={labels} onclick={() => (labels = !labels)} title="Labels" aria-label="Toggle labels"><Icon name="target" size={16} /></button>
				<button class="icon-btn" onclick={() => (paused = !paused)} title={paused ? 'Resume motion' : 'Pause motion'} aria-label={paused ? 'Resume motion' : 'Pause motion'}><Icon name={paused ? 'play' : 'pause'} size={15} /></button>
			{/if}
			<button class="icon-btn" onclick={toggleMode} title={mode === 'plan' ? '3D view' : '2D plan'} aria-label={mode === 'plan' ? 'Switch to 3D view' : 'Switch to 2D plan'}><Icon name={mode === 'plan' ? 'cube' : 'grid'} size={16} /></button>
			{#if !compact}<button class="icon-btn" onclick={toggleFull} title="Full screen" aria-label="Full screen"><Icon name={full ? 'x' : 'monitor'} size={16} /></button>{/if}
			{#if compact}<a class="btn btn-sm" href="/twin">Open twin <Icon name="arrow" size={13} /></a>{/if}
		</div>
	</div>

	<div class="stage" class:with-insp={!!selected} bind:this={stage}>
		<div class="viewport">
			{#if mode === '3d' && Canvas && Scene}
				<Canvas shadows={PCFShadowMap} renderMode="on-demand" dpr={[1, 1.75]}>
					<Scene {look} {cam} {overlay} cutaway={compact ? true : cutaway} labels={compact ? true : labels} {visible} {paused} {selected} onselect={select} onfree={() => (activeView = null)} />
				</Canvas>
			{:else if mode === 'plan'}
				<div class="planwrap"><PlanSvg {overlay} {selected} onselect={select} /></div>
			{:else}
				<div class="loading"><span class="spin"></span>Loading the Plot 87 model…</div>
			{/if}

			<div class="legend">
				{#each LEGEND[overlay] as [c, l] (l)}<span><i style="background:{c}"></i>{l}</span>{/each}
			</div>
			{#if !compact && mode === '3d' && !selected}
				<div class="hint fine">Drag to orbit · right-drag to pan · scroll to zoom · click a cell to inspect</div>
			{/if}
		</div>

		{#if selected}
			<Inspector zoneId={selected} onclose={() => select(null)} />
		{/if}
	</div>
</div>

<style>
	.twin {
		position: relative;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--r-lg);
		overflow: hidden;
		box-shadow: var(--shadow-1);
		backdrop-filter: var(--blur);
		-webkit-backdrop-filter: var(--blur);
	}
	.twin.full {
		border-radius: 0;
	}
	.tbar {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border-bottom: 1px solid var(--hair);
		flex-wrap: wrap;
		z-index: 2;
	}
	.views {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
	}
	.chip {
		height: 30px;
		padding: 0 11px;
		border-radius: 10px;
		font-size: 12px;
		font-weight: 550;
		color: var(--text-2);
		border: 1px solid var(--border);
		background: var(--surface-2);
		transition: all 150ms;
	}
	.chip:hover:not(:disabled) {
		color: var(--text);
		background: var(--surface-solid);
	}
	.chip[aria-pressed='true'] {
		background: var(--text);
		border-color: var(--text);
		color: var(--bg);
	}
	.chip:disabled {
		opacity: 0.45;
	}
	.ov {
		margin-left: auto;
	}
	.ov button {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.compact .ov {
		margin-left: 0;
	}
	.tg {
		display: flex;
		gap: 2px;
		align-items: center;
		margin-left: auto;
	}
	.compact .tg {
		gap: 6px;
	}
	.tg .icon-btn[aria-pressed='true'] {
		background: var(--surface-3);
	}
	.stage {
		position: relative;
		isolation: isolate;
		height: var(--h);
		min-height: 320px;
		background: var(--surface-2);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	/* Desktop: the inspector is a side column, so it never covers the model or the plan. */
	.stage.with-insp {
		grid-template-columns: minmax(0, 1fr) min(380px, 36%);
	}
	.full .stage {
		height: calc(100vh - 54px);
	}
	.viewport {
		position: relative;
		min-width: 0;
		min-height: 0;
	}
	.viewport :global(canvas) {
		display: block;
		outline: none;
	}
	.planwrap {
		position: absolute;
		inset: 0;
	}
	.loading {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		align-content: center;
		gap: 12px;
		color: var(--muted);
		font-size: 13px;
	}
	.spin {
		width: 26px;
		height: 26px;
		border-radius: 50%;
		border: 2.5px solid var(--border-strong);
		border-top-color: var(--text);
		animation: spin 800ms linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.legend {
		position: absolute;
		left: 12px;
		bottom: 12px;
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
		padding: 7px 11px;
		border-radius: 12px;
		background: var(--surface-glass);
		backdrop-filter: blur(10px);
		border: 1px solid var(--border);
		font-size: 11.5px;
		color: var(--text-2);
		max-width: calc(100% - 24px);
		pointer-events: none;
	}
	.legend span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.legend i {
		width: 10px;
		height: 10px;
		border-radius: 3px;
	}
	.hint {
		position: absolute;
		right: 14px;
		bottom: 14px;
		pointer-events: none;
	}
	@media (max-width: 900px) {
		.ov span {
			display: none;
		}
		.views {
			flex-wrap: nowrap;
			overflow-x: auto;
			width: 100%;
			scrollbar-width: none;
		}
		.chip {
			flex: none;
		}
		.hint {
			display: none;
		}
		/* Mobile: the inspector becomes a bottom sheet over the lower part of the stage. */
		.stage.with-insp {
			grid-template-columns: minmax(0, 1fr);
		}
		.stage {
			height: max(var(--h), 560px);
		}
	}
</style>
