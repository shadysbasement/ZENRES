<script lang="ts">
	import { T } from '@threlte/core';
	import { InstancedMesh, Instance } from '@threlte/extras';
	import Box from '../Box.svelte';
	import Beacon from '../Beacon.svelte';
	import { GEO, stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M, crates = 0 }: { zone: Zone; M: Mats; crates?: number } = $props();
	const [w, , d] = $derived(zone.size);
	const s = (c: string) => stateOf(zone, c);
	const spin = $derived(clock.t * 3);
	const flow = $derived((clock.t * 1.2) % 14);
	const slots = $derived(Array.from({ length: Math.max(4, Math.min(crates, 30)) }, (_, i) => ({ x: w / 2 - 2 - (i % 5) * 1.7, y: Math.floor(i / 10) * 1.0, z: d / 2 - 1.6 - (Math.floor(i / 5) % 2) * 1.8 })));
</script>

<!-- two profile wrapping lines (roller conveyor + rotating film ring) -->
{#each [['WR-1', -5], ['WR-2', -1]] as [code, z] (code)}
	{@const on = s(code as string) === 'run'}
	<Box p={[-2, 0, z as number]} s={[16, 0.85, 1.4]} m={M.darkSteel} />
	<T.Group position={[-2, 1.4, z as number]} rotation.x={on ? spin : 0}>
		<T.Mesh geometry={GEO.ring} material={M.steel} rotation.y={Math.PI / 2} scale={[2.2, 2.2, 2.2]} />
		<Box p={[0, 1.05, 0]} s={[0.3, 0.35, 0.3]} m={M.film} centre />
	</T.Group>
	<Box p={[-2, 0, (z as number) + 0.95]} s={[0.6, 2.6, 0.3]} m={M.body} />
	{#if on}
		<Box p={[-9.5 + flow, 0.85, z as number]} s={[5, 0.4, 0.9]} m={flow > 7.5 ? M.film : M.alu} cast={false} />
	{/if}
	<Beacon p={[-2, 2.6, (z as number) + 0.95]} state={s(code as string)} {M} mast={0.6} />
{/each}
<!-- strapping arch -->
<Box p={[4.6, 0, -5]} s={[0.3, 2, 2]} m={M.body2} />
<Box p={[4.6, 2, -5]} s={[0.3, 0.3, 2]} m={M.body2} />
<Beacon p={[4.6, 2.3, -6.2]} state={s('ST-1')} {M} mast={0.6} />
<!-- ISPM-15 crate build tables with open crates -->
{#each [-6, -1.5, 3] as x (x)}
	<Box p={[x, 0, 4.2]} s={[3.4, 0.8, 2.4]} m={M.wall} />
	<Box p={[x, 0.8, 4.2]} s={[3, 0.12, 1.8]} m={M.timber} />
	<Box p={[x, 0.92, 3.4]} s={[3, 0.6, 0.12]} m={M.timber} />
	<Box p={[x, 0.92, 5.0]} s={[3, 0.6, 0.12]} m={M.timber} />
{/each}
<Beacon p={[-1.5, 1.6, 5.6]} state={s('CR-B')} {M} />
<!-- finished crates, one per ~0.8 t packed -->
<InstancedMesh geometry={GEO.box} material={M.timber} limit={slots.length} range={slots.length} castShadow>
	{#each slots as c, i (i)}
		<Instance position={[c.x, c.y + 0.45, c.z]} scale={[1.5, 0.9, 1.6]} />
	{/each}
</InstancedMesh>
