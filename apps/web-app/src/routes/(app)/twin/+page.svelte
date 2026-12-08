<script lang="ts">
	import Twin from '$lib/components/twin/Twin.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import { ZONES, area } from '$lib/flakt/plant';
	import { plant } from '$lib/flakt/store.svelte';
	import { ORG } from '$lib/flakt/data';
	import { num } from '$lib/format';
	import { goto } from '$app/navigation';

	function openZone(id: string) {
		goto(`/twin?zone=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	const SRC = { verbatim: ['Plaque', 'pill-accent'], video: ['Video', 'pill-cyan'], inferred: ['Inferred', 'pill-warn'] } as const;
	const listed = ZONES.filter((z) => !['aisle', 'lawn', 'parking'].includes(z.id));
	let filter = $state<'all' | 'verbatim' | 'video' | 'inferred'>('all');
	const rows = $derived(listed.filter((z) => filter === 'all' || z.source === filter));
</script>

<PageHeader title="Digital twin · Plot 87" sub="A 1:1-scaled model of Unit 1 built from the mounted PLANT LAYOUT plaque and the 2022 factory tour. Machines, sensors, crews and orders update live; click any cell to inspect it or change a machine's state.">
	<span class="pill pill-outline">Plot {num(ORG.plotM2)} m²</span>
	<span class="pill pill-outline">Shop floor {num(ORG.shopFloorM2)} m²</span>
	<span class="pill pill-outline">Office {ORG.officeM2} m²</span>
	<span class="pill pill-outline">Mezzanine {ORG.mezzM2} m²</span>
</PageHeader>

<Twin />

<div class="split" style="margin-top:16px">
	<div class="panel flush">
		<div class="panel-head pad">
			<div><h3>Zone register</h3><p>Every modelled area, its size and how we know it is there</p></div>
			<div class="tabs" role="group" aria-label="Filter by source">
				{#each [['all', 'All'], ['verbatim', 'Plaque'], ['video', 'Video'], ['inferred', 'Inferred']] as [id, l] (id)}
					<button aria-pressed={filter === id} onclick={() => (filter = id as typeof filter)}>{l}</button>
				{/each}
			</div>
		</div>
		<div class="table-wrap">
			<table class="table">
				<thead><tr><th>Code</th><th>Zone</th><th class="r">Area</th><th>Source</th><th>Status</th><th class="r">kW</th><th class="r">Crew</th></tr></thead>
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
		<div class="panel-head"><div><h3>How faithful is this model?</h3><p>Fidelity notes from the facility research dossier</p></div></div>
		<ul class="notes">
			<li><b>Exact from the plaque:</b> plot 10,000 m², shop floor 4,847 m², office 750 m²; AHU Asly Cells 1–6 on the top row, Fiber & Laminate Room and Panel Cells 1–3 in the middle row, CCU Cell, Lab for CCU and Coil Mfg. Cell on the bottom row; the blue-epoxied main aisle with flow arrows; perimeter driveway with 3.5 m and 2.5 m gates.</li>
			<li><b>Blurred on the plaque:</b> built-up area (~5,1xx m²) and the mezzanine steel extension (~8xx m²) — modelled at 864 m².</li>
			<li><b>From the tour video:</b> Amada AE 2510 NT turret punch, EHP 110 press brakes, BAV three-roll bending, AHRI fin press, P-M/19 hairpin bender, water-immersion leak tank with chain hoist, overhead bridge crane, outdoor AMCA fan-test rig, labelled kanban racking (E1a7).</li>
			<li><b>Inferred:</b> the utility yard and dispatch yard placement — needed to run the plant but not on any public drawing.</li>
			<li><b>Orientation:</b> the plaque has no north arrow, so the model keeps the plaque's top/bottom orientation.</li>
		</ul>
		<p class="fine">Share the CAD/DWG layout and every zone, label and camera view re-flows to the exact drawing.</p>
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
