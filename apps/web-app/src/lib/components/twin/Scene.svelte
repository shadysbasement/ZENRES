<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import { OrbitControls, HTML, interactivity } from '@threlte/extras';
	import { Color, Fog, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
	import type { OrbitControls as OrbitControlsT } from 'three/examples/jsm/controls/OrbitControls.js';
	import Site from './Site.svelte';
	import Hall from './Hall.svelte';
	import Office from './Office.svelte';
	import Equip from './Equip.svelte';
	import Mover from './Mover.svelte';
	import Vehicle from './Vehicle.svelte';
	import { GEO, clock, mats, textTexture, type Look } from './kit.svelte';
	import { ZONES, VIEWS, HALL, MEZZ, centre, size, underMezz, type ZoneDef } from '$lib/demo/plant';
	import { plant } from '$lib/demo/store.svelte';
	import type { MachineState } from '$lib/demo/data';

	export type Overlay = 'status' | 'wip' | 'energy' | 'sensors' | 'people' | 'source';
	/** A camera move request; a new `seq` always triggers, even for the preset already shown. */
	export type CamRequest = { seq: number; view?: string; zone?: string };
	interface Props {
		look: Look;
		cam: CamRequest;
		overlay: Overlay;
		cutaway: boolean;
		labels: boolean;
		visible?: boolean;
		paused?: boolean;
		selected: string | null;
		onselect: (id: string | null) => void;
		/** called when the user takes the camera (orbit/pan/zoom) so no preset reads as active */
		onfree?: () => void;
	}
	let { look, cam, overlay, cutaway, labels, visible = true, paused = false, selected, onselect, onfree }: Props = $props();

	interactivity();
	const { scene, invalidate } = useThrelte();
	const M = $derived(mats(look));
	const night = $derived(look === 'night');
	$effect(() => {
		scene.background = new Color(M.bg);
		scene.fog = new Fog(M.fog, 260, 620);
		invalidate();
	});

	let camera = $state<PerspectiveCamera>();
	let controls = $state<OrbitControlsT>();
	let hovered = $state<string | null>(null);

	let goal: { pos: Vector3; target: Vector3 } | null = null;
	$effect(() => {
		void cam.seq;
		if (cam.zone) {
			const z = ZONES.find((x) => x.id === cam.zone);
			if (!z) return;
			const [cx, cz] = centre(z.rect);
			const [w, d] = size(z.rect);
			const r = Math.max(w, d);
			const y = levelOf(z);
			// Mezzanine rooms are framed from the open south side so the hall's portal frames stay out of shot.
			goal = z.level
				? { pos: new Vector3(cx + 3.5, y + r * 0.7 + 12, MEZZ[3] + r * 0.6 + 8), target: new Vector3(cx, y + 0.5, cz) }
				: { pos: new Vector3(cx + r * 0.55 + 6, y + r * 0.75 + 9, cz + r * 0.95 + 10), target: new Vector3(cx, y + 1, cz) };
		} else {
			const v = VIEWS[cam.view ?? 'site'] ?? VIEWS.site;
			goal = { pos: new Vector3(...v.pos), target: new Vector3(...v.target) };
		}
		invalidate();
	});

	useTask(
		(delta) => {
			let dirty = false;
			if (!clock.still && !paused && visible) {
				clock.t += Math.min(delta, 0.1);
				dirty = true;
			}
			if (goal && camera && controls) {
				const k = 1 - Math.pow(0.0025, delta);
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

	const inHall = (z: ZoneDef) => z.rect[0] >= HALL[0] - 0.01 && z.rect[2] <= HALL[2] + 0.01 && z.rect[1] >= HALL[1] && z.rect[3] <= HALL[3];
	const levelOf = (z: ZoneDef) => z.level ?? (inHall(z) ? 0.15 : 0);
	const st = (id: string): MachineState => plant.machine(id)?.state ?? 'idle';
	const progressOf = (id: string, kind: string) => {
		if (kind !== 'ahu') return 0;
		const w = plant.zoneWork(id)[0];
		return w ? w.done / Math.max(1, w.qty) : -1;
	};

	const EQUIP = new Set(['ahu', 'stores', 'fiber', 'panel', 'ccu', 'lab', 'fab', 'coil', 'fantest', 'dock']);
	const equipZones = ZONES.filter((z) => EQUIP.has(z.kind) || z.id === 'rmstore' || z.id === 'upper');
	const HIT_SKIP = new Set(['mezz', 'expo', 'aisle']);
	const hitZones = ZONES.filter((z) => !HIT_SKIP.has(z.id));

	const LABEL: Record<string, string> = {
		ahu1: 'AHU Asly Cell-1', ahu2: 'AHU Asly Cell-2', ahu3: 'AHU Asly Cell-3', ahu4: 'AHU Asly Cell-4', ahu5: 'AHU Asly Cell-5', ahu6: 'AHU Asly Cell-6',
		fiber: 'Fiber and Laminate Rm', panel1: 'Panel Cell (1)', panel2: 'Panel Cell (2)', panel3: 'Panel Cell (3)', ccu: 'CCU Cell', cculab: 'Lab for CCU',
		fab: 'Production / Fabrication Bay', coil: 'Coil Mfg. Cell', stores: 'Stores · E1a', rmstore: 'RM Store', upper: 'Upper Mezzanine'
	};
	const decal = $derived(
		Object.fromEntries(
			Object.entries(LABEL).map(([id, text]) => [
				id,
				new MeshBasicMaterial({ map: textTexture(text, { fg: night ? '#9fb6d6' : '#3b4c66', w: 1024, h: 160, weight: 750, size: 92 }), transparent: true, depthWrite: false, opacity: 0.9 })
			])
		)
	);

	/* ---------------- overlay colouring ---------------- */
	const heat = (kw: number) => (kw > 25 ? '#ef4b5f' : kw > 12 ? '#e2702c' : kw > 4 ? '#14a3b8' : '#5b9bff');
	function tint(z: ZoneDef): { color: string; opacity: number } | null {
		if (overlay === 'status') {
			const s = plant.zoneStatus(z.id);
			return s === 'alert' ? { color: '#ef4b5f', opacity: 0.32 } : s === 'attention' ? { color: '#8f74e0', opacity: 0.24 } : null;
		}
		if (overlay === 'energy') {
			const kw = plant.zoneKw(z.id);
			return kw > 0 ? { color: heat(kw), opacity: Math.min(0.42, 0.12 + kw / 90) } : null;
		}
		if (overlay === 'wip') {
			const n = plant.zoneWork(z.id).length;
			return n ? { color: '#2f6fd8', opacity: 0.16 + n * 0.1 } : null;
		}
		if (overlay === 'people') {
			const s = plant.staffing[z.id];
			if (!s) return null;
			return s[0] < s[1] * 0.85 ? { color: '#e2702c', opacity: 0.3 } : { color: '#2fbf7f', opacity: 0.16 };
		}
		if (overlay === 'source') return { color: z.source === 'verbatim' ? '#2f6fd8' : z.source === 'video' ? '#14a3b8' : '#e2702c', opacity: 0.22 };
		return null;
	}
	/**
	 * Labels for ground-floor cells under the mezzanine deck are lifted off the deck: a partly covered
	 * cell labels its open part, a fully covered one hangs its label just outside the deck edge.
	 */
	function pinPos(z: ZoneDef, cx: number, cz: number, y: number, h: number): [number, number, number] {
		if (!underMezz(z)) return [cx, y + h + 1.2, cz];
		if (z.rect[2] > MEZZ[2] + 2) return [(Math.max(z.rect[0], MEZZ[2]) + z.rect[2]) / 2, y + h + 1.2, cz];
		return [MEZZ[2] + 1.6, y + 3.4, cz];
	}
	function pin(z: ZoneDef): { title: string; value: string; tone: string } | null {
		const ms = plant.zoneMachines(z.id);
		if (overlay === 'status') {
			if (z.kind === 'ahu') {
				const w = plant.zoneWork(z.id)[0];
				return { title: z.code, value: w ? `${w.id.slice(-3)} · ${w.done}/${w.qty}` : 'Free', tone: w ? 'ok' : 'idle' };
			}
			if (!ms.length) return null;
			const run = ms.filter((m) => m.state === 'run').length;
			const s = plant.zoneStatus(z.id);
			return { title: z.code, value: `${run}/${ms.length} running`, tone: s === 'alert' ? 'alert' : s === 'attention' ? 'warn' : 'ok' };
		}
		if (overlay === 'energy') {
			const kw = plant.zoneKw(z.id);
			return kw ? { title: z.code, value: `${Math.round(kw)} kW`, tone: kw > 25 ? 'alert' : kw > 12 ? 'warn' : 'ok' } : null;
		}
		if (overlay === 'wip') {
			const ws = plant.zoneWork(z.id);
			return ws.length ? { title: z.code, value: ws.map((w) => w.id.slice(-3)).join(' · '), tone: 'accent' } : null;
		}
		if (overlay === 'people') {
			const s = plant.staffing[z.id];
			return s && z.id !== 'office' ? { title: z.code, value: `${s[0]}/${s[1]} crew`, tone: s[0] < s[1] * 0.85 ? 'warn' : 'ok' } : null;
		}
		if (overlay === 'source') return { title: z.code, value: z.source === 'verbatim' ? 'Sample layout' : z.source === 'video' ? 'Sample workflow' : 'Illustrative', tone: z.source === 'verbatim' ? 'accent' : z.source === 'video' ? 'cyan' : 'warn' };
		return null;
	}
	const sensorPos = (zid: string, i: number): [number, number, number] => {
		const z = ZONES.find((x) => x.id === zid);
		if (!z) return [0, 0, 0];
		const [cx, cz] = centre(z.rect);
		const [w, d] = size(z.rect);
		return [cx - w * 0.32 + (i % 3) * w * 0.32, levelOf(z) + 3.4 + Math.floor(i / 3) * 2.2 + (i % 2) * 0.9, cz - d * 0.25 + (i % 2) * d * 0.3];
	};
	const sensorGroups = $derived(
		Object.entries(
			plant.sensors.reduce<Record<string, typeof plant.sensors>>((acc, s) => {
				(acc[s.zone] ??= []).push(s);
				return acc;
			}, {})
		)
	);

	const SEL = '#f5ed31'; // palette-ok — brand lemon selection highlight

	function cursor(on: boolean) {
		document.body.style.cursor = on ? 'pointer' : '';
	}
</script>

<T.PerspectiveCamera makeDefault position={VIEWS.site.pos} fov={34} near={0.5} far={1400} bind:ref={camera}>
	<OrbitControls bind:ref={controls} enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.12} minDistance={6} maxDistance={420} target={VIEWS.site.target} onstart={() => {
			goal = null;
			onfree?.();
		}} />
</T.PerspectiveCamera>

<T.AmbientLight intensity={night ? 0.28 : 0.55} color={night ? '#8fa8d6' : '#ffffff'} />
<T.HemisphereLight args={[night ? '#3b5683' : '#ffffff', night ? '#05080d' : '#b9c4cf', night ? 0.45 : 0.85]} />
<T.DirectionalLight
	position={night ? [60, 140, -80] : [-95, 130, 70]}
	intensity={night ? 0.45 : 2.3}
	color={night ? '#a8c1ff' : '#fff6ea'}
	castShadow
	shadow.mapSize={[2048, 2048]}
	shadow.bias={-0.0003}
	shadow.normalBias={0.02}
	shadow.camera.left={-110}
	shadow.camera.right={110}
	shadow.camera.top={80}
	shadow.camera.bottom={-80}
	shadow.camera.near={1}
	shadow.camera.far={420}
/>

<Site {M} />
<Hall {M} {cutaway} {night} craneState={st('m-crane')} />
<Office {M} {cutaway} {night} />

<!-- equipment, decals and overlays per zone -->
{#each equipZones as z (z.id)}
	{@const [cx, cz] = centre(z.rect)}
	<T.Group position={[cx, levelOf(z), cz]}>
		<Equip {z} {M} {st} progress={progressOf(z.id, z.kind)} crew={plant.staffing[z.id]?.[0] ?? 0} />
	</T.Group>
{/each}
{#each Object.keys(LABEL) as id (id)}
	{@const z = ZONES.find((x) => x.id === id)!}
	{@const [cx] = centre(z.rect)}
	{@const [w] = size(z.rect)}
	{@const lw = Math.min(w - 1.2, 11)}
	<T.Mesh geometry={GEO.plane} material={decal[id]} position={[cx, levelOf(z) + 0.04, id === 'upper' ? centre(z.rect)[1] : z.rect[3] - 0.9]} rotation.x={-Math.PI / 2} scale={[lw, lw * 0.156, 1]} />
{/each}
{#each hitZones as z (z.id)}
	{@const [cx, cz] = centre(z.rect)}
	{@const [w, d] = size(z.rect)}
	{@const y = levelOf(z)}
	{@const tn = tint(z)}
	{@const hot = hovered === z.id || selected === z.id}
	{@const h = z.id === 'office' ? 13 : z.kind === 'lawn' || z.kind === 'parking' ? 3 : y > 1 ? 3.2 : z.rect[1] < HALL[1] || !inHall(z) ? 4.5 : 5}
	{#if tn}
		<T.Mesh geometry={GEO.plane} position={[cx, y + 0.06, cz]} rotation.x={-Math.PI / 2} scale={[w - 0.2, d - 0.2, 1]}>
			<T.MeshBasicMaterial color={tn.color} transparent opacity={tn.opacity} depthWrite={false} />
		</T.Mesh>
	{/if}
	{#if hot}
		<T.Mesh geometry={GEO.box} position={[cx, y + h / 2, cz]} scale={[w + 0.3, h, d + 0.3]}>
			<T.MeshBasicMaterial color={selected === z.id ? SEL : '#ffffff'} transparent opacity={selected === z.id ? 0.16 : 0.09} depthWrite={false} />
		</T.Mesh>
		<T.Mesh geometry={GEO.plane} position={[cx, y + 0.08, cz]} rotation.x={-Math.PI / 2} scale={[w + 0.3, d + 0.3, 1]}>
			<T.MeshBasicMaterial color={SEL} transparent opacity={0.3} depthWrite={false} />
		</T.Mesh>
	{/if}
	<T.Mesh
		geometry={GEO.box}
		material={M.hit}
		position={[cx, y + h / 2, cz]}
		scale={[w, h, d]}
		onpointerenter={(e: { stopPropagation: () => void }) => {
			e.stopPropagation();
			hovered = z.id;
			cursor(true);
		}}
		onpointerleave={() => {
			if (hovered === z.id) hovered = null;
			cursor(false);
		}}
		onclick={(e: { stopPropagation: () => void }) => {
			e.stopPropagation();
			onselect(z.id);
		}}
	/>
	{#if labels}
		{@const p = pin(z)}
		{#if p}
			<HTML position={pinPos(z, cx, cz, y, h)} center zIndexRange={[40, 0]} pointerEvents="none">
				<div class="pin {p.tone}" class:night class:hot>
					<span class="c">{p.title}</span><span class="v">{p.value}</span>
				</div>
			</HTML>
		{/if}
	{/if}
{/each}

<!-- live sensor beacons -->
{#if overlay === 'sensors'}
	{#each sensorGroups as [zid, list] (zid)}
		{#each list as s, i (s.id)}
			{@const out = s.value > s.hi || s.value < s.lo}
			{@const pos = sensorPos(zid, i)}
			<T.Mesh geometry={GEO.sphere} position={pos} scale={0.45 + (Math.sin(clock.t * 3 + i) + 1) * 0.06}>
				<T.MeshBasicMaterial color={out ? '#ef4b5f' : s.layer === 'product' ? '#5b9bff' : s.layer === 'lab' ? '#8f74e0' : '#14a3b8'} />
			</T.Mesh>
			<T.Mesh geometry={GEO.box} position={[pos[0], pos[1] / 2, pos[2]]} scale={[0.03, pos[1], 0.03]}>
				<T.MeshBasicMaterial color={night ? '#4a6488' : '#9fb3cc'} />
			</T.Mesh>
			{#if labels}
				<HTML position={[pos[0], pos[1] + 0.9, pos[2]]} center zIndexRange={[39, 0]} pointerEvents="none">
					<div class="chip" class:night class:out><b>{s.unit === 'state' ? (s.value ? 'LEAK' : 'dry') : s.value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}</b>{s.unit === 'state' ? '' : ` ${s.unit}`}</div>
				</HTML>
			{/if}
		{/each}
	{/each}
{/if}

<!-- moving vehicles: aisle forklift, tugger on the secondary aisle, road traffic -->
<Mover path={[[-30, -8.6], [58, -8.6], [58, -6.4], [-30, -6.4]]} speed={3.2} running={plant.machine('m-fork1')?.state === 'run'}>
	<T.Group position.y={0.15}><Vehicle kind="forklift" {M} load /></T.Group>
</Mover>
<Mover path={[[-34, 7.7], [60, 7.7], [60, 8.8], [-34, 8.8]]} speed={2.2} offset={0.4}>
	<T.Group position.y={0.15} scale={0.8}><Vehicle kind="forklift" {M} /></T.Group>
</Mover>
<Mover path={[[-75.5, -200], [-75.5, 200]]} closed={false} speed={9}>
	<T.Group rotation.y={0}><Vehicle kind="truck" {M} /></T.Group>
</Mover>
<Mover path={[[-80.5, 200], [-80.5, -200]]} closed={false} speed={11} offset={0.5}>
	<Vehicle kind="car" {M} tint={1} />
</Mover>
<Mover path={[[200, 39.5], [-90, 39.5]]} closed={false} speed={8} offset={0.2}>
	<Vehicle kind="truck" {M} />
</Mover>

<style>
	.pin {
		display: flex;
		align-items: center;
		font: 550 11px/1 'Urbanist Variable', sans-serif;
		white-space: nowrap;
		border-radius: 10px;
		overflow: hidden;
		background: rgba(255, 255, 255, 0.86);
		color: #0d0c0b;
		box-shadow: 0 10px 24px -12px rgba(13, 12, 11, 0.5);
		backdrop-filter: blur(8px);
		transition: transform 240ms cubic-bezier(0.16, 1, 0.3, 1);
		user-select: none;
	}
	.pin.night {
		background: rgba(26, 25, 23, 0.88);
		color: #f3f2ee;
	}
	.pin.hot {
		transform: translateY(-4px) scale(1.08);
	}
	.c {
		padding: 5px 7px;
		background: #0d0c0b;
		color: #f3f2ee;
		font-weight: 650;
		letter-spacing: 0.02em;
	}
	.v {
		padding: 5px 8px;
	}
	.ok .c { background: var(--lemon); color: #0d0c0b; }
	.warn .c { background: var(--peach); color: #0d0c0b; }
	.alert .c { background: #e0444b; color: #fff; }
	.accent .c { background: #0d0c0b; color: var(--lemon); }
	.cyan .c { background: #1e86d8; color: #fff; }
	.idle .c { background: #8e8a84; color: #fff; }
	.night.accent .c { background: var(--lemon); color: #0d0c0b; }
	.chip {
		display: flex;
		align-items: baseline;
		gap: 3px;
		padding: 3px 8px;
		border-radius: 9px;
		background: rgba(255, 255, 255, 0.88);
		color: #0d0c0b;
		font: 500 11px/1.2 'Urbanist Variable', sans-serif;
		white-space: nowrap;
		box-shadow: 0 8px 18px -10px rgba(13, 12, 11, 0.5);
	}
	.chip b {
		font-weight: 700;
	}
	.chip.night {
		background: rgba(26, 25, 23, 0.9);
		color: #f3f2ee;
	}
	.chip.out {
		background: #e0444b;
		color: #fff;
	}
</style>
