<script lang="ts">
	import { T } from '@threlte/core';
	import { GEO, type Mats } from './kit.svelte';

	/** Simple vehicles. Local frame: +x is forward. */
	let { kind, M, tint = 0, load = false }: { kind: 'car' | 'truck' | 'forklift'; M: Mats; tint?: number; load?: boolean } = $props();
	const carMat = $derived([M.car1, M.car2, M.car3][tint % 3]);
</script>

{#if kind === 'car'}
	<T.Mesh geometry={GEO.box} material={carMat} position.y={0.55} scale={[4.3, 0.7, 1.8]} castShadow />
	<T.Mesh geometry={GEO.box} material={carMat} position={[-0.3, 1.1, 0]} scale={[2.3, 0.55, 1.6]} castShadow />
	<T.Mesh geometry={GEO.box} material={M.glass} position={[-0.3, 1.1, 0]} scale={[2.35, 0.45, 1.62]} />
	{#each [[1.35, 0.85], [1.35, -0.85], [-1.35, 0.85], [-1.35, -0.85]] as [x, z] (x + ':' + z)}
		<T.Mesh geometry={GEO.cyl12} material={M.tyre} position={[x, 0.34, z]} rotation.x={Math.PI / 2} scale={[0.66, 0.24, 0.66]} />
	{/each}
{:else if kind === 'truck'}
	<T.Mesh geometry={GEO.box} material={M.truckCab} position={[4.4, 1.7, 0]} scale={[2.2, 2.4, 2.45]} castShadow />
	<T.Mesh geometry={GEO.box} material={M.glass} position={[5.52, 2.2, 0]} scale={[0.06, 0.9, 2.2]} />
	<T.Mesh geometry={GEO.box} material={M.skid} position={[-0.6, 0.85, 0]} scale={[9.6, 0.3, 2.3]} castShadow />
	<T.Mesh geometry={GEO.box} material={M.truckBox} position={[-1.1, 2.4, 0]} scale={[8.6, 2.8, 2.5]} castShadow />
	<T.Mesh geometry={GEO.box} material={M.equipmentBlue} position={[-1.1, 2.4, 0]} scale={[8.62, 0.4, 2.52]} />
	{#each [3.9, -3, -4.4] as x (x)}
		{#each [1.05, -1.05] as z (z)}
			<T.Mesh geometry={GEO.cyl12} material={M.tyre} position={[x, 0.5, z]} rotation.x={Math.PI / 2} scale={[1, 0.4, 1]} />
		{/each}
	{/each}
{:else}
	<T.Mesh geometry={GEO.box} material={M.crane} position={[-0.2, 0.75, 0]} scale={[2.2, 0.9, 1.15]} castShadow />
	<T.Mesh geometry={GEO.box} material={M.machineDark} position={[-1.2, 0.85, 0]} scale={[0.6, 0.9, 1.1]} />
	{#each [[-0.2, 0.45], [-0.2, -0.45], [0.4, 0.45], [0.4, -0.45]] as [x, z] (x + ':' + z)}
		<T.Mesh geometry={GEO.box} material={M.steelDark} position={[x, 1.95, z]} scale={[0.06, 1.6, 0.06]} />
	{/each}
	<T.Mesh geometry={GEO.box} material={M.steelDark} position={[-0.1, 2.75, 0]} scale={[1.4, 0.06, 1.1]} />
	<T.Mesh geometry={GEO.box} material={M.steelDark} position={[0.95, 2, 0]} scale={[0.1, 2.6, 0.9]} />
	<T.Mesh geometry={GEO.box} material={M.steel} position={[1.55, 0.35, 0.3]} scale={[1.2, 0.06, 0.14]} />
	<T.Mesh geometry={GEO.box} material={M.steel} position={[1.55, 0.35, -0.3]} scale={[1.2, 0.06, 0.14]} />
	{#if load}<T.Mesh geometry={GEO.box} material={M.panel} position={[1.6, 0.9, 0]} scale={[1.3, 1, 1.1]} castShadow />{/if}
	{#each [[0.6, 0.55], [0.6, -0.55], [-1, 0.55], [-1, -0.55]] as [x, z] (x + ':' + z)}
		<T.Mesh geometry={GEO.cyl12} material={M.tyre} position={[x, 0.3, z]} rotation.x={Math.PI / 2} scale={[0.6, 0.22, 0.6]} />
	{/each}
{/if}
