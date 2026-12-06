<script lang="ts">
	import { ZONES, PLOT, HALL, MEZZ, OFFICE, area, centre, size, type ZoneDef } from '$lib/flakt/plant';
	import { plant } from '$lib/flakt/store.svelte';
	import type { Overlay } from './Scene.svelte';

	/** Orthographic plan in plaque orientation (no north arrow on the source drawing). */
	let { overlay = 'status', selected = null, onselect }: { overlay?: Overlay; selected?: string | null; onselect: (id: string) => void } = $props();

	const VB = { x: -88, y: -44, w: 168, h: 92 };
	const SKIP = new Set(['mezz', 'aisle', 'expo', 'rmstore', 'upper']);
	const zones = ZONES.filter((z) => !SKIP.has(z.id));

	function fill(z: ZoneDef): string {
		if (overlay === 'status') {
			const s = plant.zoneStatus(z.id);
			return s === 'alert' ? 'var(--alert-soft)' : s === 'attention' ? 'var(--violet-soft)' : 'var(--surface)';
		}
		if (overlay === 'energy') {
			const kw = plant.zoneKw(z.id);
			return kw > 25 ? 'var(--alert-soft)' : kw > 12 ? 'var(--warn-soft)' : kw > 0 ? 'var(--cyan-soft)' : 'var(--surface)';
		}
		if (overlay === 'wip') return plant.zoneWork(z.id).length ? 'var(--accent-soft)' : 'var(--surface)';
		if (overlay === 'people') {
			const s = plant.staffing[z.id];
			return !s ? 'var(--surface)' : s[0] < s[1] * 0.85 ? 'var(--warn-soft)' : 'var(--ok-soft)';
		}
		if (overlay === 'source') return z.source === 'verbatim' ? 'var(--accent-soft)' : z.source === 'video' ? 'var(--cyan-soft)' : 'var(--warn-soft)';
		return 'var(--surface)';
	}
	const fs = (z: ZoneDef) => Math.max(1.1, Math.min(2, size(z.rect)[0] / 9));
</script>

<svg viewBox="{VB.x} {VB.y} {VB.w} {VB.h}" class="plan" role="img" aria-label="Plant layout plan, Plot 87">
	<defs>
		<pattern id="hatch" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
			<line x1="0" y1="0" x2="0" y2="2" class="hatch" />
		</pattern>
		<pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
			<path d="M10 0H0V10" class="gridline" />
		</pattern>
	</defs>
	<rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} fill="url(#grid)" />
	<rect x={-84} y={VB.y} width={12} height={VB.h} class="road" />
	<rect x={-84} y={37} width={160} height={9} class="road" />
	<text x={-78} y={0} class="roadtxt" transform="rotate(-90 -78 0)">FRONT ROAD</text>

	<!-- plot boundary (red, as on the plaque) -->
	<rect x={PLOT[0]} y={PLOT[1]} width={PLOT[2] - PLOT[0]} height={PLOT[3] - PLOT[1]} class="plot" />
	<rect x={HALL[0]} y={HALL[1]} width={HALL[2] - HALL[0]} height={HALL[3] - HALL[1]} class="hall" />
	<rect x={OFFICE[0]} y={OFFICE[1]} width={OFFICE[2] - OFFICE[0]} height={OFFICE[3] - OFFICE[1]} class="office" />
	<rect x={-37} y={-10} width={99} height={5} class="aisle" />
	{#each Array.from({ length: 11 }, (_, i) => -30 + i * 9) as x (x)}<path d="M{x} -8.6 l1.6 1.1 -1.6 1.1" class="arrow" />{/each}
	<text x={12} y={-6.9} class="aisletxt">BLUE-EPOXIED MAIN AISLE · MATERIAL FLOW</text>

	{#each zones as z (z.id)}
		{@const [cx, cz] = centre(z.rect)}
		{@const [w, h] = size(z.rect)}
		<g class="zone" class:sel={selected === z.id} class:dashed={z.source !== 'verbatim'} class:upper={(z.level ?? 0) > 0} role="button" tabindex="0" aria-label={z.name} onclick={() => onselect(z.id)} onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && onselect(z.id)}>
			<rect x={z.rect[0]} y={z.rect[1]} width={w} height={h} rx="0.6" fill={z.kind === 'lawn' ? 'url(#hatch)' : fill(z)} />
			<text x={cx} y={cz - (h > 8 ? 0.8 : 0)} style="font-size:{fs(z)}px" class="zt">{z.code}</text>
			{#if h > 8 && w > 9}<text x={cx} y={cz + 1.6} class="zs">{area(z.rect).toLocaleString('en-IN')} m²</text>{/if}
		</g>
	{/each}
	<rect x={MEZZ[0]} y={MEZZ[1]} width={MEZZ[2] - MEZZ[0]} height={MEZZ[3] - MEZZ[1]} class="mezz" />
	<text x={(MEZZ[0] + MEZZ[2]) / 2} y={MEZZ[3] + 2.4} class="mezztxt">MEZZANINE (STEEL EXT.) ~8xx m²</text>

	<!-- title block -->
	<g transform="translate(-86 -42)">
		<rect width="34" height="8.6" class="tb" />
		<text x="1.4" y="2.6" class="tbh">PLANT LAYOUT · PLOT 87</text>
		<text x="1.4" y="4.7" class="tbt">Plot 10,000 m² · Shop floor 4,847 m²</text>
		<text x="1.4" y="6.6" class="tbt">Office 750 m² · Built-up ~5,1xx m²</text>
	</g>
</svg>

<style>
	.plan {
		width: 100%;
		height: 100%;
		display: block;
		background: var(--surface-2);
	}
	.gridline {
		fill: none;
		stroke: var(--border);
		stroke-width: 0.08;
	}
	.hatch {
		stroke: var(--ok);
		stroke-width: 0.35;
		opacity: 0.55;
	}
	.road {
		fill: var(--surface-3);
	}
	.roadtxt {
		font: 600 1.6px var(--font-mono);
		fill: var(--faint);
		text-anchor: middle;
		letter-spacing: 0.3px;
	}
	.plot {
		fill: color-mix(in srgb, var(--surface) 70%, transparent);
		stroke: var(--alert);
		stroke-width: 0.45;
	}
	.hall {
		fill: var(--surface-3);
		stroke: var(--text);
		stroke-width: 0.55;
	}
	.office {
		fill: var(--accent-soft);
		stroke: var(--accent);
		stroke-width: 0.35;
	}
	.aisle {
		fill: var(--accent);
		opacity: 0.85;
	}
	.arrow {
		fill: none;
		stroke: #fff;
		stroke-width: 0.35;
	}
	.aisletxt {
		font: 700 1.15px var(--font-sans);
		fill: #fff;
		text-anchor: middle;
		letter-spacing: 0.15px;
	}
	.zone {
		cursor: pointer;
		outline: none;
	}
	.zone rect {
		stroke: var(--border-strong);
		stroke-width: 0.25;
		transition: stroke 150ms, stroke-width 150ms;
	}
	.zone.dashed rect {
		stroke-dasharray: 0.9 0.6;
	}
	.zone.upper rect {
		fill-opacity: 0.7;
	}
	.zone:hover rect,
	.zone:focus-visible rect {
		stroke: var(--accent);
		stroke-width: 0.4;
	}
	.zone.sel rect {
		stroke: var(--accent);
		stroke-width: 0.6;
	}
	.zt {
		font-family: var(--font-mono);
		font-weight: 600;
		fill: var(--text);
		text-anchor: middle;
		dominant-baseline: middle;
		pointer-events: none;
	}
	.zs {
		font: 500 1px var(--font-sans);
		fill: var(--muted);
		text-anchor: middle;
		pointer-events: none;
	}
	.mezz {
		fill: none;
		stroke: var(--violet);
		stroke-width: 0.35;
		stroke-dasharray: 1.2 0.7;
		pointer-events: none;
	}
	.mezztxt {
		font: 700 1px var(--font-mono);
		fill: var(--violet);
		text-anchor: middle;
	}
	.tb {
		fill: var(--surface);
		stroke: var(--text);
		stroke-width: 0.2;
	}
	.tbh {
		font: 700 1.5px var(--font-sans);
		fill: var(--text);
	}
	.tbt {
		font: 500 1.15px var(--font-sans);
		fill: var(--muted);
	}
</style>
