<script lang="ts">
	import { T } from '@threlte/core';
	import Box from './Box.svelte';
	import Cyl from './Cyl.svelte';
	import type { Mats } from './kit';

	/** Tractor-trailer pointing +z (local). `load` picks a 40′ container or an ingot flatbed. */
	interface Props {
		M: Mats;
		load?: 'container' | 'ingots' | 'empty';
		tint?: 0 | 1;
	}
	let { M, load = 'container', tint = 0 }: Props = $props();
	const wheels: [number, number][] = [
		[-1.05, 5.6], [1.05, 5.6], [-1.05, 3.4], [1.05, 3.4],
		[-1.05, -4.4], [1.05, -4.4], [-1.05, -5.6], [1.05, -5.6]
	];
</script>

<T.Group>
	<!-- cab -->
	<Box p={[0, 1.0, 5.4]} s={[2.4, 2.4, 2.2]} m={M.cab} />
	<Box p={[0, 2.2, 6.2]} s={[2.3, 0.9, 0.6]} m={M.glass} cast={false} />
	<!-- chassis + trailer bed -->
	<Box p={[0, 0.8, 0]} s={[2.4, 0.3, 12.6]} m={M.darkSteel} />
	{#if load === 'container'}
		<Box p={[0, 1.1, -1.4]} s={[2.44, 2.6, 12.2]} m={tint ? M.container2 : M.container} />
	{:else if load === 'ingots'}
		{#each [-5, -2.4, 0.2, 2.8] as z (z)}
			<Box p={[0, 1.1, z - 1.2]} s={[2.1, 0.7, 2.1]} m={M.alu} />
		{/each}
	{/if}
	{#each wheels as [x, z], i (i)}
		<Cyl p={[x, 0.5, z]} d={1} h={0.4} m={M.tyre} axis="x" low cast={false} />
	{/each}
</T.Group>
