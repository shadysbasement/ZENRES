<script lang="ts">
	import { T } from '@threlte/core';
	import Box from './Box.svelte';
	import type { Mats } from './kit';

	/** Counter-balance forklift pointing +z, optionally carrying a load on the forks. */
	interface Props {
		M: Mats;
		carry?: 'billets' | 'crate' | 'bundle' | null;
		lift?: number;
	}
	let { M, carry = null, lift = 0.25 }: Props = $props();
</script>

<T.Group>
	<Box p={[0, 0.25, -0.2]} s={[1.2, 0.9, 2.0]} m={M.cab} />
	<Box p={[0, 1.15, -0.4]} s={[1.1, 0.08, 1.2]} m={M.darkSteel} />
	{#each [-0.5, 0.5] as x (x)}<Box p={[x, 0.25, -0.95]} s={[0.08, 1.0, 0.08]} m={M.darkSteel} /><Box p={[x, 0.25, 0.15]} s={[0.08, 1.0, 0.08]} m={M.darkSteel} />{/each}
	<Box p={[0, 0.1, 1.0]} s={[1.0, 2.4, 0.12]} m={M.steel} />
	<T.Group position={[0, lift, 1.6]}>
		<Box p={[-0.35, 0, 0]} s={[0.12, 0.06, 1.2]} m={M.darkSteel} />
		<Box p={[0.35, 0, 0]} s={[0.12, 0.06, 1.2]} m={M.darkSteel} />
		{#if carry === 'billets'}
			<Box p={[0, 0.06, 0]} s={[1.1, 0.5, 1.1]} m={M.alu} />
		{:else if carry === 'crate'}
			<Box p={[0, 0.06, 0]} s={[1.2, 0.9, 1.4]} m={M.timber} />
		{:else if carry === 'bundle'}
			<Box p={[0, 0.06, 0]} s={[1.0, 0.45, 1.4]} m={M.film} />
		{/if}
	</T.Group>
</T.Group>
