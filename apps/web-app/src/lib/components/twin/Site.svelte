<script lang="ts">
	import { T } from '@threlte/core';
	import B from './B.svelte';
	import C from './C.svelte';
	import Tree from './Tree.svelte';
	import Vehicle from './Vehicle.svelte';
	import type { Mats } from './kit.svelte';
	import { PLOT } from '$lib/demo/plant';

	let { M }: { M: Mats } = $props();
	const [X0, Z0, X1, Z1] = PLOT;
	const WALL_H = 2.2;
	const WT = 0.3;

	// Perimeter wall segments with openings for the main gate (west), 3.5 m top gate and 2.5 m bottom gate.
	const walls: { p: [number, number, number]; s: [number, number, number] }[] = [
		{ p: [X0, 0, (Z0 + -34.5) / 2], s: [WT, WALL_H, -34.5 - Z0] },
		{ p: [X0, 0, (-27.5 + Z1) / 2], s: [WT, WALL_H, Z1 + 27.5] },
		{ p: [(X0 + 62.25) / 2, 0, Z0], s: [62.25 - X0, WALL_H, WT] },
		{ p: [(65.75 + X1) / 2, 0, Z0], s: [X1 - 65.75, WALL_H, WT] },
		{ p: [X1, 0, 0], s: [WT, WALL_H, Z1 - Z0] },
		{ p: [(X0 + 64.75) / 2, 0, Z1], s: [64.75 - X0, WALL_H, WT] },
		{ p: [(67.25 + X1) / 2, 0, Z1], s: [X1 - 67.25, WALL_H, WT] }
	];

	const roundTrees: [number, number, number][] = [
		[-44, -33.4, 1], [-36, -33.6, 0.9], [-28, -33.4, 1.1], [-20, -33.6, 0.95], [-12, -33.4, 1], [-4, -33.6, 0.9], [4, -33.4, 1.05], [12, -33.6, 0.9], [20, -33.4, 1], [28, -33.6, 1],
		[-66, 4, 1.1], [-61, 9, 0.9], [-66, 15, 1], [-61, 21, 1.15], [-66, 25.5, 0.9], [-64, 31, 1], [-60, 33.5, 0.85], [-50, 33.4, 1], [-44, 33.6, 0.9],
		[-80, -48, 1.2], [-80, -12, 1.1], [-80, 20, 1.2], [-80, 52, 1.1], [-40, 52, 1.2], [10, 52, 1.1], [60, 52, 1.2], [92, 40, 1.2], [92, 0, 1.1], [92, -40, 1.2]
	];
	const palms: [number, number][] = [[-58.6, -20], [-58.6, -12], [-58.6, -4], [-58.6, 10], [-58.6, 22], [-68.5, -20.5]];
	const bays = [-17.5, -12.5, -7.5];
</script>

<!-- ground & surroundings -->
<B p={[0, -0.12, 0]} s={[520, 0.1, 380]} m={M.earth} cast={false} recv />
<B p={[-78, -0.06, 0]} s={[12, 0.08, 380]} m={M.road} cast={false} recv />
<B p={[60, -0.06, 41.5]} s={[300, 0.08, 10]} m={M.road} cast={false} recv />
{#each Array.from({ length: 30 }, (_, i) => i) as i (i)}
	<B p={[-78, -0.015, -180 + i * 12.5]} s={[0.22, 0.02, 5]} m={M.roadLine} cast={false} />
	<B p={[-80 + i * 10, -0.015, 41.5]} s={[4.5, 0.02, 0.22]} m={M.roadLine} cast={false} />
{/each}
<B p={[-71.5, -0.03, 0]} s={[3, 0.1, 380]} m={M.pave} cast={false} recv />
<B p={[-78, -0.015, -31]} s={[12, 0.03, 7]} m={M.drive} cast={false} recv />

<!-- plot base (concrete driveway), entry yard brick paving, lawns -->
<B p={[(X0 + X1) / 2, -0.04, 0]} s={[X1 - X0, 0.06, Z1 - Z0]} m={M.drive} cast={false} recv />
<B p={[-63.5, 0, 0]} s={[13, 0.04, Z1 - Z0 - 0.4]} m={M.brick} cast={false} recv />
<B p={[-63.5, 0.02, 14]} s={[11, 0.08, 26]} m={M.grass} cast={false} recv />
<B p={[-17, 0.02, -34]} s={[50, 0.08, 2.2]} m={M.grass} cast={false} recv />
<B p={[-49.5, 0.02, 30.5]} s={[15, 0.08, 9]} m={M.grass} cast={false} recv />
{#each [-67, -60] as x (x)}<B p={[x, 0.02, 14]} s={[0.5, 0.7, 24]} m={M.hedge} />{/each}

<!-- lane markings on the perimeter driveway -->
{#each Array.from({ length: 22 }, (_, i) => i) as i (i)}
	<B p={[-52 + i * 5.6, 0.01, -27.2]} s={[2.4, 0.03, 0.16]} m={M.roadLine} cast={false} />
	<B p={[-30 + i * 4.4, 0.01, 31.8]} s={[2, 0.03, 0.16]} m={M.roadLine} cast={false} />
{/each}
{#each Array.from({ length: 12 }, (_, i) => i) as i (i)}
	<B p={[67.8, 0.01, -26 + i * 5]} s={[0.16, 0.03, 2.2]} m={M.roadLine} cast={false} />
{/each}

<!-- perimeter wall with coping -->
{#each walls as w, i (i)}
	<B p={w.p} s={w.s} m={M.wall} />
	<B p={[w.p[0], WALL_H, w.p[2]]} s={[w.s[0] + 0.12, 0.12, w.s[2] + 0.12]} m={M.wallCap} />
{/each}

<!-- main gate: pillars, sliding gate leaf, boom barrier -->
{#each [-34.5, -27.5] as z (z)}<B p={[X0, 0, z]} s={[0.9, 3, 0.9]} m={M.wallCap} />{/each}
<B p={[X0 - 0.3, 0, -36.8]} s={[0.12, 1.9, 4.2]} m={M.gateRed} />
<B p={[-68.2, 0, -26.2]} s={[0.35, 1.1, 0.35]} m={M.machineGrey} />
<B p={[-68.2, 0.95, -29.6]} s={[0.12, 0.12, 6.6]} m={M.gateRed} />
<!-- security cabin -->
<B p={[-66.2, 0, -25]} s={[3.4, 2.8, 2.6]} m={M.concrete} />
<B p={[-66.2, 2.8, -25]} s={[4, 0.25, 3.2]} m={M.steelDark} />
<B p={[-67.95, 1, -25]} s={[0.06, 1.1, 1.8]} m={M.glass} />
<!-- wayfinding directory (blue) -->
<B p={[-62, 0, -29]} s={[0.15, 2.4, 1.6]} m={M.equipmentBlue} />
<!-- top & bottom driveway gates -->
<B p={[64, 0, Z0 - 0.15]} s={[3.5, 1.9, 0.08]} m={M.steelLight} />
<B p={[66, 0, Z1 + 0.15]} s={[2.5, 1.9, 0.08]} m={M.steelLight} />

<!-- three angled covered car bays -->
<T.Group position={[-63.5, 0, -12.5]}>
	{#each [-8.4, 8.4] as z (z)}
		{#each [-4.6, 4.6] as x (x)}<B p={[x, 0, z]} s={[0.25, 2.7, 0.25]} m={M.steel} />{/each}
	{/each}
	<B p={[0, 2.7, 0]} s={[10, 0.14, 17.5]} m={M.steelLight} />
	{#each bays as z, i (z)}
		<B p={[0, 0.03, z + 12.5]} s={[7.4, 0.02, 0.12]} r={[0, Math.PI / 5, 0]} m={M.roadLine} cast={false} />
		<T.Group position={[0.4, 0, z + 12.5 + 2.4]} rotation.y={Math.PI / 5 + Math.PI / 2}>
			<Vehicle kind="car" {M} tint={i} />
		</T.Group>
	{/each}
</T.Group>

<!-- utility yard (illustrative placement): HT transformer, DG set, compressor house -->
<T.Group position={[48, 0, -32.5]}>
	<B p={[-11, 0, 0]} s={[3, 2.5, 2.2]} m={M.transformer} />
	{#each [-1, 1] as k (k)}<B p={[-11 + k * 1.75, 0.3, 0]} s={[0.5, 1.8, 2]} m={M.steel} />{/each}
	<C p={[-11, 3.1, 0]} r={0.18} h={1.2} m={M.machineGrey} />
	<B p={[-3, 0, 0]} s={[6.5, 2.4, 2.3]} m={M.dg} />
	<C p={[-0.6, 3.6, 0.5]} r={0.18} h={2.6} m={M.steelDark} />
	<B p={[7, 0, 0]} s={[7, 3.4, 3.4]} m={M.concrete} />
	<B p={[7, 3.4, 0]} s={[7.4, 0.2, 3.8]} m={M.steelDark} />
	<B p={[3.5, 0.6, 1.72]} s={[0.05, 1.2, 2]} m={M.steelLight} />
	{#each [-14, 13] as x (x)}<B p={[x, 0, 0]} s={[0.08, 2, 3.9]} m={M.steelLight} />{/each}
</T.Group>

<!-- trees -->
{#each roundTrees as [x, z, s], i (i)}<Tree {x} {z} {s} {M} />{/each}
{#each palms as [x, z], i (i)}<Tree {x} {z} s={1} palm {M} />{/each}

<!-- driveway light poles -->
{#each [-40, -12, 16, 44] as x (x)}
	<C p={[x, 3.5, -30.8]} r={0.09} h={7} m={M.steelDark} />
	<B p={[x, 6.9, -30.3]} s={[0.4, 0.15, 1.2]} m={M.lamp} centre />
{/each}
{#each [70.6] as x (x)}
	{#each [-14, 6, 26] as z (z)}
		<C p={[x, 3.5, z]} r={0.09} h={7} m={M.steelDark} />
		<B p={[x - 0.5, 6.9, z]} s={[1.2, 0.15, 0.4]} m={M.lamp} centre />
	{/each}
{/each}

<!-- dispatch yard staging: crated AHU sections -->
{#each [0, 1, 2, 3] as i (i)}
	<B p={[29 + i * 3.4, 0, 27.6]} s={[2.8, 2.2, 2]} m={M.wood} />
	<B p={[29 + i * 3.4, 2.2, 27.6]} s={[2.9, 0.08, 2.1]} m={M.carton} />
{/each}
