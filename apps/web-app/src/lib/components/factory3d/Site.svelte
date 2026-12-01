<script lang="ts">
	import { T } from '@threlte/core';
	import { InstancedMesh, Instance } from '@threlte/extras';
	import Box from './Box.svelte';
	import Truck from './Truck.svelte';
	import Forklift from './Forklift.svelte';
	import { GEO, type Mats } from './kit';
	import { PLOT, ROADS, MIDC_ROAD, TREES, CARS, PARKING, TRUCK_LOOP, FORKLIFT_RUN, GATE_X, along } from './site';
	import { clock } from './clock.svelte';

	interface Props {
		M: Mats;
	}
	let { M }: Props = $props();

	const W = PLOT.x1 - PLOT.x0;
	const D = PLOT.z1 - PLOT.z0;
	const cx = (PLOT.x0 + PLOT.x1) / 2;
	const cz = (PLOT.z0 + PLOT.z1) / 2;

	// lane dashes on the long ring roads
	const dashes: [number, number, boolean][] = [];
	for (let x = -80; x <= 80; x += 6) {
		dashes.push([x, -43, true]);
		dashes.push([x, 2, true]);
		dashes.push([x, 44, true]);
	}
	for (let z = -38; z <= 38; z += 6) {
		dashes.push([-84.5, z, false]);
		dashes.push([84.5, z, false]);
	}

	const CAR_TINT = ['#E9EEF5', '#7B95BB', '#4E5A6B', '#C3899D'];

	// two trucks on the loop: one with ingots heading to the yard, one with a container heading to the docks
	const LOOP_SPEED = 7; // m/s — time-lapse pace
	const t1 = $derived(along(TRUCK_LOOP, clock.t * LOOP_SPEED));
	const t2 = $derived(along(TRUCK_LOOP, clock.t * LOOP_SPEED + 240));
	const fl = $derived.by(() => {
		const len = FORKLIFT_RUN[1][0] - FORKLIFT_RUN[0][0];
		const k = (clock.t * 4) % (len * 2);
		const fwd = k < len;
		return { x: FORKLIFT_RUN[0][0] + (fwd ? k : len * 2 - k), yaw: fwd ? Math.PI / 2 : -Math.PI / 2, carry: fwd ? ('bundle' as const) : null };
	});
	const boom = $derived(Math.abs(t1.z - 52) < 7 || Math.abs(t2.z - 52) < 7 ? 0 : -Math.PI / 2.2);
</script>

<!-- surroundings -->
<T.Mesh geometry={GEO.box} material={M.ground} position={[0, -0.06, 4]} scale={[340, 0.1, 240]} receiveShadow />
<Box p={[MIDC_ROAD[0], -0.02, MIDC_ROAD[1]]} s={[MIDC_ROAD[2], 0.04, MIDC_ROAD[3]]} m={M.road} cast={false} recv />
{#each Array.from({ length: 22 }, (_, i) => -120 + i * 11.5) as x (x)}
	<Box p={[x, 0.02, MIDC_ROAD[1]]} s={[4, 0.02, 0.25]} m={M.mark} cast={false} />
{/each}

<!-- plot + internal roads -->
<Box p={[cx, -0.01, cz]} s={[W, 0.05, D]} m={M.plot} cast={false} recv />
{#each ROADS as [x, z, w, d], i (i)}
	<Box p={[x, 0.03, z]} s={[w, 0.03, d]} m={M.road} cast={false} recv />
{/each}
<InstancedMesh geometry={GEO.box} material={M.mark} limit={dashes.length} range={dashes.length}>
	{#each dashes as [x, z, h], i (i)}
		<Instance position={[x, 0.075, z]} scale={h ? [2.4, 0.02, 0.18] : [0.18, 0.02, 2.4]} />
	{/each}
</InstancedMesh>

<!-- compound wall with the gate opening -->
<Box p={[cx, 0, PLOT.z0]} s={[W, 2.2, 0.3]} m={M.wall} />
<Box p={[PLOT.x0, 0, cz]} s={[0.3, 2.2, D]} m={M.wall} />
<Box p={[PLOT.x1, 0, cz]} s={[0.3, 2.2, D]} m={M.wall} />
<Box p={[(PLOT.x0 + GATE_X - 6) / 2, 0, PLOT.z1]} s={[GATE_X - 6 - PLOT.x0, 2.2, 0.3]} m={M.wall} />
<Box p={[(PLOT.x1 + GATE_X + 6) / 2, 0, PLOT.z1]} s={[PLOT.x1 - GATE_X - 6, 2.2, 0.3]} m={M.wall} />
<Box p={[GATE_X - 6, 0, PLOT.z1]} s={[0.9, 3.2, 0.9]} m={M.body2} />
<Box p={[GATE_X + 6, 0, PLOT.z1]} s={[0.9, 3.2, 0.9]} m={M.body2} />
<T.Group position={[GATE_X - 5.4, 1.1, PLOT.z1 - 0.8]} rotation.z={boom}>
	<Box p={[5.2, 0, 0]} s={[10.4, 0.18, 0.18]} m={M.rose} centre />
</T.Group>

<!-- green belt -->
<InstancedMesh geometry={GEO.cyl8} material={M.trunk} limit={TREES.length} range={TREES.length}>
	{#each TREES as t, i (i)}
		<Instance position={[t.x, 1.1 * t.s, t.z]} scale={[0.35, 2.2 * t.s, 0.35]} />
	{/each}
</InstancedMesh>
<InstancedMesh geometry={GEO.sphere} material={M.tree} limit={TREES.length} range={TREES.length} castShadow>
	{#each TREES as t, i (i)}
		<Instance position={[t.x, 3.4 * t.s, t.z]} scale={[3.6 * t.s, 3.2 * t.s, 3.6 * t.s]} />
	{/each}
</InstancedMesh>

<!-- parking -->
<Box p={[(PARKING.x0 + PARKING.x1) / 2, 0.04, (PARKING.z0 + PARKING.z1) / 2]} s={[PARKING.x1 - PARKING.x0, 0.02, PARKING.z1 - PARKING.z0]} m={M.road} cast={false} />
<InstancedMesh geometry={GEO.box} material={M.truck} limit={CARS.length * 2} range={CARS.length * 2} castShadow>
	{#each CARS as c, i (i)}
		<Instance position={[c.x, 0.55, c.z]} scale={[1.8, 0.8, 4.2]} color={CAR_TINT[c.c]} />
		<Instance position={[c.x, 1.2, c.z + 0.2]} scale={[1.6, 0.6, 2.2]} color={CAR_TINT[c.c]} />
	{/each}
</InstancedMesh>

<!-- traffic -->
<T.Group position={[t1.x, 0, t1.z]} rotation.y={t1.yaw}>
	<Truck {M} load="ingots" />
</T.Group>
<T.Group position={[t2.x, 0, t2.z]} rotation.y={t2.yaw}>
	<Truck {M} load="container" tint={1} />
</T.Group>
<T.Group position={[fl.x, 0.05, FORKLIFT_RUN[0][1]]} rotation.y={fl.yaw}>
	<Forklift {M} carry={fl.carry} />
</T.Group>
