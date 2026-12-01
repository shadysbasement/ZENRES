<script lang="ts">
	import { T } from '@threlte/core';
	import Box from '../Box.svelte';
	import Beacon from '../Beacon.svelte';
	import Truck from '../Truck.svelte';
	import Forklift from '../Forklift.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const [w, h, d] = $derived(zone.size);
	const s = (c: string) => stateOf(zone, c);
	const BAYS = [
		{ code: 'DK-1', x: -11 },
		{ code: 'DK-2', x: 0 },
		{ code: 'DK-3', x: 11 }
	];
	// forklift shuttles crates from the dock plate into container ZV-001
	const k = $derived((clock.t * 0.5) % 2);
	const fz = $derived(-d / 2 + 0.5 + (k < 1 ? k : 2 - k) * 4.5);
</script>

<!-- dock canopy on columns -->
<Box p={[0, h, -d / 2 + 2.5]} s={[w, 0.3, 5]} m={M.wall} />
{#each [-w / 2 + 0.4, -5.5, 5.5, w / 2 - 0.4] as x (x)}
	<Box p={[x, 0, -d / 2 + 4.6]} s={[0.35, h, 0.35]} m={M.darkSteel} />
{/each}
<!-- raised dock plate along the building line -->
<Box p={[0, 0, -d / 2 + 1]} s={[w, 1.2, 2]} m={M.slab} recv />
{#each BAYS as b (b.code)}
	{@const st = s(b.code)}
	<Box p={[b.x, 1.2, -d / 2 + 2.1]} s={[2.6, 0.1, 0.4]} m={M.steel} cast={false} />
	{#if st === 'run'}
		<T.Group position={[b.x, 0, -d / 2 + 9.2]}>
			<Truck {M} load="container" />
		</T.Group>
		<T.Group position={[b.x, 1.2, fz]}>
			<Forklift {M} carry={k < 1 ? 'crate' : null} />
		</T.Group>
	{/if}
	<Beacon p={[b.x + 1.9, 1.2, -d / 2 + 0.6]} state={st} {M} />
{/each}
