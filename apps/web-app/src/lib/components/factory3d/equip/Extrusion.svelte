<script lang="ts">
	import { T } from '@threlte/core';
	import Box from '../Box.svelte';
	import Cyl from '../Cyl.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const [w, h, d] = $derived(zone.size);
	const s = (c: string) => stateOf(zone, c);

	// Two press lines run west → east; line 1 on the north side (−z), line 2 mirrored on the south side.
	const LINES = [
		{ n: 1, sign: -1, press: 'P1', heater: 'P1-LH', puller: 'P1-PUL', stretch: 'P1-STR' },
		{ n: 2, sign: 1, press: 'P2', heater: 'P2-LH', puller: 'P2', stretch: 'P2-STR' }
	];
	const X0 = -29; // log heater
	const XP = -16; // press centre
	const XT0 = -11; // run-out table start
	const RUN = 38; // run-out table length
	const CYCLE = 9; // seconds per billet (time-lapse)

	function phase(n: number) {
		return ((clock.t + n * 3.7) % CYCLE) / CYCLE;
	}
	const cooling = Array.from({ length: 7 }, (_, i) => i);
	const fans = Array.from({ length: 7 }, (_, i) => XT0 + 4 + i * 5);
	const crane = $derived(Math.sin(clock.t * 0.12) * (w / 2 - 6));
	const hook = $derived(Math.sin(clock.t * 0.31) * (d / 2 - 5));
</script>

{#each LINES as L (L.n)}
	{@const run = s(L.press) === 'run'}
	{@const ph = run ? phase(L.n) : 0.35}
	{@const zt = L.sign * 13}
	{@const zb = L.sign * 8}
	<!-- billet log feed + log heater -->
	{#each [0, 1, 2, 3] as k (k)}
		<Cyl p={[X0 - 5.5, 0.35, zt + (k - 1.5) * 0.5]} d={0.4} h={5} m={M.alu} axis="x" low />
	{/each}
	<Box p={[X0, 0, zt]} s={[8, 2.2, 2.2]} m={M.body2} />
	<Box p={[X0, 2.2, zt]} s={[7.4, 0.12, 0.5]} m={s(L.heater) === 'run' ? M.hot : M.hotDim} cast={false} />
	<Beacon p={[X0 - 3, 2.2, zt + L.sign * 1.4]} state={s(L.heater)} {M} />
	<!-- hot log shear -->
	<Box p={[X0 + 5.6, 0, zt]} s={[1.4, 2.6, 2]} m={M.body} />
	<!-- hot billet travelling heater → press container -->
	{#if run && ph < 0.3}
		<Cyl p={[X0 + 4 + (ph / 0.3) * 6, 1.4, zt]} d={0.45} h={1.1} m={M.hot} axis="x" />
	{/if}
	<!-- press: main cylinder, platens, tie rods, container -->
	<Cyl p={[XP - 5.4, 1.9, zt]} d={2.6} h={3.4} m={M.darkSteel} axis="x" />
	<Box p={[XP - 3.4, 0, zt]} s={[1.3, 4.6, 4.4]} m={M.body2} />
	<Box p={[XP + 3.4, 0, zt]} s={[1.3, 4.6, 4.4]} m={M.body2} />
	{#each [[-1.6, 0.7], [1.6, 0.7], [-1.6, 3.9], [1.6, 3.9]] as [dz, y], i (i)}
		<Cyl p={[XP, y, zt + dz]} d={0.42} h={8.2} m={M.steel} axis="x" low />
	{/each}
	<Box p={[XP + (run ? -1.2 + Math.min(ph, 0.6) * 2.4 : 0), 1.2, zt]} s={[2.6, 1.6, 2]} m={M.accent} />
	<Box p={[XP + 2.2, 0, zt]} s={[1, 2.2, 2.6]} m={M.steel} />
	<Beacon p={[XP, 4.6, zt]} state={s(L.press)} {M} mast={1.4} />
	<!-- lead-out + run-out table with cooling fans -->
	<Box p={[XT0 + RUN / 2, 0, zt]} s={[RUN, 0.9, 2.2]} m={M.darkSteel} />
	{#each fans as fx (fx)}
		<Box p={[fx, 2.6, zt]} s={[0.25, 0.25, 2.4]} m={M.steel} cast={false} />
		<Cyl p={[fx, 2.1, zt]} d={1.1} h={0.35} m={M.body2} low cast={false} />
	{/each}
	{#if run}
		{@const len = Math.min(1, ph / 0.75) * (RUN - 2)}
		<Box p={[XT0 + 0.5 + len / 2, 0.92, zt]} s={[Math.max(0.1, len), 0.16, 0.5]} m={ph < 0.5 ? M.hotDim : M.alu} cast={false} />
		<!-- puller head at the nose of the profile -->
		<Box p={[XT0 + 1 + len, 0.9, zt + L.sign * 0.2]} s={[1, 0.9, 1.3]} m={M.cab} />
	{:else}
		<Box p={[XT0 + 4, 0.9, zt + L.sign * 0.2]} s={[1, 0.9, 1.3]} m={M.cab} />
	{/if}
	<Beacon p={[XT0 + 1, 0.9, zt - L.sign * 1.6]} state={s(L.puller)} {M} mast={1} />
	<!-- transverse cooling bed with profiles walking toward the stretcher -->
	<Box p={[XT0 + RUN / 2, 0, (zt + zb) / 2]} s={[RUN - 6, 0.75, Math.abs(zt - zb) - 2.4]} m={M.body2} />
	{#each cooling as k (k)}
		{@const zz = zt - L.sign * (1.8 + (((k + (run ? clock.t * 0.25 : 0)) % 7) / 7) * (Math.abs(zt - zb) - 2.6))}
		<Box p={[XT0 + RUN / 2, 0.78, zz]} s={[RUN - 7, 0.12, 0.35]} m={M.alu} cast={false} />
	{/each}
	<!-- stretcher heads + finish saw + stacker -->
	<Box p={[XT0 + 1.5, 0, zb]} s={[2.4, 1.6, 2]} m={M.body} />
	<Box p={[XT0 + RUN - 1.5, 0, zb]} s={[2.4, 1.6, 2]} m={M.body} />
	<Box p={[XT0 + RUN / 2, 0.8, zb]} s={[RUN - 5, 0.14, 0.4]} m={M.alu} cast={false} />
	<Beacon p={[XT0 + RUN - 1.5, 1.6, zb]} state={s(L.stretch)} {M} mast={1} />
	<Box p={[w / 2 - 2.6, 0, zb + L.sign * 2]} s={[1.8, 1.8, 3.2]} m={M.body2} />
	{#each [0, 1] as k (k)}
		<Box p={[w / 2 - 2.6, 0, zb - L.sign * (1.6 + k * 2.2)]} s={[2.2, 0.9 + k * 0.4, 1.9]} m={M.film} />
	{/each}
{/each}

<!-- overhead gantry crane on runway beams -->
{#each [-1, 1] as side (side)}
	<Box p={[0, h - 1.4, side * (d / 2 - 0.6)]} s={[w - 1, 0.3, 0.3]} m={M.darkSteel} cast={false} />
{/each}
<T.Group position={[crane, h - 1.2, 0]}>
	<Box p={[0, 0, 0]} s={[0.9, 0.7, d - 1]} m={M.cobalt} />
	<Box p={[0, -0.5, hook]} s={[1.4, 0.6, 1.4]} m={M.body} />
	<Box p={[0, -3.1, hook]} s={[0.06, 2.6, 0.06]} m={M.darkSteel} cast={false} />
	<Box p={[0, -3.6, hook]} s={[0.7, 0.5, 0.7]} m={M.steel} />
</T.Group>
<Beacon p={[crane, h - 0.5, d / 2 - 1]} state={s('CR-1')} {M} mast={0.6} />
