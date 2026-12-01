<script lang="ts">
	import { T } from '@threlte/core';
	import { InstancedMesh, Instance } from '@threlte/extras';
	import Box from '../Box.svelte';
	import Beacon from '../Beacon.svelte';
	import Forklift from '../Forklift.svelte';
	import { GEO, stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M, stock = [] }: { zone: Zone; M: Mats; stock?: { pct: number; low: boolean }[] } = $props();
	const [w, h, d] = $derived(zone.size);
	const s = (c: string) => stateOf(zone, c);
	// four cantilever rack rows along x; fill level follows the inventory store
	const rows = [-6.5, -2, 2.5, 7];
	const fill = (i: number) => stock[i]?.pct ?? 0.6;
	const bundles = $derived(
		rows.flatMap((z, r) =>
			Array.from({ length: 4 }, (_, lvl) => lvl).flatMap((lvl) =>
				lvl / 4 < fill(r) ? [{ x: 0, y: 0.7 + lvl * 1.9, z, low: stock[r]?.low ?? false }] : []
			)
		)
	);
	const fl = $derived(Math.sin(clock.t * 0.4) * (w / 2 - 3));
	// rooftop solar: rows of tilted modules over the translucent roof
	const panels = $derived(Array.from({ length: 6 }, (_, i) => -d / 2 + 2 + i * ((d - 4) / 5)));
</script>

{#each rows as z (z)}
	{#each [-6, -2, 2, 6] as x (x)}
		<Box p={[x, 0, z - 0.9]} s={[0.3, 7.6, 0.3]} m={M.darkSteel} />
	{/each}
	{#each [0.6, 2.5, 4.4, 6.3] as y (y)}
		<Box p={[0, y, z - 0.3]} s={[13, 0.08, 1.4]} m={M.darkSteel} cast={false} />
	{/each}
{/each}
<InstancedMesh geometry={GEO.box} material={M.film} limit={16} range={bundles.length} castShadow>
	{#each bundles as b, i (i)}
		<Instance position={[b.x, b.y, b.z - 0.3]} scale={[12, 0.9, 1.1]} color={b.low ? '#C3899D' : '#FFFFFF'} />
	{/each}
</InstancedMesh>
<T.Group position={[fl, 0.05, d / 2 - 1.8]} rotation.y={Math.PI / 2}>
	<Forklift {M} carry="bundle" />
</T.Group>
<Beacon p={[w / 2 - 1.2, 0, d / 2 - 1]} state={s('FL-02')} {M} />
<!-- solar array -->
{#each panels as z (z)}
	<Box p={[0, h + 1.2, z]} s={[w - 2, 0.08, 2.2]} r={[-0.26, 0, 0]} m={M.solar} centre cast={false} />
{/each}
<Beacon p={[-w / 2 + 1, h + 1.2, -d / 2 + 1]} state={s('PV-1')} {M} mast={0.6} />
