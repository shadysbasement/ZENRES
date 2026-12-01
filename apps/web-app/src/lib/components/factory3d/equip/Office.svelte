<script lang="ts">
	import { InstancedMesh, Instance } from '@threlte/extras';
	import Box from '../Box.svelte';
	import { GEO, type Mats } from '../kit';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M, floors = 3, canteen = false }: { zone: Zone; M: Mats; floors?: number; canteen?: boolean } = $props();
	const [w, h, d] = $derived(zone.size);
	const fh = $derived(h / floors);
	// desks on the upper floors, showroom stands on the ground floor
	const desks = $derived(
		canteen
			? Array.from({ length: 12 }, (_, i) => [-w / 2 + 2.2 + (i % 4) * ((w - 4.4) / 3), 0.4, -d / 2 + 2.5 + Math.floor(i / 4) * 3] as [number, number, number])
			: Array.from({ length: floors - 1 }, (_, f) =>
					Array.from({ length: 10 }, (_, i) => [-w / 2 + 2.5 + (i % 5) * ((w - 5) / 4), (f + 1) * fh + 0.4, -d / 2 + 3 + Math.floor(i / 5) * (d - 6)] as [number, number, number])
				).flat()
	);
	const stands = $derived(canteen ? [] : Array.from({ length: 5 }, (_, i) => -w / 2 + 3 + i * ((w - 6) / 4)));
</script>

<InstancedMesh geometry={GEO.box} material={M.wall} limit={40} range={desks.length} castShadow>
	{#each desks as p, i (i)}
		<Instance position={p} scale={canteen ? [2.4, 0.8, 1] : [1.8, 0.8, 0.9]} />
	{/each}
</InstancedMesh>
{#each stands as x (x)}
	<Box p={[x, 0.3, 0]} s={[0.9, 0.5, 0.9]} m={M.body} />
	<Box p={[x, 0.8, 0]} s={[0.14, 2.2, 0.6]} m={M.alu} />
{/each}
{#if !canteen}
	<!-- entrance canopy + rooftop units -->
	<Box p={[w / 4, fh - 0.4, d / 2 + 1.6]} s={[8, 0.25, 3.2]} m={M.wall} />
	{#each [-6, 0, 6] as x (x)}
		<Box p={[x, h + 0.3, -2]} s={[2.4, 1.1, 1.8]} m={M.steel} />
	{/each}
{:else}
	<!-- shaded seating outside -->
	<Box p={[0, 2.8, d / 2 + 2.2]} s={[w - 2, 0.15, 4]} m={M.wall} />
	{#each [-w / 2 + 1.5, w / 2 - 1.5] as x (x)}
		<Box p={[x, 0, d / 2 + 3.8]} s={[0.2, 2.8, 0.2]} m={M.darkSteel} />
	{/each}
{/if}
