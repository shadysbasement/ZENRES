<script lang="ts">
	import { T } from '@threlte/core';
	import B from './B.svelte';
	import { GEO, clock, type Mats } from './kit.svelte';
	import { HALL, HALL_EAVE, HALL_RIDGE, MEZZ, MEZZ_LEVEL, CRANE } from '$lib/flakt/plant';
	import type { MachineState } from '$lib/flakt/data';
	import Andon from './Andon.svelte';

	interface Props {
		M: Mats;
		cutaway: boolean;
		night: boolean;
		craneState: MachineState;
	}
	let { M, cutaway, night, craneState }: Props = $props();

	const [X0, Z0, X1, Z1] = HALL;
	const W = X1 - X0;
	const Dp = Z1 - Z0;
	const CX = (X0 + X1) / 2;
	const T_ = 0.3;
	const LOW = 3;
	const RISE = HALL_RIDGE - HALL_EAVE;
	const SLOPE = Math.atan2(RISE, Dp / 2);
	const SLOPE_LEN = Math.hypot(Dp / 2, RISE);
	const BAYS = 12;
	const colX = Array.from({ length: BAYS + 1 }, (_, i) => X0 + (i * W) / BAYS);
	const craneX = colX.filter((x) => x >= CRANE.x0 - 0.5);
	const lampX = Array.from({ length: 11 }, (_, i) => X0 + 6 + i * 9);
	const lampZ = [-17, -7.5, 1, 16];
	const arrows = Array.from({ length: 12 }, (_, i) => -32 + i * 8);
	const mezzColZ = [-21, -14, -7, 0, 7, 14, 21];

	// Cell outlines painted on the floor (orange safety lines).
	const outlines: [number, number, number, number][] = [
		[-19, -22.5, 62, -10.5],
		[-37, -4.5, 62, 6.5],
		[-37, 10, 62, 22.5]
	];

	const sway = $derived(craneState === 'run' ? clock.t : 0);
	const bridgeX = $derived(CRANE.x0 + 8 + ((Math.sin(sway * 0.09) + 1) / 2) * (CRANE.x1 - CRANE.x0 - 16));
	const trolleyZ = $derived((CRANE.z0 + CRANE.z1) / 2 + Math.sin(sway * 0.23) * 4.2);
	const hookY = $derived(CRANE.height - 3.2 + Math.sin(sway * 0.31) * 1.6);
</script>

<!-- floor slab & finishes -->
<B p={[CX, 0, 0]} s={[W, 0.15, Dp]} m={M.slab} cast={false} recv />
<B p={[CX + 0.5, 0.15, 0]} s={[W - 2, 0.01, Dp - 2]} m={M.epoxy} cast={false} recv />
<B p={[12.5, 0.16, -7.5]} s={[99, 0.012, 5]} m={M.aisle} cast={false} recv />
{#each [-10, -5] as z (z)}<B p={[12.5, 0.17, z]} s={[99, 0.012, 0.18]} m={M.safety} cast={false} />{/each}
{#each arrows as x (x)}
	<B p={[x - 0.45, 0.175, -7.5 - 0.55]} s={[1.6, 0.01, 0.24]} r={[0, -Math.PI / 4, 0]} m={M.paint} cast={false} />
	<B p={[x - 0.45, 0.175, -7.5 + 0.55]} s={[1.6, 0.01, 0.24]} r={[0, Math.PI / 4, 0]} m={M.paint} cast={false} />
{/each}
{#each [7, 9.5] as z (z)}<B p={[12.5, 0.17, z]} s={[99, 0.012, 0.14]} m={M.paint} cast={false} />{/each}
{#each outlines as [a, b, c, d], i (i)}
	<B p={[(a + c) / 2, 0.17, b]} s={[c - a, 0.012, 0.12]} m={M.safety} cast={false} />
	<B p={[(a + c) / 2, 0.17, d]} s={[c - a, 0.012, 0.12]} m={M.safety} cast={false} />
{/each}

<!-- columns (portal frame) -->
{#each colX as x (x)}
	{#each [Z0 + 0.35, Z1 - 0.35] as z (z)}<B p={[x, 0.15, z]} s={[0.45, HALL_EAVE - 0.15, 0.6]} m={M.steel} />{/each}
	<!-- rafters (hidden in cut-away so they don't slice across interior views) -->
	{#if !cutaway}
		<T.Mesh geometry={GEO.box} material={M.steel} position={[x, HALL_EAVE + RISE / 2 + 0.1, Z0 / 2]} rotation.x={-SLOPE} scale={[0.3, 0.6, SLOPE_LEN]} castShadow />
		<T.Mesh geometry={GEO.box} material={M.steel} position={[x, HALL_EAVE + RISE / 2 + 0.1, Z1 / 2]} rotation.x={SLOPE} scale={[0.3, 0.6, SLOPE_LEN]} castShadow />
	{/if}
{/each}
{#each [-12, 0, 12] as z (z)}
	{#each [X0 + 0.35, X1 - 0.35] as x (x)}<B p={[x, 0.15, z]} s={[0.6, HALL_EAVE + RISE * (1 - Math.abs(z) / (Dp / 2)) - 0.15, 0.45]} m={M.steel} />{/each}
{/each}
<!-- purlins (eave & ridge) -->
{#if !cutaway}<B p={[CX, HALL_RIDGE - 0.1, 0]} s={[W, 0.35, 0.35]} m={M.steelDark} />{/if}
{#each [Z0 + 0.35, Z1 - 0.35] as z (z)}<B p={[CX, HALL_EAVE - 0.4, z]} s={[W, 0.4, 0.3]} m={M.steelDark} />{/each}

<!-- crane runway: columns on the aisle side, runway beams both sides -->
{#each craneX as x (x)}<B p={[x, 0.15, CRANE.z1]} s={[0.4, CRANE.height - 0.15, 0.4]} m={M.steel} />{/each}
{#each [CRANE.z0, CRANE.z1] as z (z)}<B p={[(CRANE.x0 + CRANE.x1) / 2, CRANE.height, z]} s={[CRANE.x1 - CRANE.x0, 0.5, 0.4]} m={M.steelDark} />{/each}

<!-- EOT bridge crane (animated while running) -->
<T.Group position.x={bridgeX}>
	<B p={[0, CRANE.height + 0.5, (CRANE.z0 + CRANE.z1) / 2]} s={[0.7, 0.9, CRANE.z1 - CRANE.z0 + 0.6]} m={M.crane} />
	<B p={[1.2, CRANE.height + 0.5, (CRANE.z0 + CRANE.z1) / 2]} s={[0.4, 0.6, CRANE.z1 - CRANE.z0 + 0.6]} m={M.crane} />
	{#each [CRANE.z0, CRANE.z1] as z (z)}<B p={[0.6, CRANE.height + 0.3, z]} s={[2.6, 0.6, 0.6]} m={M.steelDark} />{/each}
	<B p={[0.6, CRANE.height + 1.35, trolleyZ]} s={[1.9, 0.8, 1.5]} m={M.machineDark} />
	<B p={[0.6, hookY + 0.6, trolleyZ]} s={[0.05, CRANE.height + 1.3 - hookY - 0.6, 0.05]} m={M.steelDark} />
	<B p={[0.6, hookY, trolleyZ]} s={[0.5, 0.6, 0.35]} m={M.crane} />
	<T.Group position={[1.3, CRANE.height + 0.95, CRANE.z1 + 0.2]}>
		<Andon p={[0, 0, 0]} state={craneState} {M} h={0.2} />
	</T.Group>
</T.Group>

<!-- mezzanine: steel deck on columns, handrail, stair -->
<B p={[(MEZZ[0] + MEZZ[2]) / 2 + 0.15, MEZZ_LEVEL - 0.3, 0]} s={[MEZZ[2] - MEZZ[0] - 0.3, 0.3, Dp - 0.6]} m={M.steelLight} recv />
<B p={[(MEZZ[0] + MEZZ[2]) / 2 + 0.15, MEZZ_LEVEL - 0.75, 0]} s={[0.35, 0.45, Dp - 0.6]} m={M.steel} />
{#each mezzColZ as z (z)}
	{#each [MEZZ[2] - 0.3, -29] as x (x)}<B p={[x, 0.15, z]} s={[0.3, MEZZ_LEVEL - 0.45, 0.3]} m={M.steel} />{/each}
{/each}
<B p={[MEZZ[2] - 0.15, MEZZ_LEVEL + 1.05, -1]} s={[0.08, 0.08, Dp - 4]} m={M.crane} />
<B p={[MEZZ[2] - 0.15, MEZZ_LEVEL + 0.5, -1]} s={[0.05, 0.05, Dp - 4]} m={M.crane} />
{#each Array.from({ length: 12 }, (_, i) => -22 + i * 3.8) as z (z)}<B p={[MEZZ[2] - 0.15, MEZZ_LEVEL, z]} s={[0.06, 1.1, 0.06]} m={M.steelDark} />{/each}
<!-- stair along the bottom wall, descending east -->
{#each Array.from({ length: 16 }, (_, i) => i) as i (i)}
	<B p={[MEZZ[2] + 0.3 + i * 0.5, 0.15 + (15 - i) * (MEZZ_LEVEL / 16), 23.1]} s={[0.5, 0.12, 1.3]} m={M.steelLight} />
{/each}
<T.Mesh geometry={GEO.box} material={M.crane} position={[MEZZ[2] + 4.3, MEZZ_LEVEL / 2 + 1, 22.4]} rotation.z={-Math.atan2(MEZZ_LEVEL, 8)} scale={[9.4, 0.07, 0.07]} />

<!-- high-bay lights -->
{#each lampX as x (x)}
	{#each lampZ as z (z)}
		<T.Mesh geometry={GEO.box} material={M.steelDark} position={[x, HALL_EAVE - 0.8, z]} scale={[1.1, 0.14, 0.42]} />
		{#if night}<T.Mesh geometry={GEO.box} material={M.lamp} position={[x, HALL_EAVE - 0.88, z]} scale={[0.95, 0.03, 0.3]} />{/if}
	{/each}
{/each}
{#if night}
	<T.PointLight position={[0, 8, -14]} intensity={180} distance={60} decay={1.6} color="#dbe9ff" />
	<T.PointLight position={[35, 8, 2]} intensity={180} distance={60} decay={1.6} color="#dbe9ff" />
	<T.PointLight position={[-20, 8, 14]} intensity={150} distance={55} decay={1.6} color="#dbe9ff" />
	<T.PointLight position={[45, 8, 16]} intensity={150} distance={55} decay={1.6} color="#dbe9ff" />
{/if}

<!-- walls: masonry plinth + profiled cladding; cutaway lowers the two camera-facing walls -->
<B p={[CX, 0, Z0]} s={[W, LOW, T_]} m={M.masonry} />
<B p={[CX, LOW, Z0]} s={[W, HALL_EAVE - LOW, T_]} m={M.clad} />
<B p={[X0, 0, 0]} s={[T_, LOW, Dp]} m={M.masonry} />
<B p={[X0, LOW, 0]} s={[T_, HALL_EAVE - LOW, Dp]} m={M.clad} />
<T.Mesh geometry={GEO.gable} material={M.clad} position={[X0, HALL_EAVE, 0]} rotation.y={Math.PI / 2} scale={[Dp, RISE, 1]} />
{#each Array.from({ length: 24 }, (_, i) => X0 + 2 + i * 4.2) as x (x)}<B p={[x, LOW + 0.2, Z0 - 0.17]} s={[0.08, HALL_EAVE - LOW - 0.4, 0.05]} m={M.cladDark} cast={false} />{/each}
<!-- north wall: roller shutter to the top driveway & clerestory strip -->
<B p={[4, 0.15, Z0 - 0.2]} s={[6, 5, 0.12]} m={M.cladDark} />
<B p={[CX, 7.6, Z0 - 0.18]} s={[W - 4, 1.1, 0.06]} m={M.glass} cast={false} />

{#if cutaway}
	<B p={[CX, 0, Z1]} s={[W, 1.2, T_]} m={M.masonry} />
	<B p={[X1, 0, 0]} s={[T_, 1.2, Dp]} m={M.masonry} />
{:else}
	<B p={[CX, 0, Z1]} s={[W, LOW, T_]} m={M.masonry} />
	<B p={[CX, LOW, Z1]} s={[W, HALL_EAVE - LOW, T_]} m={M.clad} />
	<B p={[X1, 0, 0]} s={[T_, LOW, Dp]} m={M.masonry} />
	<B p={[X1, LOW, 0]} s={[T_, HALL_EAVE - LOW, Dp]} m={M.clad} />
	<T.Mesh geometry={GEO.gable} material={M.clad} position={[X1, HALL_EAVE, 0]} rotation.y={Math.PI / 2} scale={[Dp, RISE, 1]} />
	{#each Array.from({ length: 24 }, (_, i) => X0 + 2 + i * 4.2) as x (x)}<B p={[x, LOW + 0.2, Z1 + 0.17]} s={[0.08, HALL_EAVE - LOW - 0.4, 0.05]} m={M.cladDark} cast={false} />{/each}
	<!-- dock roller shutters (south) and fan-test door (east) -->
	<B p={[44, 0.15, Z1 + 0.2]} s={[6, 5.2, 0.12]} m={M.cladDark} />
	<B p={[30, 0.15, Z1 + 0.2]} s={[5, 4.6, 0.12]} m={M.cladDark} />
	<B p={[X1 + 0.2, 0.15, 17]} s={[0.12, 4.4, 4.5]} m={M.cladDark} />
	<B p={[CX, 7.6, Z1 + 0.18]} s={[W - 4, 1.1, 0.06]} m={M.glass} cast={false} />
	<!-- gable roof with ridge skylights -->
	<T.Mesh geometry={GEO.box} material={M.roof} position={[CX, HALL_EAVE + RISE / 2 + 0.45, Z0 / 2]} rotation.x={-SLOPE} scale={[W + 1.2, 0.12, SLOPE_LEN + 0.8]} castShadow receiveShadow />
	<T.Mesh geometry={GEO.box} material={M.roof} position={[CX, HALL_EAVE + RISE / 2 + 0.45, Z1 / 2]} rotation.x={SLOPE} scale={[W + 1.2, 0.12, SLOPE_LEN + 0.8]} castShadow receiveShadow />
	{#each Array.from({ length: 9 }, (_, i) => X0 + 8 + i * 11) as x (x)}
		{#each [-1, 1] as k (k)}
			<T.Mesh geometry={GEO.box} material={M.skylight} position={[x, HALL_EAVE + RISE * 0.62 + 0.55, k * 8]} rotation.x={k * SLOPE} scale={[5, 0.06, 4]} />
		{/each}
	{/each}
{/if}
