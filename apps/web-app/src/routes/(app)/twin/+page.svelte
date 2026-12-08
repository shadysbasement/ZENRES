<script lang="ts">
	import Twin from '$lib/components/twin/Twin.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import { ZONES, area } from '$lib/demo/plant';
	import { plant } from '$lib/demo/store.svelte';
	import { ORG } from '$lib/demo/data';
	import { num } from '$lib/format';
	import { goto } from '$app/navigation';

	function openZone(id: string) {
		goto(`/twin?zone=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	const SRC = { verbatim: ['Sample layout', 'pill-accent'], video: ['Sample workflow', 'pill-cyan'], inferred: ['Illustrative', 'pill-warn'] } as const;
	const listed = ZONES.filter((z) => !['aisle', 'lawn', 'parking'].includes(z.id));
	let filter = $state<'all' | 'verbatim' | 'video' | 'inferred'>('all');
	const rows = $derived(listed.filter((z) => filter === 'all' || z.source === filter));
</script>

<PageHeader title="Sample digital twin · Kaveri Park" sub="An illustrative 3D factory model with simulated machines, sensors, crews and orders. Click a cell to inspect the sample state or try a machine control.">
	<span class="pill pill-outline">Plot {num(ORG.plotM2)} m²</span>
	<span class="pill pill-outline">Shop floor {num(ORG.shopFloorM2)} m²</span>
	<span class="pill pill-outline">Office {ORG.officeM2} m²</span>
	<span class="pill pill-outline">Mezzanine {ORG.mezzM2} m²</span>
</PageHeader>

<Twin />

<div class="split" style="margin-top:16px">
	<div class="panel flush">
		<div class="panel-head pad">
			<div><h3>Zone register</h3><p>Illustrative areas and sample dimensions</p></div>
			<div class="tabs" role="group" aria-label="Filter by source">
				{#each [['all', 'All'], ['verbatim', 'Layout'], ['video', 'Workflow'], ['inferred', 'Illustrative']] as [id, l] (id)}
					<button aria-pressed={filter === id} onclick={() => (filter = id as typeof filter)}>{l}</button>
				{/each}
			</div>
		</div>
		<div class="table-wrap">
			<table class="table">
				<thead><tr><th>Code</th><th>Zone</th><th class="r">Area</th><th>Example type</th><th>Sample status</th><th class="r">kW</th><th class="r">Crew</th></tr></thead>
				<tbody>
					{#each rows as z (z.id)}
						{@const s = plant.zoneStatus(z.id)}
						{@const crew = plant.staffing[z.id]}
						<tr class="clickable" class:sel={plant.selectedZone === z.id} onclick={() => openZone(z.id)}>
							<td class="mono">{z.code}</td>
							<td><strong>{z.name}</strong>{#if z.level}<span class="fine"> · +{z.level} m</span>{/if}</td>
							<td class="r num">{num(area(z.rect))} m²</td>
							<td><span class="pill {SRC[z.source][1]}">{SRC[z.source][0]}</span></td>
							<td><span class="pill {s === 'alert' ? 'pill-alert' : s === 'attention' ? 'pill-violet' : 'pill-ok'}"><span class="dot"></span>{s === 'alert' ? 'Alert' : s === 'attention' ? 'Attention' : 'Normal'}</span></td>
							<td class="r num">{Math.round(plant.zoneKw(z.id)) || '—'}</td>
							<td class="r num">{crew ? `${crew[0]}/${crew[1]}` : '—'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>About this sample model</h3><p>Illustrative geometry and workflows</p></div></div>
		<ul class="notes">
			<li><b>Sample layout:</b> AHU cells, a close-control unit cell, panel and coil areas, stores, office, and a loading yard are arranged to demonstrate navigation.</li>
			<li><b>Example equipment:</b> punch, press brakes, coil forming and leak-test stations, fan test rig, and overhead crane illustrate common industry workflows.</li>
			<li><b>Illustrative placement:</b> the utility and dispatch yards, zone dimensions, labels, and camera views are sample data.</li>
		</ul>
		<p class="fine">Inspired by public industry workflows; no endorsement implied.</p>
	</div>
</div>

<style>
	.pad {
		padding: 18px 20px 0;
	}
	.notes {
		margin: 0;
		padding-left: 18px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-size: 12.5px;
		line-height: 1.55;
		color: var(--text-2);
		margin-bottom: 12px;
	}
	tr.sel td {
		background: var(--surface-2);
	}
	tr.sel td:first-child {
		box-shadow: inset 3px 0 0 var(--lemon);
	}
	.notes b {
		color: var(--text);
	}
</style>
