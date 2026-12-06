<script lang="ts">
	/**
	 * Dot-matrix map of India with shipment lanes from Greater Noida — an abstract, low-detail
	 * silhouette (≈40-vertex outline), good for orientation, not for measurement.
	 */
	interface Lane {
		id: string;
		city: string;
		at: [number, number];
		status: string;
		label?: string;
	}
	let { lanes = [], highlight = null, height = 300, compact = false }: { lanes?: Lane[]; highlight?: string | null; height?: number; compact?: boolean } = $props();

	const OUTLINE: [number, number][] = [
		[68.2, 23.7], [70.0, 20.9], [72.8, 19.0], [73.7, 15.6], [74.9, 12.8], [76.3, 9.5], [77.5, 8.1], [78.2, 8.9], [79.9, 10.3], [80.3, 13.0],
		[80.1, 15.9], [82.3, 16.6], [84.8, 19.3], [86.9, 20.8], [88.6, 21.6], [89.0, 22.3], [88.4, 24.2], [89.8, 25.6], [92.1, 24.6], [92.3, 23.0],
		[93.4, 23.6], [94.4, 25.5], [95.4, 26.8], [97.0, 28.0], [95.5, 29.0], [93.0, 28.0], [91.6, 27.8], [88.8, 27.4], [88.0, 26.5], [85.0, 27.0],
		[81.0, 28.8], [80.2, 30.4], [79.0, 31.2], [78.7, 32.8], [79.4, 34.3], [77.8, 35.6], [75.8, 35.9], [74.0, 34.8], [73.8, 33.2], [74.6, 32.0],
		[74.5, 30.6], [73.4, 29.9], [71.0, 27.8], [70.0, 26.9], [69.5, 25.0]
	];
	const BOX = { lon0: 67.5, lon1: 97.5, lat0: 7.5, lat1: 36.5 };
	const W = 300;
	const H = 300;
	const px = (lon: number) => ((lon - BOX.lon0) / (BOX.lon1 - BOX.lon0)) * W;
	const py = (lat: number) => ((BOX.lat1 - lat) / (BOX.lat1 - BOX.lat0)) * H;
	const inside = (x: number, y: number) => {
		let c = false;
		for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
			const [xi, yi] = OUTLINE[i];
			const [xj, yj] = OUTLINE[j];
			if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
		}
		return c;
	};
	const STEP = 0.62;
	const dots: [number, number][] = [];
	for (let lat = BOX.lat0; lat <= BOX.lat1; lat += STEP) for (let lon = BOX.lon0; lon <= BOX.lon1; lon += STEP) if (inside(lon, lat)) dots.push([lon, lat]);
	const HOME: [number, number] = [28.47, 77.53];
	const near = (a: [number, number], lon: number, lat: number, r: number) => Math.hypot(a[1] - lon, a[0] - lat) < r;
	const home = [px(HOME[1]), py(HOME[0])];
	const arc = (to: [number, number]) => {
		const [x, y] = [px(to[1]), py(to[0])];
		const mx = (home[0] + x) / 2 - (y - home[1]) * 0.28;
		const my = (home[1] + y) / 2 + (x - home[0]) * 0.28;
		return { d: `M${home[0]} ${home[1]} Q${mx} ${my} ${x} ${y}`, x, y, mx: (home[0] + 2 * mx + x) / 4, my: (home[1] + 2 * my + y) / 4 };
	};
	const far = $derived(lanes.filter((l) => Math.hypot(l.at[0] - HOME[0], l.at[1] - HOME[1]) > 1.2));
</script>

<svg viewBox="-6 -6 {W + 12} {H + 12}" style="height:{height}px" class="map" class:compact role="img" aria-label="Shipment lanes from Greater Noida">
	{#each dots as [lon, lat] (lon + ':' + lat)}
		{@const hot = near(HOME, lon, lat, 2.1)}
		{@const dest = far.some((l) => near(l.at, lon, lat, 1.5))}
		<circle cx={px(lon)} cy={py(lat)} r={hot || dest ? 3.1 : 2.2} class="d" class:hot class:dest={dest && !hot} />
	{/each}
	{#each far as l (l.id)}
		{@const a = arc(l.at)}
		<path d={a.d} class="lane {l.status}" class:hl={highlight === l.city} />
		<circle cx={a.x} cy={a.y} r="6" class="pin dest-pin" class:hl={highlight === l.city} />
		{#if !compact}<text x={a.x + 10} y={a.y + 4} class="lbl">{l.city}</text>{/if}
		{#if l.label}
			<g transform="translate({a.mx} {a.my})">
				<rect x="-30" y="-11" width="60" height="22" rx="11" class="tag" />
				<text x="0" y="4" class="tagt">{l.label}</text>
			</g>
		{/if}
	{/each}
	<circle cx={home[0]} cy={home[1]} r="13" class="halo" />
	<circle cx={home[0]} cy={home[1]} r="7" class="pin home" />
	{#if !compact}<text x={home[0] + 12} y={home[1] - 10} class="lbl strong">Greater Noida</text>{/if}
</svg>

<style>
	.map {
		width: 100%;
		display: block;
		overflow: visible;
	}
	.d {
		fill: var(--text);
		opacity: 0.12;
		transition: opacity 200ms;
	}
	.d.hot {
		fill: var(--lemon);
		opacity: 1;
	}
	.d.dest {
		fill: var(--peach);
		opacity: 0.95;
	}
	.lane {
		fill: none;
		stroke: var(--text);
		stroke-width: 1.6;
		stroke-dasharray: 4 5;
		opacity: 0.6;
	}
	.lane.in_transit,
	.lane.loading {
		animation: flow 1.4s linear infinite;
		opacity: 0.9;
	}
	.lane.hl {
		stroke-width: 2.6;
		opacity: 1;
	}
	@keyframes flow {
		to {
			stroke-dashoffset: -18;
		}
	}
	.pin {
		stroke: var(--text);
		stroke-width: 2;
	}
	.home {
		fill: var(--lemon);
	}
	.halo {
		fill: var(--lemon);
		opacity: 0.35;
		animation: halo 2.4s ease-out infinite;
		transform-origin: center;
		transform-box: fill-box;
	}
	@keyframes halo {
		70% {
			opacity: 0;
			transform: scale(2.2);
		}
		100% {
			opacity: 0;
		}
	}
	.dest-pin {
		fill: var(--peach);
	}
	.dest-pin.hl {
		fill: var(--lemon);
	}
	.lbl {
		font: 500 11px var(--font-sans);
		fill: var(--text-2);
	}
	.lbl.strong {
		font-weight: 650;
		fill: var(--text);
	}
	.tag {
		fill: var(--peach);
	}
	.tagt {
		font: 600 10.5px var(--font-sans);
		fill: var(--ink);
		text-anchor: middle;
	}
	@media (prefers-reduced-motion: reduce) {
		.halo,
		.lane {
			animation: none;
		}
	}
</style>
