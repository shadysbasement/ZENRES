<script lang="ts">
	import { T } from '@threlte/core';
	import Box from '../Box.svelte';
	import Cyl from '../Cyl.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const s = (c: string) => stateOf(zone, c);
	const arm = $derived(s('ETP-CL') === 'run' ? clock.t * 0.4 : 0);
</script>

<!-- equalisation / neutralisation tanks -->
<Box p={[-6.5, 0, -1]} s={[5, 2.2, 6]} m={M.wall} />
<Box p={[-6.5, 2.05, -1]} s={[4.6, 0.1, 5.6]} m={M.water} cast={false} />
<Cyl p={[-2, 0, -1.5]} d={3} h={2.4} m={M.wall} />
<Cyl p={[-2, 2.25, -1.5]} d={2.7} h={0.1} m={M.acid} cast={false} />
<Beacon p={[-4, 2.4, -3.6]} state={s('ETP-EQ')} {M} />
<!-- clarifier with rotating bridge -->
<Cyl p={[4, 0, -0.5]} d={6.4} h={2.2} m={M.wall} />
<Cyl p={[4, 2.05, -0.5]} d={6} h={0.1} m={M.water} cast={false} />
<T.Group position={[4, 2.4, -0.5]} rotation.y={arm}>
	<Box p={[1.5, 0, 0]} s={[3.2, 0.25, 0.5]} m={M.darkSteel} centre />
</T.Group>
<Beacon p={[7.6, 2.2, -3]} state={s('ETP-CL')} {M} />
<!-- sludge drying beds -->
{#each [-6, -2, 2] as x (x)}
	<Box p={[x, 0, 3.6]} s={[3.4, 0.5, 2.2]} m={M.timber} />
{/each}
<Beacon p={[3.9, 0.5, 3.6]} state={s('ETP-SB')} {M} mast={0.8} />
<Box p={[8, 0, 3.4]} s={[2.6, 2.4, 2.4]} m={M.body} />
