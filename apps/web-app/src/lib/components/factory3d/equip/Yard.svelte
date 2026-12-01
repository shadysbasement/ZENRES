<script lang="ts">
	import { T } from '@threlte/core';
	import { InstancedMesh, Instance } from '@threlte/extras';
	import Box from '../Box.svelte';
	import Beacon from '../Beacon.svelte';
	import Forklift from '../Forklift.svelte';
	import { GEO, stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const [w, , d] = $derived(zone.size);
	const s = (c: string) => stateOf(zone, c);
	// P1020 ingot bundles (≈1 t each) in a grid on the north half
	const ingots: [number, number, number][] = [];
	for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < (i + j) % 3 + 1; k++) ingots.push([-5 + i * 2.6, k * 0.62, -15 + j * 2.6]);
	const fz = $derived(Math.sin(clock.t * 0.35) * 8 + 2);
</script>

<!-- perimeter kerb -->
<Box p={[0, 0, -d / 2]} s={[w, 0.5, 0.25]} m={M.wall} />
<Box p={[-w / 2, 0, 0]} s={[0.25, 0.5, d]} m={M.wall} />
<InstancedMesh geometry={GEO.box} material={M.alu} limit={ingots.length} range={ingots.length} castShadow>
	{#each ingots as [x, y, z], i (i)}
		<Instance position={[x, y + 0.3, z]} scale={[2.1, 0.58, 2.1]} />
	{/each}
</InstancedMesh>
<!-- scrap bays (low stock highlighted) -->
{#each [4, 10] as z, i (z)}
	<Box p={[-4, 0, z]} s={[7, 1.6, 0.25]} m={M.body2} />
	<Box p={[-4, 0, z + 4.5]} s={[7, 1.6, 0.25]} m={M.body2} />
	<Box p={[-7.4, 0, z + 2.25]} s={[0.25, 1.6, 4.5]} m={M.body2} />
	<Box p={[-4, 0, z + 2.25]} s={[6, i === 0 ? 0.35 : 0.9, 3.8]} m={i === 0 ? M.rose : M.darkSteel} cast={false} />
{/each}
<!-- weigh scale -->
<Box p={[5.6, 0, 13]} s={[3.2, 0.2, 5]} m={M.steel} />
<Beacon p={[7.6, 0, 11]} state={s('WS-1')} {M} />
<T.Group position={[5, 0.05, fz]} rotation.y={Math.sin(clock.t * 0.35) > 0 ? 0 : Math.PI}>
	<Forklift {M} carry="billets" />
</T.Group>
<Beacon p={[-w / 2 + 1.2, 0, -d / 2 + 1.2]} state={s('FL-01')} {M} />
