<script lang="ts">
	import { T } from '@threlte/core';
	import type { Material } from 'three';
	import { GEO } from './kit.svelte';

	/** Cylinder. Default axis is vertical (y); `axis` lays it along x or z. `p` is the centre. */
	interface Props {
		p?: [number, number, number];
		r?: number;
		h?: number;
		m: Material;
		axis?: 'x' | 'y' | 'z';
		seg?: 'cyl' | 'cyl12' | 'cyl6' | 'tube';
		cast?: boolean;
		rot?: number;
	}
	let { p = [0, 0, 0], r = 0.5, h = 1, m, axis = 'y', seg = 'cyl', cast = true, rot = 0 }: Props = $props();
	const rotation = $derived<[number, number, number]>(axis === 'x' ? [rot, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, rot] : [0, rot, 0]);
</script>

<T.Mesh geometry={GEO[seg]} material={m} position={p} scale={[r * 2, h, r * 2]} {rotation} castShadow={cast} />
