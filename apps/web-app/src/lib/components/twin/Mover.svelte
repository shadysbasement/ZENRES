<script lang="ts">
	import { T } from '@threlte/core';
	import type { Snippet } from 'svelte';
	import { clock } from './kit.svelte';

	/**
	 * Moves its children along a polyline at constant speed. `closed` loops back to the first
	 * point; otherwise the mover reappears at the start (used for traffic that leaves the scene).
	 * Local +x of the children is treated as "forward".
	 */
	let { path, speed = 4, closed = true, offset = 0, running = true, children }: { path: [number, number][]; speed?: number; closed?: boolean; offset?: number; running?: boolean; children: Snippet } = $props();

	const pts = $derived(closed ? [...path, path[0]] : path);
	const segs = $derived(
		pts.slice(1).map((p, i) => {
			const a = pts[i];
			const len = Math.hypot(p[0] - a[0], p[1] - a[1]);
			return { a, b: p, len };
		})
	);
	const total = $derived(segs.reduce((s, x) => s + x.len, 0));
	const pose = $derived.by(() => {
		let d = (((running ? clock.t : 0) * speed + offset * total) % total + total) % total;
		for (const s of segs) {
			if (d <= s.len) {
				const k = s.len ? d / s.len : 0;
				return { x: s.a[0] + (s.b[0] - s.a[0]) * k, z: s.a[1] + (s.b[1] - s.a[1]) * k, h: Math.atan2(-(s.b[1] - s.a[1]), s.b[0] - s.a[0]) };
			}
			d -= s.len;
		}
		return { x: pts[0][0], z: pts[0][1], h: 0 };
	});
</script>

<T.Group position={[pose.x, 0, pose.z]} rotation.y={pose.h}>{@render children()}</T.Group>
