<script lang="ts">
	import { T } from '@threlte/core';
	import type { AssetState } from '$lib/demo/seed';
	import { GEO, type Mats } from './kit';
	import { clock } from './clock.svelte';

	/** Andon-style state light on a short mast above an asset. */
	interface Props {
		p: [number, number, number];
		state?: AssetState;
		M: Mats;
		mast?: number;
	}
	let { p, state = 'idle', M, mast = 1.2 }: Props = $props();
	const pulse = $derived(state === 'down' ? 1 + Math.max(0, Math.sin(clock.t * 6)) * 0.45 : state === 'setup' ? 1 + Math.sin(clock.t * 3) * 0.12 : 1);
</script>

<T.Group position={p}>
	<T.Mesh geometry={GEO.cyl8} material={M.darkSteel} position.y={mast / 2} scale={[0.08, mast, 0.08]} />
	<T.Mesh geometry={GEO.sphere} material={M.state[state]} position.y={mast + 0.3} scale={0.72 * pulse} />
</T.Group>
