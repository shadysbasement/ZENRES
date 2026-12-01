<script lang="ts">
	import Box from '../Box.svelte';
	import Cyl from '../Cyl.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const s = (c: string) => stateOf(zone, c);
	const shelf = Array.from({ length: 4 }, (_, r) => Array.from({ length: 6 }, (_, c) => [c * 0.9 - 2.25, 0.45 + r * 0.7] as [number, number])).flat();
</script>

<!-- six-chamber die oven -->
<Box p={[-3.5, 0, -4]} s={[5.2, 1.9, 3]} m={M.insul} />
{#each [0, 1, 2] as i (i)}
	{#each [0, 1] as j (j)}
		<Box p={[-5.2 + i * 1.7, 0.25 + j * 0.85, -2.45]} s={[1.4, 0.65, 0.1]} m={s('DO-1') === 'run' ? M.hotDim : M.body2} cast={false} />
	{/each}
{/each}
<Beacon p={[-3.5, 1.9, -4]} state={s('DO-1')} {M} mast={0.9} />
<!-- gas nitriding pit furnace -->
<Cyl p={[3.6, 0, -4]} d={2.4} h={2.6} m={M.body2} />
<Cyl p={[3.6, 2.6, -4]} d={2.6} h={0.4} m={M.steel} />
<Beacon p={[3.6, 3, -4]} state={s('NT-1')} {M} mast={0.8} />
<!-- die racks -->
<Box p={[-3, 0, 4.2]} s={[6, 3.1, 0.2]} m={M.darkSteel} />
{#each shelf as [x, y], i (i)}
	<Cyl p={[-3 + x, y, 3.8]} d={0.62} h={0.45} m={M.steel} axis="z" low />
{/each}
<!-- die correction CNC -->
<Box p={[4, 0, 3.5]} s={[3, 2.3, 2.4]} m={M.body} />
<Box p={[4, 1.2, 2.25]} s={[2.4, 0.9, 0.08]} m={M.glass} cast={false} />
<Beacon p={[4, 2.3, 3.5]} state={s('CNC-D')} {M} mast={0.8} />
