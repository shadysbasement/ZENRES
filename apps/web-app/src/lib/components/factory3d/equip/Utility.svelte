<script lang="ts">
	import { T } from '@threlte/core';
	import Box from '../Box.svelte';
	import Cyl from '../Cyl.svelte';
	import Beacon from '../Beacon.svelte';
	import { GEO, stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const [w, , d] = $derived(zone.size);
	const s = (c: string) => stateOf(zone, c);
	const fan = $derived(clock.t * 4);
	const puffs = $derived(Array.from({ length: 4 }, (_, i) => ((clock.t * 0.6 + i / 4) % 1)));
</script>

<!-- fence -->
{#each [[0, -d / 2, w, 0.1], [0, d / 2, w, 0.1], [-w / 2, 0, 0.1, d], [w / 2, 0, 0.1, d]] as [x, z, sx, sz], i (i)}
	<Box p={[x, 0, z]} s={[sx, 1.8, sz]} m={M.glass} cast={false} />
{/each}
<!-- 33 kV switchyard + transformer -->
{#each [-8.5, -4.5] as x (x)}
	<Box p={[x, 0, -4.5]} s={[0.25, 4.2, 0.25]} m={M.darkSteel} />
{/each}
<Box p={[-6.5, 4, -4.5]} s={[4.4, 0.25, 0.25]} m={M.darkSteel} />
<Box p={[-6.5, 0, -1.6]} s={[2.6, 2.4, 2]} m={M.body2} />
{#each [-7.6, -5.4] as x (x)}
	<Box p={[x, 0.3, -1.6]} s={[0.3, 1.8, 2.2]} m={M.steel} />
{/each}
{#each [-7.2, -6.5, -5.8] as x (x)}
	<Cyl p={[x, 2.4, -1.6]} d={0.22} h={0.9} m={M.rose} low />
{/each}
<Beacon p={[-4.6, 2.4, -1.6]} state={s('TX-1')} {M} />
<!-- two DG sets in acoustic enclosures with stacks -->
{#each [['DG-1', 1.5], ['DG-2', 5.2]] as [code, z] (code)}
	{@const on = s(code as string) === 'run'}
	<Box p={[-5, 0, z as number]} s={[6, 2.4, 2.6]} m={M.body} />
	<Cyl p={[-2.4, 2.4, z as number]} d={0.4} h={2.2} m={M.darkSteel} low />
	{#if on}
		{#each puffs as f, i (i)}
			<T.Mesh geometry={GEO.sphere} material={M.smoke} position={[-2.4 + f * 0.8, 4.7 + f * 3, z as number]} scale={0.5 + f * 1.4} />
		{/each}
	{/if}
	<Beacon p={[-7.4, 2.4, z as number]} state={s(code as string)} {M} />
{/each}
<!-- compressor house -->
<Box p={[4, 0, -3.5]} s={[5, 3, 4]} m={M.wall} />
<Box p={[4, 0.8, -1.48]} s={[3, 1.2, 0.06]} m={M.glass} cast={false} />
<Cyl p={[7.2, 0, -4.5]} d={1.2} h={2.6} m={M.steel} />
<Beacon p={[4, 3, -3.5]} state={s('AC-1')} {M} />
<!-- cooling tower with spinning fan -->
<Cyl p={[5.5, 0, 3.6]} d={4.2} h={4} m={M.body2} />
<T.Group position={[5.5, 4.05, 3.6]} rotation.y={s('CT-1') === 'run' ? fan : 0}>
	<Box p={[0, 0, 0]} s={[3.4, 0.08, 0.4]} m={M.darkSteel} centre />
	<Box p={[0, 0, 0]} s={[0.4, 0.08, 3.4]} m={M.darkSteel} centre />
</T.Group>
<Beacon p={[7.9, 4, 3.6]} state={s('CT-1')} {M} />
