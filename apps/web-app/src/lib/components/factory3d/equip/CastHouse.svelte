<script lang="ts">
	import Box from '../Box.svelte';
	import Cyl from '../Cyl.svelte';
	import Beacon from '../Beacon.svelte';
	import { stateOf, type Mats } from '../kit';
	import { clock } from '../clock.svelte';
	import type { Zone } from '$lib/demo/seed';

	let { zone, M }: { zone: Zone; M: Mats } = $props();
	const [w, h] = $derived([zone.size[0], zone.size[1]]);
	const s = (c: string) => stateOf(zone, c);
	const casting = $derived(s('DC-1') === 'run');
	// billets rise out of the casting pit, then the cycle restarts
	const rise = $derived(casting ? ((clock.t * 0.08) % 1) * 3.2 : 1.2);
	const billetLogs: [number, number][] = [];
	for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) billetLogs.push([c * 0.42 - 0.85, r * 0.36 + 0.2]);
</script>

<!-- melting furnaces (reverberatory, gas-fired) with stacks through the roof -->
{#each [['MF-1', -12], ['MF-2', -3]] as [code, z] (code)}
	{@const on = s(code as string) === 'run'}
	<Box p={[-5, 0, z as number]} s={[7, 3.6, 6.2]} m={M.body2} />
	<Box p={[-5, 3.6, z as number]} s={[7.2, 0.7, 6.4]} m={M.insul} />
	<Box p={[-1.45, 0.6, z as number]} s={[0.12, 1.6, 3]} m={on ? M.hot : M.hotDim} cast={false} />
	<Cyl p={[-7, 4.3, (z as number) - 1.6]} d={1.1} h={h + 3.5} m={M.steel} />
	<Beacon p={[-2.5, 4.3, (z as number) + 2.4]} state={s(code as string)} {M} />
{/each}
<!-- launder to the holding furnace -->
<Box p={[-1.2, 1.9, 2.5]} s={[0.5, 0.25, 12]} m={M.hot} cast={false} />
<Box p={[-5, 0, 7]} s={[6.5, 3.2, 5]} m={M.body} />
<Box p={[-5, 3.2, 7]} s={[6.7, 0.5, 5.2]} m={M.insul} />
<Beacon p={[-2.5, 3.7, 9]} state={s('HF-1')} {M} />

<!-- DC caster: pit, platen and rising billets -->
<Box p={[5, 0, 8]} s={[5, 0.12, 5]} m={M.darkSteel} cast={false} />
<Box p={[5, 2.6, 8]} s={[5.4, 0.4, 5.4]} m={M.steel} />
{#each [-1.4, 0, 1.4] as dx (dx)}
	{#each [-1.4, 0, 1.4] as dz (dz)}
		<Cyl p={[5 + dx, 2.6 - 3.2 + rise, 8 + dz]} d={0.45} h={3.2} m={casting ? M.hotDim : M.alu} />
	{/each}
{/each}
<Beacon p={[7.9, 3, 10.3]} state={s('DC-1')} {M} />

<!-- homogenising oven + billet saw -->
<Box p={[6.5, 0, -10]} s={[6.5, 4.2, 12]} m={M.insul} />
<Box p={[6.5, 0.2, -3.9]} s={[5, 3.6, 0.25]} m={M.body2} />
<Box p={[6.5, 4.2, -10]} s={[2, 1.2, 2]} m={M.steel} />
<Beacon p={[9.2, 4.2, -5]} state={s('HO-1')} {M} />
<Box p={[6, 0, 1.6]} s={[2.6, 1.5, 1.8]} m={M.body} />
<Beacon p={[6, 1.5, 1.6]} state={s('BS-1')} {M} mast={0.8} />

<!-- billet stock, 6 m logs -->
{#each billetLogs as [x, y], i (i)}
	<Cyl p={[w / 2 - 2.2 + x, y, 3]} d={0.36} h={6} m={M.alu} axis="z" low />
{/each}
{#each billetLogs as [x, y], i (i)}
	<Cyl p={[w / 2 - 2.2 + x, y, 10.4]} d={0.36} h={6} m={M.alu} axis="z" low />
{/each}
