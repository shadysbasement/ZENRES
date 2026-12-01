<script lang="ts">
	import Box from '../Box.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const s = (c: string) => stateOf(zone, c);
	// drop-test: crate lifts and drops
	const drop = $derived.by(() => {
		if (s('QC-DT') !== 'run') return 0.4;
		const f = (clock.t * 0.35) % 1;
		return f < 0.7 ? 0.4 + (f / 0.7) * 1.8 : 2.2 - ((f - 0.7) / 0.3) ** 2 * 1.8;
	});
</script>

<!-- benches -->
<Box p={[-3, 0, -5]} s={[3, 0.9, 5]} m={M.wall} />
<Box p={[-3.2, 0.9, -6]} s={[1.6, 0.9, 1.2]} m={M.body} />
<Beacon p={[-3.2, 1.8, -6]} state={s('QC-SP')} {M} mast={0.6} />
<Box p={[-3, 0.9, -3.6]} s={[0.9, 0.35, 0.8]} m={M.accent} />
<Beacon p={[-2.4, 1.25, -3.6]} state={s('QC-CT')} {M} mast={0.5} />
<!-- universal testing machine -->
<Box p={[2.6, 0, -5.5]} s={[1.8, 0.8, 1]} m={M.body2} />
<Box p={[1.9, 0.8, -5.5]} s={[0.18, 2.6, 0.18]} m={M.steel} />
<Box p={[3.3, 0.8, -5.5]} s={[0.18, 2.6, 0.18]} m={M.steel} />
<Box p={[2.6, 2.1, -5.5]} s={[1.6, 0.3, 0.5]} m={M.cobalt} />
<Beacon p={[2.6, 3.4, -5.5]} state={s('QC-UTM')} {M} mast={0.4} />
<!-- drop-test rig -->
<Box p={[1.4, 0, 3.4]} s={[0.18, 3.6, 0.18]} m={M.darkSteel} />
<Box p={[3.8, 0, 3.4]} s={[0.18, 3.6, 0.18]} m={M.darkSteel} />
<Box p={[2.6, 3.6, 3.4]} s={[2.6, 0.18, 0.4]} m={M.darkSteel} />
<Box p={[2.6, 0, 3.4]} s={[2.8, 0.2, 2]} m={M.darkSteel} />
<Box p={[2.6, drop, 3.4]} s={[1.3, 0.9, 1.1]} m={M.timber} />
<Beacon p={[4.2, 3.6, 3.4]} state={s('QC-DT')} {M} mast={0.4} />
<!-- inspection table with a sampled profile bundle -->
<Box p={[-2.8, 0, 3.6]} s={[2.4, 0.9, 4]} m={M.wall} />
<Box p={[-2.8, 0.9, 3.6]} s={[0.9, 0.3, 3.4]} m={M.film} cast={false} />
