<script lang="ts">
	import { T } from '@threlte/core';
	import Box from '../Box.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const [w, , d] = $derived(zone.size);
	const s = (c: string) => stateOf(zone, c);
	// degrease · rinse · etch · rinse · desmut · ANODISE · ANODISE · rinse · colour · seal
	const TANKS = ['water', 'water', 'acid', 'water', 'acid', 'acid', 'acid', 'water', 'colour', 'water'] as const;
	const tx = (i: number) => -w / 2 + 3 + i * ((w - 6) / (TANKS.length - 1));
	// hoist hops tank to tank; the rack dips into each one
	const hop = $derived.by(() => {
		if (s('AN-H1') !== 'run') return { x: tx(5), y: 3.2 };
		const k = (clock.t * 0.22) % TANKS.length;
		const i = Math.floor(k);
		const f = k - i;
		const x = f < 0.25 ? tx(i) + (tx((i + 1) % TANKS.length) - tx(i)) * (f / 0.25) : tx((i + 1) % TANKS.length);
		const y = f < 0.25 ? 3.4 : f < 0.4 ? 3.4 - ((f - 0.25) / 0.15) * 2.4 : f < 0.85 ? 1 : 1 + ((f - 0.85) / 0.15) * 2.4;
		return { x, y };
	});
</script>

{#each TANKS as t, i (i)}
	<Box p={[tx(i), 0, 0]} s={[2.1, 1.7, 8]} m={M.body2} />
	<Box p={[tx(i), 1.55, 0]} s={[1.8, 0.1, 7.6]} m={t === 'water' ? M.water : t === 'acid' ? M.acid : M.powderDark} cast={false} />
{/each}
<!-- rectifiers along the north wall -->
{#each [-6, -2, 2, 6] as x (x)}
	<Box p={[x, 0, -d / 2 + 1.4]} s={[2.6, 2.2, 1.4]} m={M.body} />
{/each}
<Beacon p={[-8, 2.2, -d / 2 + 1.4]} state={s('AN-R1')} {M} />
<Beacon p={[tx(9), 1.7, 3.4]} state={s('AN-SL')} {M} />
<!-- hoist runway + travelling hoist with a profile rack -->
{#each [-1, 1] as side (side)}
	<Box p={[0, 6, side * 4.6]} s={[w - 2, 0.35, 0.35]} m={M.darkSteel} cast={false} />
{/each}
<T.Group position={[hop.x, 0, 0]}>
	<Box p={[0, 5.8, 0]} s={[1, 0.7, 9.8]} m={M.cobalt} />
	<Box p={[0, hop.y + 0.9, 0]} s={[0.08, 4.9 - hop.y, 0.08]} m={M.darkSteel} cast={false} />
	<Box p={[0, hop.y + 0.7, 0]} s={[0.4, 0.2, 7]} m={M.steel} />
	{#each [-0.25, 0, 0.25] as dx (dx)}
		<Box p={[dx, hop.y - 0.6, 0]} s={[0.1, 1.3, 6.6]} m={M.alu} cast={false} />
	{/each}
</T.Group>
<Beacon p={[hop.x, 6.5, 4.9]} state={s('AN-H1')} {M} mast={0.6} />
