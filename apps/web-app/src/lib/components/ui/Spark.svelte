<script lang="ts">
	/** Tiny inline SVG sparkline — cheap enough to render dozens live. */
	let { values, tone = 'accent', height = 24, fill = true }: { values: number[]; tone?: string; height?: number; fill?: boolean } = $props();
	const w = 100;
	const pts = $derived.by(() => {
		const v = values.filter((x) => Number.isFinite(x));
		if (v.length < 2) return '';
		const lo = Math.min(...v), hi = Math.max(...v);
		const span = hi - lo || 1;
		return v.map((x, i) => `${((i / (v.length - 1)) * w).toFixed(1)},${(height - 2 - ((x - lo) / span) * (height - 4)).toFixed(1)}`).join(' ');
	});
</script>

<svg viewBox="0 0 {w} {height}" preserveAspectRatio="none" width="100%" {height} class="spark {tone}" aria-hidden="true">
	{#if pts}
		{#if fill}<polygon points="0,{height} {pts} {w},{height}" class="area" />{/if}
		<polyline points={pts} class="line" vector-effect="non-scaling-stroke" />
	{/if}
</svg>

<style>
	.spark { display: block; overflow: visible; --c: var(--text); }
	.ink { --c: var(--text); }
	.accent { --c: var(--text); }
	.ok { --c: var(--ok); }
	.warn { --c: var(--peach); }
	.alert { --c: var(--alert); }
	.cyan { --c: var(--blue); }
	.violet { --c: var(--violet); }
	.line { fill: none; stroke: var(--c); stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; }
	.area { fill: var(--c); opacity: 0.08; }
</style>
