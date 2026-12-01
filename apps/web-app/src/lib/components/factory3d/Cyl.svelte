<script lang="ts">
	import { T } from '@threlte/core';
	import type { Material } from 'three';
	import { GEO } from './kit';

	/** Cylinder of diameter `d` and length `h`. Vertical by default (p = bottom centre); `axis` lays it along x or z (p = centre). */
	interface Props {
		p?: [number, number, number];
		d?: number;
		h?: number;
		m: Material;
		axis?: 'y' | 'x' | 'z';
		low?: boolean;
		cast?: boolean;
	}
	let { p = [0, 0, 0], d = 1, h = 1, m, axis = 'y', low = false, cast = true }: Props = $props();
	const rot = $derived<[number, number, number]>(axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0]);
	const pos = $derived<[number, number, number]>(axis === 'y' ? [p[0], p[1] + h / 2, p[2]] : p);
</script>

<T.Mesh geometry={low ? GEO.cyl8 : GEO.cyl} material={m} position={pos} rotation={rot} scale={[d, h, d]} castShadow={cast} />
