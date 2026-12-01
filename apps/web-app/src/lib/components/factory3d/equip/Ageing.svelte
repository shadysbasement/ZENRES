<script lang="ts">
	import Box from '../Box.svelte';
	import Cyl from '../Cyl.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const d = $derived(zone.size[2]);
	const s = (c: string) => stateOf(zone, c);
	const loadIn = $derived(s('AO-2') === 'idle' ? (Math.sin(clock.t * 0.25) * 0.5 + 0.5) * 3 : 0);
</script>

{#each [['AO-1', -3.6], ['AO-2', 3.6]] as [code, x] (code)}
	{@const on = s(code as string) === 'run'}
	<Box p={[x as number, 0, -1]} s={[5.4, 5.2, 11]} m={M.insul} />
	<Box p={[x as number, 0.15, 4.6]} s={[4.8, 4.6, 0.25]} m={on ? M.body2 : M.darkSteel} />
	<Cyl p={[(x as number) - 1.2, 5.2, -3]} d={1.4} h={0.9} m={M.steel} />
	<Cyl p={[(x as number) + 1.2, 5.2, -3]} d={1.4} h={0.9} m={M.steel} />
	<!-- rails out to the loading apron -->
	<Box p={[(x as number) - 1.4, 0, 6.4]} s={[0.14, 0.12, 3.6]} m={M.darkSteel} cast={false} />
	<Box p={[(x as number) + 1.4, 0, 6.4]} s={[0.14, 0.12, 3.6]} m={M.darkSteel} cast={false} />
	<Beacon p={[(x as number) + 2, 5.2, 4]} state={s(code as string)} {M} />
{/each}
<!-- basket cart being pushed into oven 2 -->
<Box p={[3.6, 0.2, d / 2 - 1.8 - loadIn]} s={[3.2, 0.3, 2.4]} m={M.darkSteel} />
{#each [0, 1, 2] as k (k)}
	<Box p={[3.6, 0.5 + k * 0.55, d / 2 - 1.8 - loadIn]} s={[3, 0.45, 2.2]} m={M.alu} />
{/each}
