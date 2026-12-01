<script lang="ts">
	import { T } from '@threlte/core';
	import type { Material } from 'three';
	import { GEO } from './kit';

	/** Box sized by scale on a shared unit geometry; `p` is the centre of the BOTTOM face unless `centre`. */
	interface Props {
		p?: [number, number, number];
		s?: [number, number, number];
		m: Material;
		r?: [number, number, number];
		cast?: boolean;
		recv?: boolean;
		centre?: boolean;
	}
	let { p = [0, 0, 0], s = [1, 1, 1], m, r = [0, 0, 0], cast = true, recv = false, centre = false }: Props = $props();
</script>

<T.Mesh geometry={GEO.box} material={m} position={[p[0], centre ? p[1] : p[1] + s[1] / 2, p[2]]} scale={s} rotation={r} castShadow={cast} receiveShadow={recv} />
