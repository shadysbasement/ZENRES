<script lang="ts">
	import Box from '../Box.svelte';
	import Cyl from '../Cyl.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import { along } from '../site';
	import { GEO } from '../kit';
	import { T } from '@threlte/core';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const s = (c: string) => stateOf(zone, c);
	// overhead conveyor loop (rectangle) at 4.8 m
	const X = 10.5;
	const Z = 6.5;
	const LOOP: [number, number][] = [
		[-X, -Z],
		[X, -Z],
		[X, Z],
		[-X, Z]
	];
	const PER = 2 * (2 * X + 2 * Z);
	const N = 22;
	const moving = $derived(s('PC-CV') === 'run');
	const hangers = $derived(
		Array.from({ length: N }, (_, i) => {
			const a = along(LOOP, (i / N) * PER + (moving ? clock.t * 1.6 : 0));
			// colour changes once a hanger leaves the booths on the east side
			const coated = a.x > X - 0.5 ? a.z > -1.5 : a.z > Z - 0.5 || (a.x < -X + 0.5 && a.z > -Z + 0.5);
			return { ...a, coated };
		})
	);
</script>

<!-- conveyor rail -->
<Box p={[0, 4.8, -Z]} s={[2 * X, 0.18, 0.18]} m={M.darkSteel} cast={false} />
<Box p={[0, 4.8, Z]} s={[2 * X, 0.18, 0.18]} m={M.darkSteel} cast={false} />
<Box p={[-X, 4.8, 0]} s={[0.18, 0.18, 2 * Z]} m={M.darkSteel} cast={false} />
<Box p={[X, 4.8, 0]} s={[0.18, 0.18, 2 * Z]} m={M.darkSteel} cast={false} />
{#each hangers as hg, i (i)}
	<T.Mesh geometry={GEO.box} material={M.darkSteel} position={[hg.x, 4.3, hg.z]} scale={[0.04, 1, 0.04]} />
	<T.Mesh geometry={GEO.box} material={hg.coated ? M.powder : M.alu} position={[hg.x, 2.4, hg.z]} rotation.y={hg.yaw} scale={[0.12, 2.6, 0.9]} castShadow />
{/each}
<!-- pretreatment tunnel + dry-off oven on the north run -->
<Box p={[-3.5, 0.6, -Z]} s={[12, 3.2, 2.6]} m={M.body2} />
<Box p={[-3.5, 3.8, -Z]} s={[12, 0.15, 2.6]} m={M.steel} cast={false} />
<Beacon p={[-3.5, 3.9, -Z - 1.6]} state={s('PC-PT')} {M} />
<Box p={[5.5, 0.6, -Z]} s={[4, 3.4, 2.8]} m={M.insul} />
<!-- two booths on the east run -->
{#each [['PC-B1', -2.4], ['PC-B2', 2.4]] as [code, z] (code)}
	<Box p={[X, 0.2, z as number]} s={[3.2, 3.6, 3.2]} m={M.glass} cast={false} />
	<Box p={[X + 2.1, 0, z as number]} s={[1, 3.4, 2.6]} m={M.body} />
	<Beacon p={[X + 2.1, 3.4, z as number]} state={s(code as string)} {M} />
{/each}
<!-- powder recovery cyclone -->
<Cyl p={[X + 3.6, 1.6, -5]} d={1.6} h={3.2} m={M.steel} />
<T.Mesh geometry={GEO.cone} material={M.steel} position={[X + 3.6, 1.1, -5]} rotation.x={Math.PI} scale={[1.6, 1, 1.6]} />
<!-- cure oven on the south run -->
<Box p={[0, 0.4, Z]} s={[15, 3.8, 3]} m={M.insul} />
<Box p={[0, 4.2, Z]} s={[14, 0.12, 0.6]} m={s('PC-OV') === 'run' ? M.hotDim : M.body2} cast={false} />
<Beacon p={[-6, 4.2, Z + 1.8]} state={s('PC-OV')} {M} />
<Beacon p={[-X, 4.9, -Z]} state={s('PC-CV')} {M} mast={0.6} />
