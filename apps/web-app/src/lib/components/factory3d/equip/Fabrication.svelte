<script lang="ts">
	import { T } from '@threlte/core';
	import Box from '../Box.svelte';
	import Cyl from '../Cyl.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const w = $derived(zone.size[0]);
	const s = (c: string) => stateOf(zone, c);
	const spin = $derived(clock.t * 2.4);
	const head = $derived(Math.sin(clock.t * 1.3) * 2.2);
</script>

<!-- three CNC profile machining centres with bar feed -->
{#each ['CNC-1', 'CNC-2', 'CNC-3'] as code, i (code)}
	{@const x = -8 + i * 5}
	<Box p={[x, 0, -4.5]} s={[3, 1.2, 7]} m={M.body} />
	<Box p={[x, 1.2, -4.5]} s={[3, 1.2, 7]} m={M.glass} cast={false} />
	<Box p={[x, 0.95, -4.5]} s={[0.16, 0.16, 6.4]} m={M.alu} cast={false} />
	<Box p={[x, 1.3, -4.5 + (s(code) === 'run' ? head : 0)]} s={[0.9, 1, 0.9]} m={M.accent} />
	<Beacon p={[x + 1.2, 2.4, -1.4]} state={s(code)} {M} />
{/each}
<!-- wire drawing block: capstans + take-up coil -->
<Box p={[6, 0, 4]} s={[7, 0.9, 2.4]} m={M.body2} />
{#each [3.6, 5.6, 7.6] as x (x)}
	<T.Group position={[x, 0.9, 4]} rotation.y={s('WD-1') === 'run' ? spin : 0}>
		<Cyl p={[0, 0, 0]} d={1.3} h={0.7} m={M.steel} />
		<Box p={[0.45, 0.7, 0]} s={[0.3, 0.05, 0.1]} m={M.darkSteel} cast={false} />
	</T.Group>
{/each}
<T.Group position={[10.4, 1.5, 4]} rotation.x={s('WD-1') === 'run' ? spin : 0}>
	<Cyl p={[0, 0, 0]} d={2.4} h={0.9} m={M.alu} axis="x" />
</T.Group>
<Beacon p={[6, 0.9, 5.6]} state={s('WD-1')} {M} />
<!-- sheet cut-to-length line -->
<Box p={[-6, 0, 5]} s={[8, 1, 2.6]} m={M.darkSteel} />
<Box p={[-3, 1, 5]} s={[1, 1.2, 3]} m={M.body} />
{#each [0, 1, 2, 3, 4] as k (k)}
	<Box p={[-8.2, 1 + k * 0.08, 5]} s={[3.2, 0.07, 2.2]} m={M.alu} cast={false} />
{/each}
<Beacon p={[-3, 2.2, 6.6]} state={s('SL-1')} {M} />
<!-- cantilever stock rack at the east wall -->
{#each [-6, -2, 2, 6] as z (z)}
	<Box p={[w / 2 - 1, 0, z]} s={[0.3, 3.2, 0.3]} m={M.darkSteel} />
	{#each [0.8, 1.7, 2.6] as y (y)}
		<Box p={[w / 2 - 1.9, y, z]} s={[1.8, 0.1, 0.2]} m={M.darkSteel} cast={false} />
	{/each}
{/each}
{#each [0.95, 1.85, 2.75] as y (y)}
	<Box p={[w / 2 - 2, y, 0]} s={[1.4, 0.3, 13]} m={M.alu} cast={false} />
{/each}
