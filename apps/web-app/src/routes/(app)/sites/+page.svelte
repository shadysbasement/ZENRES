<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import Twin from '$lib/components/twin/Twin.svelte';
	import { SITES, ORG } from '$lib/flakt/data';
	import { plant } from '$lib/flakt/store.svelte';
	import { num } from '$lib/format';

	const STATUS = { live: ['Live in ZENRES', 'pill-ok'], onboarding: ['Onboarding', 'pill-warn'], planned: ['Next site', 'pill-violet'] } as const;
	let preview = $state<string | null>(null);
	let fileName = $state('');
	function pick(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!f) return;
		fileName = f.name;
		if (preview) URL.revokeObjectURL(preview);
		preview = f.type.startsWith('image/') ? URL.createObjectURL(f) : null;
		plant.toast(`${f.name} attached for Unit 2 layout digitisation`);
	}
</script>

<PageHeader title="India manufacturing network" sub="FläktGroup India runs >22,000 m² across two Greater Noida units, plus the 13,826 m² Project GAGAN data-centre cooling plant in Pune. Unit 1 is live in ZENRES; the others onboard the same way — floor plan in, twin out.">
	<span class="pill pill-outline">{ORG.parent}</span>
</PageHeader>

<div class="g3">
	{#each SITES as s, i (s.id)}
		<article class="panel site rise" style="--i:{i}" class:live={s.status === 'live'}>
			<div class="row between"><span class="pill {STATUS[s.status][1]}"><span class="dot"></span>{STATUS[s.status][0]}</span><Icon name="factory" size={18} /></div>
			<h3>{s.name}</h3>
			<p class="addr">{s.address}</p>
			<dl>
				<dt>Footprint</dt><dd>{s.area}</dd>
				<dt>Role</dt><dd>{s.role}</dd>
			</dl>
			{#if s.status === 'live'}
				<div class="row wrap"><a class="btn btn-sm btn-primary" href="/twin">Open twin</a><a class="btn btn-sm" href="/dashboard">Command Center</a></div>
				<div class="stats">
					<div><b class="num">{plant.running}/{plant.machines.length}</b><small>machines running</small></div>
					<div><b class="num">{plant.openWOs.length}</b><small>open orders</small></div>
					<div><b class="num">{num(plant.demandKw)} kW</b><small>live demand</small></div>
				</div>
			{:else if s.status === 'onboarding'}
				<p class="fine">No public floor plan, machine list or walkthrough exists for Plot B-12/A. Attach the layout drawing to start digitising it.</p>
				<label class="up">
					<input type="file" accept="image/*,.pdf,.dwg,.dxf" onchange={pick} />
					<Icon name="upload" size={16} /><span>{fileName || 'Attach Unit 2 floor plan (PDF, DWG, DXF or image)'}</span>
				</label>
				{#if preview}<img src={preview} alt="Attached Unit 2 floor plan preview" />{/if}
				<p class="fine">Files stay in this browser session — nothing is uploaded.</p>
			{:else}
				<p class="fine">Inaugurated May–August 2026 · €5.7 M investment · >12,000 m² production for AHUs, fan-wall units, CRAH/CRAC and CDUs serving India and South-East Asia.</p>
				<a class="btn btn-sm" href="/production?new=1">Plan inter-plant supply</a>
			{/if}
		</article>
	{/each}
</div>

<div class="panel" style="margin-top:16px">
	<div class="panel-head"><div><h3>Unit 1 at a glance</h3><p>Plot 87 · {num(ORG.plotM2)} m² plot · {num(ORG.shopFloorM2)} m² shop floor · {ORG.officeM2} m² office</p></div></div>
	<Twin compact height="420px" />
</div>

<style>
	.site {
		display: flex;
		flex-direction: column;
		gap: 10px;
		color: var(--muted);
	}
	.site.live {
		border-top: 4px solid var(--lemon);
	}
	.site h3 {
		font-size: 18px;
	}
	.addr {
		font-size: 12.5px;
		color: var(--text-2);
	}
	dl {
		display: grid;
		grid-template-columns: 80px 1fr;
		gap: 6px 10px;
		margin: 0;
		font-size: 12.5px;
	}
	dt {
		color: var(--muted);
	}
	dd {
		margin: 0;
		color: var(--text);
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
		margin-top: 4px;
	}
	.stats div {
		display: flex;
		flex-direction: column;
		padding: 10px;
		border-radius: 10px;
		background: var(--surface-2);
	}
	.stats b {
		color: var(--text);
		font-size: 15px;
	}
	.stats small {
		font-size: 11px;
	}
	.up {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 14px;
		border-radius: 12px;
		border: 1.5px dashed var(--border-strong);
		color: var(--accent);
		font-size: 12.5px;
		cursor: pointer;
	}
	.up:hover {
		background: var(--accent-soft);
	}
	.up input {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
	}
	.up span {
		color: var(--text-2);
	}
	img {
		border-radius: 10px;
		border: 1px solid var(--border);
		max-height: 180px;
		object-fit: contain;
	}
</style>
