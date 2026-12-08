<script lang="ts">
	import { T } from '@threlte/core';
	import type { MachineState } from '$lib/flakt/data';
	import { GEO, type Mats } from './kit.svelte';

	/** Machine stack light — glows in the machine's live state colour. */
	let { p, state, M, h = 2.6 }: { p: [number, number, number]; state: MachineState; M: Mats; h?: number } = $props();
</script>

<T.Group position={p}>
	<T.Mesh geometry={GEO.cyl12} material={M.steelDark} position.y={h / 2} scale={[0.06, h, 0.06]} />
	<T.Mesh geometry={GEO.cyl12} material={M.state[state]} position.y={h + 0.22} scale={[0.22, 0.44, 0.22]} />
	<T.Mesh geometry={GEO.cyl12} material={M.steelDark} position.y={h + 0.48} scale={[0.24, 0.08, 0.24]} />
</T.Group>
