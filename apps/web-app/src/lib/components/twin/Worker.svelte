<script lang="ts">
	import { T } from '@threlte/core';
	import { GEO, clock, type Mats } from './kit.svelte';
	/** A crew member in Fläkt-blue coveralls and a white hard hat. */
	let { x, z, M, phase = 0, rot = 0 }: { x: number; z: number; M: Mats; phase?: number; rot?: number } = $props();
	const bob = $derived(Math.sin(clock.t * 1.6 + phase) * 0.03);
	const turn = $derived(rot + Math.sin(clock.t * 0.4 + phase) * 0.6);
</script>

<T.Group position={[x, bob, z]} rotation.y={turn}>
	<T.Mesh geometry={GEO.cyl12} material={M.worker} position.y={0.45} scale={[0.34, 0.9, 0.26]} castShadow />
	<T.Mesh geometry={GEO.cyl12} material={M.worker} position.y={1.18} scale={[0.46, 0.62, 0.3]} castShadow />
	<T.Mesh geometry={GEO.sphere} material={M.skin} position.y={1.64} scale={0.26} />
	<T.Mesh geometry={GEO.sphere} material={M.workerHat} position.y={1.73} scale={[0.32, 0.18, 0.32]} />
</T.Group>
