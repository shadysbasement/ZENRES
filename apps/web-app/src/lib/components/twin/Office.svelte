<script lang="ts">
	import { T } from '@threlte/core';
	import B from './B.svelte';
	import C from './C.svelte';
	import { GEO, textTexture, type Mats } from './kit.svelte';
	import { OFFICE, OFFICE_FLOORS, OFFICE_FLOOR_H } from '$lib/demo/plant';
	import { DEMO_OEM } from '$lib/demo/data';
	import { MeshBasicMaterial, MeshStandardMaterial } from 'three';

	let { M, cutaway, night }: { M: Mats; cutaway: boolean; night: boolean } = $props();
	const [X0, Z0, X1, Z1] = OFFICE;
	const H = OFFICE_FLOORS * OFFICE_FLOOR_H;
	const CZ = (Z0 + Z1) / 2;
	const D = Z1 - Z0;
	const mullZ = Array.from({ length: 21 }, (_, i) => Z0 + i * 2.5);

	const sign = new MeshBasicMaterial({ map: textTexture(DEMO_OEM.name, { fg: '#ffffff', w: 1024, h: 160, weight: 750 }), transparent: true, depthWrite: false });
	const expo = new MeshBasicMaterial({ map: textTexture('EXPO CENTER', { fg: '#ffffff', bg: '#1b5fb8', w: 512, h: 96, weight: 700 }) });
	const safety = new MeshBasicMaterial({ map: textTexture('SAFETY CORNER', { fg: '#ffffff', bg: '#1f8a52', w: 512, h: 96, weight: 750 }) });
	const ehs = new MeshStandardMaterial({ map: textTexture('SAMPLE EHS BOARD\nIllustrative safety metrics', { fg: '#ffffff', bg: '#16408a', w: 512, h: 256, size: 34, weight: 650 }) });
	const layout = new MeshStandardMaterial({ map: textTexture('SAMPLE PLANT LAYOUT\nIllustrative geometry', { fg: '#1b2b44', bg: '#f4f6f8', w: 512, h: 256, size: 32, weight: 650 }) });
	const concern = new MeshStandardMaterial({ map: textTexture('CUSTOMER CONCERN ROOM\nInternal Top 5 · Customer Top 5', { fg: '#ffffff', bg: '#8a2a35', w: 512, h: 256, size: 32, weight: 650 }) });
</script>

<!-- body -->
<B p={[(X0 + X1) / 2 + 0.4, 0, CZ]} s={[X1 - X0 - 0.8, H, D - 0.8]} m={M.concrete} />
<!-- floor slabs read through the glazing -->
{#each Array.from({ length: OFFICE_FLOORS }, (_, i) => i) as f (f)}
	<B p={[(X0 + X1) / 2, f * OFFICE_FLOOR_H, CZ]} s={[X1 - X0 + 0.2, 0.35, D + 0.2]} m={M.mullion} />
	<!-- strip windows on the short faces -->
	{#each [Z0 - 0.02, Z1 + 0.02] as z (z)}<B p={[(X0 + X1) / 2 + 0.4, f * OFFICE_FLOOR_H + 1, z]} s={[X1 - X0 - 2.4, 2.2, 0.1]} m={M.facade} cast={false} />{/each}
	<B p={[X1 + 0.02, f * OFFICE_FLOOR_H + 1.2, CZ]} s={[0.1, 1.6, D - 6]} m={M.facade} cast={false} />
{/each}
<!-- blue-glass curtain wall facing the entry yard -->
<B p={[X0 - 0.15, 0.35, CZ]} s={[0.3, H - 0.35, D]} m={M.facade} cast={false} />
{#each mullZ as z (z)}<B p={[X0 - 0.32, 0.35, z]} s={[0.12, H - 0.35, 0.12]} m={M.mullion} />{/each}
{#each Array.from({ length: OFFICE_FLOORS }, (_, i) => (i + 1) * OFFICE_FLOOR_H) as y (y)}<B p={[X0 - 0.32, y - 0.15, CZ]} s={[0.14, 0.3, D]} m={M.mullion} />{/each}
<!-- parapet & roof plant -->
<B p={[(X0 + X1) / 2, H, CZ]} s={[X1 - X0 + 0.4, 1.1, D + 0.4]} m={M.concrete} />
{#each [-14, 4, 16] as z (z)}<B p={[-48, H + 1.1, z]} s={[3.2, 1.6, 2.4]} m={M.machineGrey} />{/each}
<!-- façade signage -->
<T.Mesh geometry={GEO.plane} material={sign} position={[X0 - 0.5, H - 1.2, CZ]} rotation.y={-Math.PI / 2} scale={[17, 2.65, 1]} />
<!-- entrance canopy -->
<B p={[X0 - 2, 4.1, 0]} s={[4, 0.35, 10]} m={M.mullion} />
{#each [-4.5, 4.5] as z (z)}<C p={[X0 - 3.6, 2.05, z]} r={0.18} h={4.1} m={M.steelLight} />{/each}
<T.Mesh geometry={GEO.plane} material={expo} position={[X0 - 0.35, 2.8, 7.5]} rotation.y={-Math.PI / 2} scale={[3.2, 0.6, 1]} />

<!-- link building: Customer Concern Room · EHS board · Plant Layout · Safety Corner -->
<T.Group position={[-40, 0, 0]}>
	<B p={[0, 0, -1]} s={[4, 0.12, 24]} m={M.slab} cast={false} recv />
	<!-- concern room (glass) -->
	<B p={[0, 0.12, -9]} s={[3.6, 3.2, 7.6]} m={M.glass} cast={false} />
	<B p={[0, 0, -9]} s={[1.2, 0.75, 3]} m={M.wood} />
	<T.Mesh geometry={GEO.plane} material={concern} position={[1.7, 2.2, -9]} rotation.y={Math.PI / 2} scale={[3, 1.5, 1]} />
	<!-- EHS board + sample layout board -->
	<B p={[0.9, 0.12, -2]} s={[0.2, 3, 5.6]} m={M.masonry} />
	<T.Mesh geometry={GEO.plane} material={ehs} position={[1.02, 1.8, -3]} rotation.y={Math.PI / 2} scale={[3, 1.5, 1]} />
	<T.Mesh geometry={GEO.plane} material={layout} position={[1.02, 1.6, 0.2]} rotation.y={Math.PI / 2} scale={[1.6, 0.85, 1]} />
	<!-- safety corner PPE room -->
	<B p={[0, 0.12, 6]} s={[3.6, 3, 8]} m={M.concrete} />
	<T.Mesh geometry={GEO.plane} material={safety} position={[1.82, 3.4, 6]} rotation.y={Math.PI / 2} scale={[3.2, 0.6, 1]} />
	<B p={[1.85, 0.12, 4.6]} s={[0.04, 2.4, 1.6]} m={M.glass} cast={false} />
	<B p={[1.86, 2.2, 8.4]} s={[0.04, 0.6, 0.6]} m={M.green} />
	{#if !cutaway}<B p={[0, 3.4, -1]} s={[4.2, 0.3, 24.2]} m={M.steelLight} />{/if}
</T.Group>

{#if night}
	<T.PointLight position={[X0 - 4, 6, 0]} intensity={60} distance={30} decay={1.6} color="#9cc8ff" />
{/if}
