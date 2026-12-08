<script lang="ts">
	import { ZONES, PLOT, HALL, MEZZ, area, centre, size, type ZoneDef } from '$lib/flakt/plant';
	import { plant } from '$lib/flakt/store.svelte';
	import type { Overlay } from './Scene.svelte';

	/** Orthographic plan in plaque orientation (no north arrow on the source drawing). */
	let { overlay = 'status', selected = null, onselect }: { overlay?: Overlay; selected?: string | null; onselect: (id: string) => void } = $props();

	const VB = { x: -88, y: -57, w: 172, h: 136 };
	// Mezzanine rooms and the aisle are drawn separately; everything else is a ground-floor cell.
	const SKIP = new Set(['mezz', 'aisle', 'expo', 'rmstore', 'upper']);
	const zones = ZONES.filter((z) => !SKIP.has(z.id));
	const byId = (id: string) => ZONES.find((z) => z.id === id)!;
	const expo = byId('expo');
	const aisle = byId('aisle');
	const mezzRooms = ZONES.filter((z) => z.level && z.id !== 'mezz');
	/** Mezzanine inset, like the plaque's separate revision-cloud drawing: deck rotated 90°, 1:1 scale. */
	const INSET = { x: -20, y: 53 };
	const ix = (zz: number) => INSET.x + (zz - MEZZ[1]);
	const iy = (xx: number) => INSET.y + (xx - MEZZ[0]);
	const arrows = Array.from({ length: 11 }, (_, i) => -30 + i * 9).filter((x) => x < -6 || x > 30);
	const key = (id: string) => (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onselect(id));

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
	{#each zones as z (z.id)}
		{@const [cx, cz] = centre(z.rect)}
		{@const [w, h] = size(z.rect)}
		<g class="zone" class:sel={selected === z.id} class:dashed={z.source !== 'verbatim'} role="button" tabindex="0" aria-label={z.name} onclick={() => onselect(z.id)} onkeydown={key(z.id)}>
			<rect x={z.rect[0]} y={z.rect[1]} width={w} height={h} rx="0.6" fill={z.kind === 'lawn' ? 'url(#hatch)' : fill(z)} />
			{#if z.id !== 'office'}
				<text x={cx} y={cz - (h > 8 ? 0.8 : 0)} style="font-size:{fs(z)}px" class="zt">{z.code}</text>
				{#if h > 8 && w > 9}<text x={cx} y={cz + 1.6} class="zs">{area(z.rect).toLocaleString('en-IN')} m²</text>{/if}
			{:else}
				<text x={cx} y={z.rect[1] + 6} style="font-size:1.6px" class="zt">OFF</text>
				<text x={cx} y={z.rect[1] + 8} class="zs">750 m² · 3 floors</text>
			{/if}
		</g>
	{/each}

	<!-- EXPO Center inside the office block -->
	<g class="zone" class:sel={selected === 'expo'} role="button" tabindex="0" aria-label={expo.name} onclick={() => onselect('expo')} onkeydown={key('expo')}>
		<rect x={expo.rect[0]} y={expo.rect[1]} width={size(expo.rect)[0]} height={size(expo.rect)[1]} rx="0.6" fill={fill(expo)} />
		<text x={centre(expo.rect)[0]} y={centre(expo.rect)[1]} style="font-size:1.6px" class="zt">EXPO</text>
	</g>

	<!-- blue-epoxy main aisle (selectable: the forklift fleet is tracked here) -->
	<g class="zone aisle-z" class:sel={selected === 'aisle'} role="button" tabindex="0" aria-label={aisle.name} onclick={() => onselect('aisle')} onkeydown={key('aisle')}>
		<rect x={aisle.rect[0]} y={aisle.rect[1]} width={size(aisle.rect)[0]} height={size(aisle.rect)[1]} class="aisle" />
		{#each arrows as x (x)}<path d="M{x} -8.6 l1.6 1.1 -1.6 1.1" class="arrow" />{/each}
		<text x={12} y={-6.9} class="aisletxt">BLUE-EPOXIED MAIN AISLE · MATERIAL FLOW</text>
	</g>

	<!-- mezzanine footprint over the hall -->
	<rect x={MEZZ[0]} y={MEZZ[1]} width={MEZZ[2] - MEZZ[0]} height={MEZZ[3] - MEZZ[1]} class="mezz" class:sel={selected === 'mezz'} />
	<path d="M{(MEZZ[0] + MEZZ[2]) / 2} {MEZZ[3]} V{INSET.y - 4.5} H{INSET.x - 1}" class="leader" />

	<!-- mezzanine inset (+5.5 m): RM Store and the upper enclosures, selectable -->
	<g class="inset">
		<rect x={INSET.x - 2} y={INSET.y - 4} width={MEZZ[3] - MEZZ[1] + 4} height={MEZZ[2] - MEZZ[0] + 6} rx="2.4" class="cloud" />
		<g class="zone" class:sel={selected === 'mezz'} role="button" tabindex="0" aria-label="Mezzanine (steel extension)" onclick={() => onselect('mezz')} onkeydown={key('mezz')}>
			<text x={INSET.x} y={INSET.y - 1.3} class="mezztxt">MEZZANINE +5.5 m · STEEL EXT. ~8xx m²</text>
		</g>
		{#each mezzRooms as z (z.id)}
			{@const x0 = ix(z.rect[1])}
			{@const y0 = iy(z.rect[0])}
			{@const w = z.rect[3] - z.rect[1]}
			{@const h = z.rect[2] - z.rect[0]}
			<g class="zone upper" class:sel={selected === z.id} role="button" tabindex="0" aria-label={z.name} onclick={() => onselect(z.id)} onkeydown={key(z.id)}>
				<rect x={x0} y={y0} width={w} height={h} rx="0.6" fill={fill(z)} />
				<text x={x0 + w / 2} y={y0 + h / 2 - 0.8} style="font-size:1.8px" class="zt">{z.code}</text>
				<text x={x0 + w / 2} y={y0 + h / 2 + 1.6} class="zs">{z.name.replace(' (mezzanine)', '')}</text>
			</g>
		{/each}
	</g>

	<!-- title block, clear of the plot boundary -->
	<g transform="translate(-86 -55)">
		<rect width="36" height="8.6" class="tb" />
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
	.mezz.sel {
		stroke-width: 0.7;
	}
	.leader {
		fill: none;
		stroke: var(--violet);
		stroke-width: 0.25;
		stroke-dasharray: 0.8 0.6;
	}
	.cloud {
		fill: color-mix(in srgb, var(--violet-soft) 60%, transparent);
		stroke: var(--violet);
		stroke-width: 0.35;
		stroke-dasharray: 1.2 0.7;
	}
	.inset .zone rect {
		stroke: var(--violet);
	}
	.aisle-z .aisle {
		stroke: none;
	}
	.aisle-z.sel .aisle,
	.aisle-z:hover .aisle {
		stroke: var(--text);
		stroke-width: 0.5;
	}
	.mezztxt {
		font: 700 1.3px var(--font-sans);
		fill: var(--violet);
		letter-spacing: 0.1px;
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
