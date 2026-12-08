<script lang="ts">
	import { T } from '@threlte/core';
	import { MeshBasicMaterial } from 'three';
	import B from './B.svelte';
	import C from './C.svelte';
	import Andon from './Andon.svelte';
	import Worker from './Worker.svelte';
	import Vehicle from './Vehicle.svelte';
	import { GEO, clock, textTexture, type Mats } from './kit.svelte';
	import { size, type ZoneDef } from '$lib/flakt/plant';
	import type { MachineState } from '$lib/flakt/data';

	interface Props {
		z: ZoneDef;
		M: Mats;
		st: (id: string) => MachineState;
		/** 0–1 progress of the order being built here, or -1 when the cell is empty */
		progress: number;
		crew: number;
	}
	let { z, M, st, progress, crew }: Props = $props();
	const [w, d] = $derived(size(z.rect));
	const t = $derived(clock.t);
	const on = (id: string) => st(id) === 'run';

	// AHU section lengths (filter, coil, fan, mixing, humidifier, attenuator…)
	const SECTIONS = [1.5, 2.3, 1.2, 2.6, 1.7, 1.9];
	const secX = (n: number) => {
		const out: { x: number; l: number }[] = [];
		let x = -5.8;
		for (let i = 0; i < n; i++) {
			out.push({ x: x + SECTIONS[i] / 2, l: SECTIONS[i] });
			x += SECTIONS[i] + 0.08;
		}
		return out;
	};
	const unitA = $derived(progress < 0 ? 6 : Math.max(2, Math.min(6, 2 + Math.round(progress * 4))));
	const unitB = $derived(progress < 0 ? 0 : progress > 0.5 ? 3 : 1);

	const AISLE_SIGN = new MeshBasicMaterial({ map: textTexture('E1a7', { fg: '#ffffff', bg: '#16408a', w: 256, h: 128, weight: 750 }) });
	const AHRI = new MeshBasicMaterial({ map: textTexture('AHRI CERTIFIED · COIL SECTION', { fg: '#ffffff', bg: '#127f81', w: 1024, h: 128, weight: 700, size: 60 }) });
	const LAB = new MeshBasicMaterial({ map: textTexture('LAB FOR CCU', { fg: '#ffffff', bg: '#5b3fb0', w: 512, h: 112, weight: 700 }) });
	const binMat = (i: number) => (i % 5 === 3 ? M.bin2 : i % 4 === 1 ? M.carton : M.bin);

	const particles = Array.from({ length: 8 }, (_, i) => i);
	const blades = Array.from({ length: 9 }, (_, i) => (i / 9) * Math.PI * 2);
</script>

{#snippet section(x: number, l: number, zc: number, dpt: number)}
	<B p={[x, 0.22, zc]} s={[l, 2.2, dpt]} m={M.panel} />
	<B p={[x - l / 2, 0.22, zc]} s={[0.07, 2.24, dpt + 0.06]} m={M.panelEdge} />
	<B p={[x + l / 2, 0.22, zc]} s={[0.07, 2.24, dpt + 0.06]} m={M.panelEdge} />
	<B p={[x, 2.36, zc]} s={[l + 0.04, 0.08, dpt + 0.06]} m={M.panelEdge} />
	<B p={[x, 0.7, zc + dpt / 2 + 0.01]} s={[Math.min(1, l - 0.35), 1.3, 0.03]} m={M.cabinet} cast={false} />
	<B p={[x + Math.min(1, l - 0.35) / 2 - 0.12, 1.3, zc + dpt / 2 + 0.04]} s={[0.05, 0.25, 0.05]} m={M.steelDark} cast={false} />
{/snippet}

{#snippet rack(len: number, h: number, levels: number, zc: number, seed: number)}
	{@const bays = Math.round(len / 2.8)}
	{#each Array.from({ length: bays + 1 }, (_, i) => -len / 2 + (i * len) / bays) as x (x)}
		{#each [-0.5, 0.5] as k (k)}<B p={[x, 0, zc + k]} s={[0.09, h, 0.09]} m={M.rackUpright} />{/each}
	{/each}
	{#each Array.from({ length: levels }, (_, i) => ((i + 1) * h) / (levels + 0.15)) as y, li (y)}
		{#each [-0.5, 0.5] as k (k)}<B p={[0, y - 0.12, zc + k]} s={[len, 0.12, 0.07]} m={M.rackBeam} />{/each}
		{#each Array.from({ length: bays * 2 }, (_, i) => -len / 2 + (i + 0.5) * (len / (bays * 2))) as bx, bi (bx)}
			{#if (bi + li + seed) % 7 !== 0}
				<B p={[bx, y, zc]} s={[len / (bays * 2) - 0.25, (h / (levels + 0.15)) * 0.55, 0.85]} m={binMat(bi + li * 3 + seed)} />
			{/if}
		{/each}
	{/each}
{/snippet}

{#snippet cabinet(x: number, zc: number, open: boolean)}
	<B p={[x, 0, zc]} s={[2.6, 0.14, 1.1]} m={M.wood} />
	<B p={[x, 0.14, zc]} s={[2.5, 1.98, 0.9]} m={M.cabinet} />
	<B p={[x, 0.14, zc + 0.46]} s={[2.5, 0.12, 0.04]} m={M.cabinetDark} cast={false} />
	{#if open}
		<B p={[x - 0.6, 0.5, zc + 0.46]} s={[1.1, 1.3, 0.02]} m={M.cabinetDark} cast={false} />
		<C p={[x - 0.6, 1.15, zc + 0.48]} r={0.42} h={0.05} axis="z" m={M.ecFan} cast={false} />
	{:else}
		<B p={[x + 0.7, 1.35, zc + 0.47]} s={[0.32, 0.22, 0.02]} m={M.screen} cast={false} />
	{/if}
{/snippet}

{#snippet glassWalls(ww: number, dd: number, h: number, door = true)}
	<B p={[0, 0, -dd / 2]} s={[ww, h, 0.08]} m={M.glass} cast={false} />
	<B p={[-ww / 2, 0, 0]} s={[0.08, h, dd]} m={M.glass} cast={false} />
	<B p={[ww / 2, 0, 0]} s={[0.08, h, dd]} m={M.glass} cast={false} />
	{#if door}
		<B p={[-ww / 4 - 0.7, 0, dd / 2]} s={[ww / 2 - 1.4, h, 0.08]} m={M.glass} cast={false} />
		<B p={[ww / 4 + 0.7, 0, dd / 2]} s={[ww / 2 - 1.4, h, 0.08]} m={M.glass} cast={false} />
	{:else}
		<B p={[0, 0, dd / 2]} s={[ww, h, 0.08]} m={M.glass} cast={false} />
	{/if}
	{#each [[-ww / 2, -dd / 2], [ww / 2, -dd / 2], [-ww / 2, dd / 2], [ww / 2, dd / 2]] as [x, zz] (x + ':' + zz)}<B p={[x, 0, zz]} s={[0.12, h, 0.12]} m={M.mullion} />{/each}
	<B p={[0, h - 0.06, -dd / 2]} s={[ww, 0.12, 0.12]} m={M.mullion} />
	<B p={[0, h - 0.06, dd / 2]} s={[ww, 0.12, 0.12]} m={M.mullion} />
{/snippet}

{#if z.kind === 'ahu'}
	<!-- two AHUs on skids; the front unit grows section by section with the order's progress -->
	{#each [{ zc: -2.4, n: unitA }, { zc: 2.6, n: unitB }] as u (u.zc)}
		<B p={[0.3, 0, u.zc]} s={[12, 0.22, 2.1]} m={M.skid} />
		{#each secX(u.n) as s (s.x)}{@render section(s.x, s.l, u.zc, 1.9)}{/each}
		{#if u.n > 0}<B p={[secX(u.n)[0].x - 0.3, 2.42, u.zc]} s={[2.2, 0.06, 1.96]} m={M.flaktBlue} cast={false} />{/if}
	{/each}
	<B p={[5.2, 0, 5]} s={[1.8, 0.9, 0.8]} m={M.machineGrey} />
	<B p={[3.4, 0, 5.2]} s={[0.7, 1, 0.5]} m={M.amadaRed} />
	<Andon p={[5.9, 0, -5.4]} state={progress < 0 ? 'idle' : 'run'} {M} />
	{#each Array.from({ length: Math.min(crew, 3) }, (_, i) => i) as i (i)}<Worker x={-3 + i * 3.2} z={0.2 + (i % 2) * 0.3} {M} phase={i + z.code.length} />{/each}
{:else if z.id === 'stores'}
	{#each [-4.2, 0, 4.2] as zc, i (zc)}{@render rack(14, 4.2, 3, zc, i * 3)}{/each}
	<T.Mesh geometry={GEO.plane} material={AISLE_SIGN} position={[7.6, 3.4, -2.1]} rotation.y={Math.PI / 2} scale={[0.9, 0.45, 1]} />
	<T.Group position={[-2 + ((Math.sin(t * 0.25) + 1) / 2) * 6, 0, 2.1]}><Vehicle kind="forklift" {M} load /></T.Group>
	<Worker x={4} z={-2.1} {M} phase={2} />
{:else if z.id === 'fiber'}
	<B p={[0, 0, -d / 2 + 0.1]} s={[w - 0.4, 1.2, 0.2]} m={M.masonry} />
	<B p={[-w / 2 + 0.2, 0, 0]} s={[0.2, 1.2, d - 0.4]} m={M.masonry} />
	<B p={[w / 2 - 0.2, 0, 0]} s={[0.2, 1.2, d - 0.4]} m={M.masonry} />
	<B p={[-3, 0, d / 2 - 0.1]} s={[w - 6.4, 1.2, 0.2]} m={M.masonry} />
	<B p={[0, 1.2, -d / 2 + 0.1]} s={[w - 0.4, 2, 0.08]} m={M.glass} cast={false} />
	<B p={[-3, 1.2, d / 2 - 0.1]} s={[w - 6.4, 2, 0.08]} m={M.glass} cast={false} />
	{#each [-5, -3.6, -2.2] as x (x)}
		{#each [-2.6, -1.6, -0.6] as zz (zz)}<C p={[x, 0.45, zz]} r={0.45} h={1.4} axis="x" m={M.insulation} />{/each}
	{/each}
	{#each [0, 1, 2, 3] as i (i)}<B p={[3, i * 0.12, -2]} s={[3, 0.12, 2]} m={i % 2 ? M.alu : M.panel} />{/each}
	<B p={[1.5, 0, 2.6]} s={[5, 0.9, 1.8]} m={M.machineGrey} />
	<B p={[1.5, 0.9, 2.6]} s={[4.4, 0.06, 1.4]} m={M.insulation} />
	<Worker x={1.5} z={1.4} {M} phase={1} />
{:else if z.id === 'panel1'}
	<!-- Amada AE 2510 NT servo-electric turret punch -->
	<T.Group position={[-3.5, 0, -0.6]}>
		<B p={[0, 0, 0]} s={[6, 0.95, 2.8]} m={M.machineDark} />
		<B p={[0, 0, -1.6]} s={[6, 2.6, 0.9]} m={M.amadaRed} />
		<B p={[0, 1.75, -0.6]} s={[6, 0.75, 2.4]} m={M.amadaRed} />
		<B p={[0, 2.5, -0.6]} s={[5.2, 0.1, 2]} m={M.machineDark} />
		<C p={[0.4, 1.35, -0.2]} r={0.9} h={0.35} m={M.steelLight} />
		<C p={[0.4, 1.05, -0.2]} r={0.9} h={0.2} m={M.steelDark} />
		<B p={[on('m-amada') ? Math.sin(t * 1.7) * 1.8 : 0, 1.2 - (on('m-amada') ? Math.abs(Math.sin(t * 11)) * 0.12 : 0), 0.8]} s={[0.5, 0.3, 0.5]} m={M.steelDark} />
		<B p={[0, 0, 2.6]} s={[6.4, 0.86, 2.6]} m={M.machineGrey} />
		<B p={[on('m-amada') ? Math.sin(t * 1.7) * 1.8 : 0, 0.87, 2]} s={[2.5, 0.02, 1.25]} m={M.alu} cast={false} />
		<B p={[4, 0, 2]} s={[0.4, 1.3, 0.4]} m={M.machineDark} />
		<B p={[4, 1.3, 2]} s={[0.9, 0.65, 0.12]} m={M.screen} />
		<Andon p={[-3.4, 0, -2]} state={st('m-amada')} {M} h={2.8} />
	</T.Group>
	{#each [0, 1, 2] as i (i)}
		<B p={[6 + i * 2.9, 0, -2.8]} s={[2.6, 0.15, 1.4]} m={M.wood} />
		<B p={[6 + i * 2.9, 0.15, -2.8]} s={[2.5, 0.5 + i * 0.15, 1.25]} m={i === 1 ? M.panel : M.alu} />
	{/each}
	<B p={[8, 0, 2.6]} s={[3, 0.8, 1.2]} m={M.steel} />
	<B p={[-10.5, 0, 1.5]} s={[2.4, 0.9, 1.2]} m={M.machineGrey} />
	<Worker x={1.8} z={2.6} {M} phase={0} />
	<Worker x={6.5} z={-1.6} {M} phase={3} />
{:else if z.id === 'panel2'}
	<!-- EHP 110 + companion CNC press brakes -->
	{#each [{ x: -6, id: 'm-ehp110' }, { x: 4.5, id: 'm-pb2' }] as pb (pb.id)}
		<T.Group position={[pb.x, 0, -0.8]}>
			{#each [-2.2, 2.2] as x (x)}<B p={[x, 0, 0]} s={[0.4, 3.1, 1.9]} m={M.machineBlue} />{/each}
			<B p={[0, 0, 0.2]} s={[4.2, 0.95, 0.55]} m={M.machineBlue} />
			<B p={[0, 2.05 - (on(pb.id) ? Math.abs(Math.sin(t * 1.4 + pb.x)) * 0.32 : 0), 0.2]} s={[4.2, 0.75, 0.5]} m={M.machineDark} />
			<B p={[0, 2.55, -0.7]} s={[4.6, 0.6, 0.5]} m={M.machineBlue} />
			<B p={[0, 0.95, -0.7]} s={[3.6, 0.3, 0.6]} m={M.steelDark} />
			{#each [-1.4, 1.4] as x (x)}<B p={[x, 0.9, 0.95]} s={[0.12, 0.08, 0.9]} m={M.steelLight} />{/each}
			{#each [-2.6, 2.6] as x (x)}<B p={[x, 0, 0.75]} s={[0.1, 1.9, 0.1]} m={M.safety} />{/each}
			<B p={[2.9, 0, 0.4]} s={[0.35, 1.4, 0.35]} m={M.machineDark} />
			<B p={[2.9, 1.4, 0.4]} s={[0.7, 0.5, 0.1]} m={M.screen} />
			<Andon p={[-2.7, 0, -1]} state={st(pb.id)} {M} h={3} />
		</T.Group>
		<Worker x={pb.x + 0.4} z={1.2} {M} phase={pb.x} />
	{/each}
	{#each [0, 1] as i (i)}
		<B p={[10.5, 0, -2.4 + i * 3.6]} s={[2.4, 0.8, 1.4]} m={M.steel} />
		<B p={[10.5, 0.8, -2.4 + i * 3.6]} s={[2.2, 0.4, 1.2]} m={M.panel} />
	{/each}
{:else if z.id === 'panel3'}
	<!-- double-skin panel assembly & curing -->
	{#each [-8, -1.5] as x (x)}
		{#each [-2.3, 1.7] as zz (zz)}
			<B p={[x, 0, zz]} s={[5.6, 0.85, 1.7]} m={M.machineGrey} />
			<B p={[x, 0.85, zz]} s={[5, 0.06, 1.4]} m={M.panel} />
			<B p={[x, 0.91, zz]} s={[4.9, 0.05, 1.35]} m={M.insulation} />
		{/each}
	{/each}
	<T.Group position={[5.5, 0, -1.6]}>
		{#each [-1.6, 1.6] as x (x)}<B p={[x, 0, 0]} s={[0.3, 2.6, 2]} m={M.steel} />{/each}
		<B p={[0, 2.3, 0]} s={[3.6, 0.4, 2.2]} m={M.steelDark} />
		<B p={[0, 0, 0]} s={[3, 0.8, 1.8]} m={M.machineDark} />
		{#each [0, 1, 2, 3] as i (i)}<B p={[0, 0.8 + i * 0.32, 0]} s={[2.8, 0.06, 1.7]} m={M.panel} />{/each}
		<Andon p={[-2, 0, -1.2]} state={st('m-foam')} {M} />
	</T.Group>
	{#each [0, 1, 2, 3, 4, 5] as i (i)}<B p={[9.2 + i * 0.12, 0, 2.6]} s={[0.07, 2, 1.6]} r={[0, 0, -0.12]} m={M.panel} />{/each}
	<Worker x={-8} z={-0.6} {M} phase={1} />
	<Worker x={-1.5} z={0.3} {M} phase={4} />
{:else if z.id === 'ccu'}
	<!-- Multi-DENCO assembly islands -->
	{#each [{ x: -6.5, id: 'm-ccu-a' }, { x: 3.5, id: 'm-ccu-b' }] as isl (isl.id)}
		{#each [-3, 0, 3] as zz, i (zz)}{@render cabinet(isl.x, zz, i === 1)}{/each}
		<Andon p={[isl.x + 1.8, 0, -4.8]} state={st(isl.id)} {M} />
		<Worker x={isl.x + 1.7} z={1.5} {M} phase={isl.x} />
	{/each}
	<T.Group position={[9.6, 0, 2]}>
		<B p={[0, 0, 0]} s={[1.6, 0.9, 1]} m={M.machineGrey} />
		<B p={[0, 0.9, -0.3]} s={[0.6, 0.4, 0.06]} m={M.screen} />
		{#each [-0.5, 0, 0.5] as x, i (x)}<C p={[x, 1.6, 0.25]} r={0.14} h={1.4} m={i === 1 ? M.cylinderGas2 : M.cylinderGas} />{/each}
		<Andon p={[0.9, 0, -0.6]} state={st('m-charge')} {M} h={2} />
	</T.Group>
	<B p={[10, 0, -4]} s={[1.8, 1.6, 1.2]} m={M.carton} />
{:else if z.id === 'cculab'}
	{@render glassWalls(w - 0.6, d - 0.6, 3.4)}
	<T.Mesh geometry={GEO.plane} material={LAB} position={[0, 3.75, d / 2 - 0.28]} scale={[3.4, 0.74, 1]} />
	<T.Group position={[-1.2, 0, -2]}>
		<B p={[0, 0, 0]} s={[6.4, 3.1, 4]} m={M.cabinet} />
		<B p={[0, 0.2, 2.01]} s={[2, 2.4, 0.04]} m={M.cabinetDark} cast={false} />
		<B p={[0, 1.4, 2.04]} s={[0.8, 0.6, 0.03]} m={M.glass} cast={false} />
		<B p={[2.6, 1.7, 2.02]} s={[0.6, 0.4, 0.03]} m={M.screen} cast={false} />
		<B p={[0, 3.1, 0]} s={[3, 0.9, 2]} m={M.machineGrey} />
		<Andon p={[3.4, 0, 1.8]} state={st('m-chamber')} {M} h={2.2} />
	</T.Group>
	<B p={[1.5, 0, 4]} s={[4, 0.78, 1.2]} m={M.wood} />
	{#each [-0.2, 1.5, 3.2] as x (x)}<B p={[x, 0.78, 3.85]} s={[1.1, 0.7, 0.06]} m={M.screen} />{/each}
	<Worker x={1.5} z={5} {M} phase={2} />
{:else if z.id === 'fab'}
	<!-- BAV three-roll plate bending: rolling a fan casing -->
	<T.Group position={[-12, 0, -1]}>
		<B p={[0, 0, 0]} s={[4.4, 1.05, 1.9]} m={M.machineBlue} />
		{#each [-2.4, 2.4] as x (x)}<B p={[x, 0, 0]} s={[0.5, 1.9, 1.9]} m={M.machineBlue} />{/each}
		{#each [[0, 1.55, 0], [0, 1.2, -0.45], [0, 1.2, 0.45]] as [x, y, zz] (y + ':' + zz)}<C p={[x, y, zz]} r={0.2} h={4.6} axis="x" m={M.steelLight} />{/each}
		<T.Group position={[0, 2.85, 0]} rotation.x={on('m-bav') ? t * 0.7 : 0.3}>
			<T.Mesh geometry={GEO.tube} material={M.alu} rotation.z={Math.PI / 2} scale={[2.4, 3, 2.4]} castShadow />
		</T.Group>
		<B p={[3.2, 0, 1.2]} s={[0.4, 1.3, 0.4]} m={M.machineDark} />
		<Andon p={[-2.9, 0, -1.2]} state={st('m-bav')} {M} />
	</T.Group>
	<!-- frame assembly jig -->
	<T.Group position={[-1.5, 0, -1.2]}>
		<B p={[0, 0, 0]} s={[5.2, 0.8, 2.6]} m={M.steelDark} />
		{#each [-2.3, 2.3] as x (x)}
			{#each [-1.1, 1.1] as zz (zz)}<B p={[x, 0.8, zz]} s={[0.12, 1.9, 0.12]} m={M.alu} />{/each}
		{/each}
		{#each [-1.1, 1.1] as zz (zz)}<B p={[0, 2.66, zz]} s={[4.72, 0.12, 0.12]} m={M.alu} />{/each}
		{#each [-2.3, 2.3] as x (x)}<B p={[x, 2.66, 0]} s={[0.12, 0.12, 2.32]} m={M.alu} />{/each}
		<Andon p={[2.9, 0, -1.4]} state={st('m-frame')} {M} />
	</T.Group>
	<!-- welding booth -->
	<T.Group position={[6, 0, -1.4]}>
		<B p={[0, 0, -1.6]} s={[3.4, 2.1, 0.05]} m={M.curtain} cast={false} />
		<B p={[-1.7, 0, 0]} s={[0.05, 2.1, 3.2]} m={M.curtain} cast={false} />
		<B p={[1.7, 0, 0]} s={[0.05, 2.1, 3.2]} m={M.curtain} cast={false} />
		<B p={[0, 0, 0]} s={[1.8, 0.85, 1]} m={M.steelDark} />
	</T.Group>
	<!-- JM Aerofoil axial fans awaiting test -->
	{#each [10.5, 13.5, 16.5] as x, i (x)}
		<T.Group position={[x, 1.25, 1.8]}>
			<B p={[0, -1.25, 0]} s={[1.6, 0.25, 1.9]} m={M.skid} />
			<T.Mesh geometry={GEO.tube} material={M.machineGrey} rotation.x={Math.PI / 2} scale={[2, 1.4, 2]} castShadow />
			<T.Mesh geometry={GEO.ring} material={M.steelDark} scale={[2.05, 2.05, 2.05]} />
			<C p={[0, 0, 0]} r={0.28} h={0.8} axis="z" m={M.machineDark} />
			{#each blades as a (a)}
				<T.Mesh geometry={GEO.box} material={M.alu} position={[Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0]} rotation={[0.5, 0, a]} scale={[0.6, 0.18, 0.03]} />
			{/each}
		</T.Group>
		{#if i < 2}<T.Mesh geometry={GEO.tube} material={M.alu} position={[x + 1.5, 0.9, -3.8]} rotation.x={Math.PI / 2} scale={[1.8, 0.9, 1.8]} castShadow />{/if}
	{/each}
	<Worker x={-12} z={1.5} {M} phase={0} />
	<Worker x={-1.5} z={1} {M} phase={2} />
	<Worker x={6} z={0.4} {M} phase={5} />
{:else if z.id === 'coil'}
	<!-- AHRI-certified coil cell: glass partitions with the teal canopy -->
	{@render glassWalls(w - 0.4, d - 0.4, 3.1)}
	<B p={[0, 3.1, -d / 2 + 0.6]} s={[w - 0.2, 0.55, 1.3]} m={M.teal} />
	<T.Mesh geometry={GEO.plane} material={AHRI} position={[0, 3.38, -d / 2 + 1.27]} scale={[7, 0.5, 1]} />
	<!-- decoiler with blue foil rolls -->
	<T.Group position={[-7.4, 0, -3.3]}>
		<B p={[0, 0, 0]} s={[1.6, 0.9, 1.6]} m={M.machineGrey} />
		{#each [-0.4, 0.4] as zz (zz)}<C p={[0, 1.3, zz]} r={0.55} h={0.5} axis="x" rot={on('m-decoil') ? t * 2 : 0} m={M.bin} />{/each}
		<Andon p={[-0.9, 0, -0.9]} state={st('m-decoil')} {M} h={2} />
	</T.Group>
	<!-- high-speed fin press -->
	<T.Group position={[-4.4, 0, -3.3]}>
		{#each [-0.9, 0.9] as x (x)}<B p={[x, 0, 0]} s={[0.4, 3.2, 1.8]} m={M.machineGrey} />{/each}
		<B p={[0, 2.6, 0]} s={[2.2, 0.6, 1.9]} m={M.machineGrey} />
		<B p={[0, 1.4 + (on('m-finpress') ? Math.abs(Math.sin(t * 9)) * 0.2 : 0), 0]} s={[1.4, 0.5, 1.4]} m={M.steelDark} />
		<B p={[0, 0, 0]} s={[1.4, 0.95, 1.6]} m={M.machineDark} />
		<Andon p={[1.4, 0, -0.9]} state={st('m-finpress')} {M} />
	</T.Group>
	<B p={[-1.5, 0, -3.3]} s={[3, 0.85, 0.9]} m={M.steel} />
	<B p={[-1.5, 0.85, -3.3]} s={[2.4, 0.35, 0.7]} m={M.fins} />
	<!-- tube straightener / cutter with copper tubes -->
	<B p={[-4.6, 0, 0.6]} s={[7, 0.8, 0.8]} m={M.machineGrey} />
	{#each [-0.2, 0, 0.2] as zz (zz)}<C p={[-4.6, 0.86, 0.6 + zz]} r={0.03} h={6.6} axis="x" m={M.copper} cast={false} />{/each}
	<!-- P-M/19 hairpin U-bender -->
	<T.Group position={[2.6, 0, 0.6]}>
		<B p={[0, 0, 0]} s={[5.2, 1, 1.3]} m={M.machineGrey} />
		<B p={[2.2, 1, 0]} s={[0.9, 0.7, 1.1]} m={M.machineDark} />
		{#each [-0.3, -0.1, 0.1, 0.3] as zz (zz)}<C p={[-0.4, 1.08, zz]} r={0.03} h={4} axis="x" m={M.copper} cast={false} />{/each}
		<B p={[-3.2, 0, 0]} s={[1, 0.7, 1]} m={M.bin} />
		<Andon p={[2.4, 0, -0.8]} state={st('m-hairpin')} {M} />
		{#if st('m-hairpin') === 'down'}
			<T.PointLight position={[2.4, 3.6, -0.8]} intensity={18} distance={7} color="#ff4b5f" />
		{/if}
	</T.Group>
	<!-- brazing & expansion -->
	<T.Group position={[2.6, 0, -3.6]}>
		<B p={[0, 0, 0]} s={[3.4, 0.85, 1.4]} m={M.steelDark} />
		<B p={[-0.6, 0.85, 0]} s={[1.6, 1.1, 0.35]} m={M.fins} />
		<B p={[-0.6, 0.85, 0.2]} s={[1.65, 1.1, 0.05]} m={M.copper} cast={false} />
		<C p={[1.1, 1.3, 0.3]} r={0.12} h={0.9} m={M.cylinderGas} />
		<Andon p={[1.9, 0, -0.6]} state={st('m-braze')} {M} />
	</T.Group>
	<!-- water-immersion leak-test tank with overhead chain hoist -->
	<T.Group position={[6.9, 0, 2.9]}>
		<B p={[0, 0, 0]} s={[4.4, 1.15, 2.4]} m={M.steelLight} />
		<B p={[0, 0.25, 0]} s={[4.1, 0.85, 2.1]} m={M.water} cast={false} />
		{#each [-2.4, 2.4] as x (x)}<B p={[x, 0, -1.5]} s={[0.2, 4.6, 0.2]} m={M.steel} />{/each}
		<B p={[0, 4.6, -1.5]} s={[5, 0.3, 0.3]} m={M.steelDark} />
		{@const cy = on('m-tank') ? 0.5 + ((Math.sin(t * 0.45) + 1) / 2) * 2.4 : 2.9}
		<B p={[0, 4.15, -1.5]} s={[0.5, 0.45, 0.4]} m={M.crane} />
		<B p={[0, cy + 1.3, -1.5]} s={[0.04, 4.15 - cy - 1.3, 0.04]} m={M.steelDark} />
		<B p={[0, cy + 1.15, -0.1]} s={[2.6, 0.06, 0.06]} m={M.steelDark} />
		<B p={[0, cy, -0.1]} s={[2.4, 1.1, 0.45]} m={M.fins} />
		<B p={[1.24, cy, -0.1]} s={[0.12, 1.1, 0.5]} m={M.copper} />
		<B p={[-2.6, 0, 1]} s={[0.5, 1.6, 0.25]} m={M.machineGrey} />
		<C p={[-2.6, 1.3, 1.15]} r={0.15} h={0.05} axis="z" m={M.paint} cast={false} />
		{#each [-3.2, -3.6] as x (x)}<C p={[x, 0.75, 0.2]} r={0.15} h={1.5} m={M.cylinderGas2} />{/each}
		<Andon p={[2.5, 0, 1.1]} state={st('m-tank')} {M} h={2} />
	</T.Group>
	<!-- finished coils -->
	{#each [0, 1, 2] as i (i)}<B p={[7.2 + i * 0.6, 0, -3.9]} s={[0.35, 1.5, 1.6]} m={M.fins} />{/each}
	<Worker x={-4.4} z={-1.6} {M} phase={0} />
	<Worker x={2.4} z={2} {M} phase={3} />
	<Worker x={4.2} z={2.2} {M} phase={6} />
{:else if z.id === 'fantest'}
	<!-- outdoor AMCA 210 ducted rig -->
	<B p={[0, -0.02, 0]} s={[w, 0.12, d]} m={M.concrete} cast={false} recv />
	<B p={[0, 0.1, -3.8]} s={[3, 3, 3]} m={M.steelLight} />
	<C p={[0, 1.6, 0.6]} r={0.85} h={5.8} axis="z" seg="cyl" m={M.steel} />
	<T.Group position={[0, 1.6, 4.2]}>
		<T.Mesh geometry={GEO.tube} material={M.machineGrey} rotation.x={Math.PI / 2} scale={[2.1, 1.3, 2.1]} castShadow />
		<T.Group rotation.z={on('m-fanrig') ? -t * 12 : 0}>
			<C p={[0, 0, 0]} r={0.3} h={0.6} axis="z" m={M.machineDark} />
			{#each blades as a (a)}
				<T.Mesh geometry={GEO.box} material={M.alu} position={[Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0]} rotation={[0.55, 0, a]} scale={[0.65, 0.2, 0.03]} />
			{/each}
		</T.Group>
		{#if on('m-fanrig')}
			{#each particles as i (i)}
				{@const k = (t * 1.6 + i / 8) % 1}
				<T.Mesh geometry={GEO.sphere} material={M.skylight} position={[Math.cos(i * 2.4) * 0.6, Math.sin(i * 2.4) * 0.6, 0.7 + k * 3.2]} scale={0.12 * (1 - k * 0.6)} />
			{/each}
		{/if}
	</T.Group>
	<B p={[0, 0.1, 4.2]} s={[1.4, 0.4, 0.9]} m={M.skid} />
	<B p={[2.3, 0.1, -4.6]} s={[1.6, 2.4, 2]} m={M.concrete} />
	<B p={[1.48, 1.2, -4.6]} s={[0.04, 0.8, 1.1]} m={M.glass} cast={false} />
	<Andon p={[-2.4, 0.1, -5]} state={st('m-fanrig')} {M} />
	<Worker x={1.8} z={-2.4} {M} phase={1} />
{:else if z.id === 'dock'}
	<T.Group position={[0, 0, 0.6]} rotation.y={-Math.PI / 2}><Vehicle kind="truck" {M} /></T.Group>
	<T.Group position={[-6, 0, -1.6]} rotation.y={Math.PI}><Vehicle kind="forklift" {M} load /></T.Group>
	<Worker x={-3} z={-2.6} {M} phase={2} />
	<Worker x={3.4} z={-3.2} {M} phase={5} />
{:else if z.id === 'rmstore'}
	{#each [-6, -2, 2, 6] as x, i (x)}
		<T.Group position={[x, 0, -1]} rotation.y={Math.PI / 2}>{@render rack(18, 2.3, 2, 0, i * 2)}</T.Group>
	{/each}
	<Worker x={0} z={6} {M} phase={1} />
{:else if z.id === 'upper'}
	{#each [-5, 5] as zc (zc)}
		<T.Group position={[-1.5, 0, zc]}>
			{@render glassWalls(12, 7.5, 3)}
			{#each [-3.5, 0, 3.5] as x (x)}
				<B p={[x, 0, -1]} s={[2.4, 0.75, 1.1]} m={M.wood} />
				<B p={[x, 0.75, -1.3]} s={[0.9, 0.55, 0.05]} m={M.screen} />
			{/each}
		</T.Group>
	{/each}
	<Worker x={-1.5} z={-4} {M} phase={2} />
	<Worker x={2} z={6} {M} phase={4} />
{/if}
