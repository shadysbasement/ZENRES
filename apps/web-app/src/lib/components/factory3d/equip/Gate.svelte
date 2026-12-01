<script lang="ts">
	import Box from '../Box.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const s = (c: string) => stateOf(zone, c);
</script>

<!-- gate house -->
<Box p={[-7, 0, 0]} s={[4.6, 3, 4]} m={M.wall} />
<Box p={[-7, 1, 2.02]} s={[3.6, 1.4, 0.06]} m={M.glass} cast={false} />
<Box p={[-7, 3, 0]} s={[5.4, 0.25, 4.8]} m={M.body2} />
<!-- weighbridge in the inbound lane -->
<Box p={[1.6, 0, 0]} s={[3.4, 0.28, 7.4]} m={M.steel} />
<Box p={[4.6, 0, -1.2]} s={[1.4, 1.6, 1.2]} m={M.body} />
<Beacon p={[4.6, 1.6, -1.2]} state={s('WB-1')} {M} mast={0.7} />
<Beacon p={[-4.4, 3, 1.8]} state={s('BB-1')} {M} mast={0.6} />
