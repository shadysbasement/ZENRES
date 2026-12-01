<script lang="ts">
	import Box from './Box.svelte';
	import type { Mats, Shell } from './kit';

	/**
	 * Cut-away building shell: slab, portal-frame columns and trusses, low dado walls and a translucent
	 * pitched roof for sheds; glazed floor bands for blocks; a paved pad for open areas.
	 */
	interface Props {
		size: [number, number, number];
		shell: Shell;
		M: Mats;
		floors?: number;
		status: 'ok' | 'attention' | 'alert';
	}
	let { size, shell, M, floors = 1, status }: Props = $props();
	const [w, h, d] = $derived(size);
	const alongX = $derived(w >= d);
	const L = $derived(alongX ? w : d); // ridge length
	const S = $derived(alongX ? d : w); // span
	const bays = $derived(Math.max(2, Math.round(L / 8)));
	const lines = $derived(Array.from({ length: bays + 1 }, (_, i) => -L / 2 + (i * L) / bays));
	const rise = $derived(Math.min(2.4, S * 0.08));
	const pitch = $derived(Math.atan2(rise, S / 2));
	const slope = $derived(Math.hypot(rise, S / 2));
	const fh = $derived(h / floors);
	// map (along, across) → world x/z
	const P = (a: number, c: number): [number, number] => (alongX ? [a, c] : [c, a]);
	const strip = $derived(status === 'alert' ? M.state.down : status === 'attention' ? M.state.setup : null);
</script>

<!-- slab -->
<Box p={[0, 0, 0]} s={[w, shell === 'open' ? 0.12 : 0.3, d]} m={M.slab} cast={false} recv />
{#if strip}
	{#each [[0, -d / 2, w + 0.5, 0.25], [0, d / 2, w + 0.5, 0.25], [-w / 2, 0, 0.25, d + 0.5], [w / 2, 0, 0.25, d + 0.5]] as [x, z, sx, sz], i (i)}
		<Box p={[x, 0, z]} s={[sx, 0.36, sz]} m={strip} cast={false} />
	{/each}
{/if}

{#if shell === 'shed'}
	{@const base = 0.3}
	<!-- dado walls with door gaps on the long sides -->
	{#each [-1, 1] as side (side)}
		{@const [x, z] = P(-L / 4 - 1, side * (S / 2))}
		{@const [x2, z2] = P(L / 4 + 1, side * (S / 2))}
		<Box p={[x, base, z]} s={alongX ? [L / 2 - 2, 1.4, 0.2] : [0.2, 1.4, L / 2 - 2]} m={M.wall} />
		<Box p={[x2, base, z2]} s={alongX ? [L / 2 - 2, 1.4, 0.2] : [0.2, 1.4, L / 2 - 2]} m={M.wall} />
	{/each}
	{#each [-1, 1] as side (side)}
		{@const [x, z] = P(side * (L / 2), 0)}
		<Box p={[x, base, z]} s={alongX ? [0.2, 1.4, S] : [S, 1.4, 0.2]} m={M.wall} />
	{/each}
	<!-- portal frames: columns + rafters -->
	{#each lines as a (a)}
		{#each [-1, 1] as side (side)}
			{@const [x, z] = P(a, side * (S / 2))}
			<Box p={[x, base, z]} s={[0.32, h, 0.32]} m={M.body2} />
			{@const [rx, rz] = P(a, (side * S) / 4)}
			<Box p={[rx, base + h + rise / 2, rz]} s={alongX ? [0.12, 0.16, slope] : [slope, 0.16, 0.12]} r={alongX ? [side * pitch, 0, 0] : [0, 0, -side * pitch]} m={M.body2} centre cast={false} />
		{/each}
	{/each}
	<!-- ridge + eaves beams -->
	{#each [[0, rise], [-S / 2, 0], [S / 2, 0]] as [c, y], i (i)}
		{@const [x, z] = P(0, c)}
		<Box p={[x, base + h + y, z]} s={alongX ? [L, 0.12, 0.12] : [0.12, 0.12, L]} m={M.body2} centre cast={false} />
	{/each}
	<!-- translucent roof sheets -->
	{#each [-1, 1] as side (side)}
		{@const [x, z] = P(0, (side * S) / 4)}
		<Box p={[x, base + h + rise / 2 + 0.25, z]} s={alongX ? [L + 0.6, 0.04, slope + 0.4] : [slope + 0.4, 0.04, L + 0.6]} r={alongX ? [side * pitch, 0, 0] : [0, 0, -side * pitch]} m={M.roof} centre cast={false} />
	{/each}
{:else if shell === 'block'}
	{#each Array.from({ length: floors }, (_, f) => f) as f (f)}
		<Box p={[0, 0.3 + f * fh, 0]} s={[w, 0.25, d]} m={M.slab} cast={false} recv />
		<Box p={[0, 0.55 + f * fh, 0]} s={[w - 0.2, fh - 0.5, d - 0.2]} m={M.glass} cast={false} />
	{/each}
	<Box p={[0, 0.3 + h - 0.05, 0]} s={[w + 0.3, 0.35, d + 0.3]} m={M.wall} />
	{#each [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [sx, sz], i (i)}
		<Box p={[(sx * (w - 0.4)) / 2, 0.3, (sz * (d - 0.4)) / 2]} s={[0.45, h, 0.45]} m={M.wall} />
	{/each}
{/if}
