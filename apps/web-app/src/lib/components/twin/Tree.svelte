<script lang="ts">
	import { T } from '@threlte/core';
	import { GEO, type Mats } from './kit.svelte';
	let { x, z, s = 1, palm = false, M }: { x: number; z: number; s?: number; palm?: boolean; M: Mats } = $props();
	const fronds = Array.from({ length: 7 }, (_, i) => (i / 7) * Math.PI * 2);
</script>

<T.Group position={[x, 0, z]} scale={s}>
	{#if palm}
		<T.Mesh geometry={GEO.cyl12} material={M.trunk} position.y={3} scale={[0.32, 6, 0.32]} castShadow />
		{#each fronds as a (a)}
			<T.Mesh geometry={GEO.box} material={M.palm} position={[Math.cos(a) * 1.2, 5.9, Math.sin(a) * 1.2]} rotation={[0, -a, -0.45]} scale={[2.6, 0.08, 0.7]} castShadow />
		{/each}
	{:else}
		<T.Mesh geometry={GEO.cyl12} material={M.trunk} position.y={1.1} scale={[0.3, 2.2, 0.3]} castShadow />
		<T.Mesh geometry={GEO.sphere} material={M.leaf} position.y={3.2} scale={[3.2, 2.8, 3.2]} castShadow />
		<T.Mesh geometry={GEO.sphere} material={M.leaf} position={[0.6, 4.2, 0.3]} scale={[2, 1.8, 2]} castShadow />
	{/if}
</T.Group>
