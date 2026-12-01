<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import { OrbitControls, HTML, interactivity } from '@threlte/extras';
	import { Color, PerspectiveCamera, Vector3 } from 'three';
	import type { OrbitControls as OrbitControlsT } from 'three/examples/jsm/controls/OrbitControls.js';
	import Site from './Site.svelte';
	import Building from './Building.svelte';
	import Equipment from './Equipment.svelte';
	import { PAL, type TwinMode } from './palette';
	import { GEO, SHELL, kindOf, mats, zoneStatus } from './kit';
	import { clock } from './clock.svelte';
	import { ws } from '$lib/stores/workspace.svelte';

	export type Overlay = 'workers' | 'status' | 'energy' | 'orders' | 'clean';
	interface Props {
		mode: TwinMode;
		preset: string;
		overlay: Overlay;
		visible?: boolean;
		onselect: (code: string) => void;
	}
	let { mode, preset, overlay, visible = true, onselect }: Props = $props();

	interactivity();
	const { scene, invalidate } = useThrelte();
	const M = $derived(mats(mode));
	$effect(() => {
		scene.background = new Color(PAL[mode].bg);
		invalidate();
	});

	let camera = $state<PerspectiveCamera>();
	let controls = $state<OrbitControlsT>();
	let hovered = $state<string | null>(null);

	const PRESETS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
		site: { pos: [118, 104, 142], target: [0, 0, 4] },
		casthouse: { pos: [-40, 40, 12], target: [-60, 0, -20] },
		extrusion: { pos: [8, 44, 18], target: [-8, 0, -20] },
		finishing: { pos: [62, 42, 16], target: [48, 0, -20] },
		dispatch: { pos: [70, 40, 62], target: [56, 0, 24] },
		utilities: { pos: [-44, 36, 62], target: [-60, 0, 28] },
		cad: { pos: [0, 248, 6.5], target: [0, 0, 6] }
	};
	let goal: { pos: Vector3; target: Vector3 } | null = null;
	$effect(() => {
		const p = PRESETS[preset] ?? PRESETS.site;
		goal = { pos: new Vector3(...p.pos), target: new Vector3(...p.target) };
		invalidate();
	});

	useTask(
		(delta) => {
			let dirty = false;
			if (!clock.still && visible) {
				clock.t += Math.min(delta, 0.1);
				dirty = true;
			}
			if (goal && camera && controls) {
				const k = 1 - Math.pow(0.002, delta);
				camera.position.lerp(goal.pos, k);
				controls.target.lerp(goal.target, k);
				controls.update();
				if (camera.position.distanceTo(goal.pos) < 0.05) goal = null;
				dirty = true;
			}
			if (dirty) invalidate();
		},
		{ autoInvalidate: false }
	);

	const batchesIn = (code: string) => ws.batches.filter((b) => b.zone_code === code && b.stage !== 'shipped' && b.stage !== 'scheduled');
	const skusIn = (code: string) => new Set(batchesIn(code).map((b) => b.product_id)).size;
	const tonnesIn = (code: string) => batchesIn(code).reduce((s, b) => s + (b.stage === 'in_production' ? b.produced_qty : b.packaged_qty), 0);
	const tco2hr = (z: (typeof ws.zones)[number]) => z.live_power_kw * 0.000727 + z.fuel_lph * 0.00268;

	const crates = $derived(Math.round(ws.batches.filter((b) => b.zone_code === 'PACK-1').reduce((s, b) => s + b.packaged_qty, 0) * 1.2));
	const stock = $derived(
		ws.inventory
			.filter((i) => i.category === 'raw_material' || i.category === 'finished_good')
			.slice(0, 4)
			.map((i) => ({ pct: Math.min(1, i.qty / Math.max(1, i.reorder * 2.2)), low: i.qty < i.reorder }))
	);

	function cursor(on: boolean) {
		document.body.style.cursor = on ? 'pointer' : '';
	}
</script>

<T.PerspectiveCamera makeDefault position={PRESETS.site.pos} fov={32} near={1} far={1200} bind:ref={camera}>
	<OrbitControls
		bind:ref={controls}
		enableDamping
		dampingFactor={0.08}
		maxPolarAngle={Math.PI / 2.15}
		minDistance={10}
		maxDistance={340}
		target={PRESETS.site.target}
		onstart={() => (goal = null)}
	/>
</T.PerspectiveCamera>

<T.AmbientLight intensity={mode === 'studio' ? 0.5 : 1.0} />
<T.HemisphereLight args={[mode === 'studio' ? '#d1e2f9' : '#ffffff', mode === 'studio' ? '#202b3d' : '#d8e3f1', mode === 'studio' ? 0.65 : 0.8]} />
<T.DirectionalLight
	position={[70, 120, 60]}
	intensity={mode === 'studio' ? 1.7 : 1.5}
	castShadow
	shadow.mapSize={[2048, 2048]}
	shadow.bias={-0.0004}
	shadow.camera.left={-110}
	shadow.camera.right={110}
	shadow.camera.top={80}
	shadow.camera.bottom={-80}
	shadow.camera.far={400}
/>
<T.DirectionalLight position={[-60, 40, -60]} intensity={0.35} color="#9cc4b4" />

<Site {M} />

{#each ws.zones as z (z.id)}
	{@const [w, h, d] = z.size}
	{@const kind = kindOf(z)}
	{@const shell = SHELL[kind]}
	{@const hot = hovered === z.code || ws.selectedZone === z.code}
	{@const status = zoneStatus(z)}
	{@const off = shell === 'block' ? 0.55 : shell === 'shed' ? 0.3 : 0.12}
	<T.Group position={[z.pos[0], 0, z.pos[2]]}>
		<Building size={z.size} {shell} {M} {status} floors={kind === 'office' ? 3 : 1} />
		<T.Group position.y={off}>
			<Equipment zone={z} {kind} {M} crates={kind === 'packing' ? crates : 0} stock={kind === 'warehouse' ? stock : []} />
		</T.Group>
		{#if hot}
			<T.Mesh geometry={GEO.box} position.y={(h + 1) / 2} scale={[w + 0.6, h + 1, d + 0.6]}>
				<T.MeshBasicMaterial color={PAL[mode].accent} transparent opacity={0.08} depthWrite={false} />
			</T.Mesh>
		{/if}
		<!-- hit volume -->
		<T.Mesh
			geometry={GEO.box}
			material={M.hit}
			position.y={(h + 1) / 2}
			scale={[w, h + 1, d]}
			onpointerenter={(e: { stopPropagation: () => void }) => {
				e.stopPropagation();
				hovered = z.code;
				cursor(true);
			}}
			onpointerleave={() => {
				if (hovered === z.code) hovered = null;
				cursor(false);
			}}
			onclick={(e: { stopPropagation: () => void }) => {
				e.stopPropagation();
				onselect(z.code);
			}}
		/>

		{#if overlay !== 'clean'}
			{@const run = z.assets?.filter((a) => a.state === 'run').length ?? 0}
			{@const total = z.assets?.length ?? 0}
			<HTML position={[0, h + 3.2, 0]} center pointerEvents="none" zIndexRange={[40, 0]}>
				<div class="pin" class:hot class:dark={mode === 'studio'} class:alert={status === 'alert'} class:attn={status === 'attention'}>
					<span class="code">{z.code}</span>
					{#if overlay === 'workers'}
						<span class="p"><b>{z.active_workers}</b>/{z.shift_target_workers} on shift</span>
					{:else if overlay === 'status'}
						<span class="p">{total ? `${run}/${total} running` : 'No machines'}{status === 'alert' ? ' · alert' : ''}</span>
					{:else if overlay === 'energy'}
						<span class="p" class:warm={tco2hr(z) > 0.3}>{Math.round(z.live_power_kw)} kW · {tco2hr(z).toFixed(2)} tCO₂e/h</span>
					{:else}
						<span class="p">{skusIn(z.code)} SKUs · {tonnesIn(z.code).toFixed(1)} t</span>
					{/if}
				</div>
			</HTML>
		{/if}
	</T.Group>
{/each}

<style>
	.pin {
		display: flex;
		align-items: center;
		font-family: 'IBM Plex Mono', monospace;
		font-size: 10px;
		white-space: nowrap;
		border-radius: 3px;
		overflow: hidden;
		background: #fff;
		border: 1px solid #d8e3f1;
		color: #2c3b50;
		box-shadow: 0 6px 18px -8px rgba(14, 20, 18, 0.4);
		transition: transform 300ms cubic-bezier(0.16, 1, 0.3, 1), border-color 300ms;
		user-select: none;
	}
	.pin.dark {
		background: rgba(10, 14, 13, 0.88);
		border-color: #24332d;
		color: #dfe7e3;
	}
	.pin.hot {
		transform: translateY(-4px) scale(1.08);
		border-color: #99c7f2;
	}
	.code {
		padding: 3px 6px;
		background: #2c3b50;
		color: #99c7f2;
		letter-spacing: 0.04em;
	}
	.pin.attn .code {
		background: #9b82c9;
		color: #fff;
	}
	.pin.alert .code {
		background: #e0607e;
		color: #fff;
	}
	.dark .code {
		background: #7b95bb;
		color: #e8f3ee;
	}
	.p {
		padding: 3px 7px;
	}
	.p b {
		font-weight: 600;
	}
	.warm {
		color: #c3899d;
	}
</style>
