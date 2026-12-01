<script lang="ts">
	import { ws } from '$lib/stores/workspace.svelte';
	import { PLOT, ROADS } from './site';
	import { zoneStatus } from './kit';
	interface Props {
		overlay: string;
		dark?: boolean;
		onselect: (code: string) => void;
	}
	let { overlay, dark = true, onselect }: Props = $props();
	let hovered = $state<string | null>(null);
	// Site plan 176 × 104 m → SVG units ×5
	const K = 5;
	const X = (x: number) => (x - PLOT.x0) * K;
	const Z = (z: number) => (z - PLOT.z0) * K;
	const VW = (PLOT.x1 - PLOT.x0) * K;
	const VH = (PLOT.z1 - PLOT.z0) * K;
	function val(z: (typeof ws.zones)[number]): string {
		if (overlay === 'workers') return `${z.active_workers}/${z.shift_target_workers} on shift`;
		if (overlay === 'status') return z.assets?.length ? `${z.assets.filter((a) => a.state === 'run').length}/${z.assets.length} running` : '';
		if (overlay === 'energy') return `${Math.round(z.live_power_kw)} kW`;
		return `${ws.batches.filter((b) => b.zone_code === z.code && b.stage !== 'scheduled' && b.stage !== 'shipped').length} batches`;
	}
</script>

<svg viewBox="0 0 {VW} {VH}" class="map" class:dark role="img" aria-label="2D site plan of the plant">
	<defs>
		<pattern id="bp" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="currentColor" stroke-opacity=".07" /></pattern>
		<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-opacity=".12" /></pattern>
	</defs>
	<rect width={VW} height={VH} fill="url(#bp)" stroke="currentColor" stroke-opacity=".35" />
	{#each ROADS as [x, z, w, d], i (i)}
		<rect x={X(x - w / 2)} y={Z(z - d / 2)} width={w * K} height={d * K} class="road" />
	{/each}
	{#each ws.zones as z (z.id)}
		{@const x = X(z.pos[0] - z.size[0] / 2)}
		{@const y = Z(z.pos[2] - z.size[2] / 2)}
		{@const w = z.size[0] * K}
		{@const h = z.size[2] * K}
		{@const st = zoneStatus(z)}
		<g
			class="zone {st}"
			class:hot={hovered === z.code || ws.selectedZone === z.code}
			role="button"
			tabindex="0"
			aria-label={z.name}
			onpointerenter={() => (hovered = z.code)}
			onpointerleave={() => (hovered = null)}
			onclick={() => onselect(z.code)}
			onkeydown={(e) => e.key === 'Enter' && onselect(z.code)}
		>
			<rect {x} {y} width={w} height={h} rx="2" />
			<rect {x} {y} width={w} height={h} fill="url(#hatch)" class="h" />
			<text x={x + 6} y={y + 14} class="code">{z.code}</text>
			{#if z.size[0] >= 20}<text x={x + 6} y={y + 27} class="name">{z.name}</text>{/if}
			{#if overlay !== 'clean' && h >= 40}
				<text x={x + 6} y={y + h - 8} class="val">{val(z)}</text>
			{/if}
		</g>
	{/each}
</svg>

<style>
	.map {
		width: 100%;
		height: 100%;
		color: var(--ink-primary);
		background: var(--surface-canvas);
		padding: 54px 20px 40px;
	}
	.map.dark {
		color: #dfe7e3;
		background: var(--obsidian);
	}
	.road {
		fill: currentColor;
		fill-opacity: 0.06;
	}
	.zone {
		cursor: pointer;
		outline: none;
	}
	.zone rect:first-child {
		fill: currentColor;
		fill-opacity: 0.04;
		stroke: currentColor;
		stroke-opacity: 0.35;
		transition: all 250ms;
	}
	.zone.attention rect:first-child {
		stroke: #9b82c9;
		stroke-opacity: 0.9;
	}
	.zone.alert rect:first-child {
		stroke: #e0607e;
		stroke-opacity: 1;
		stroke-width: 1.5;
	}
	.zone.hot rect:first-child,
	.zone:focus-visible rect:first-child {
		stroke: #91b5e3;
		stroke-opacity: 1;
		stroke-width: 1.5;
		fill: #91b5e3;
		fill-opacity: 0.1;
	}
	.code {
		font-family: var(--font-mono);
		font-size: 9px;
		fill: #91b5e3;
		letter-spacing: 0.06em;
	}
	.name {
		font-size: 9.5px;
		fill: currentColor;
		fill-opacity: 0.8;
	}
	.val {
		font-family: var(--font-mono);
		font-size: 9.5px;
		fill: currentColor;
	}
</style>
