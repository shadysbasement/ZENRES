<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Kpi from '$lib/components/ui/Kpi.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import IndiaDots from '$lib/components/ui/IndiaDots.svelte';
	import { plant } from '$lib/demo/store.svelte';
	import type { Shipment } from '$lib/demo/data';
	import { day, inr, kg, num } from '$lib/format';

	const FLOW: Shipment['status'][] = ['planned', 'loading', 'in_transit', 'delivered', 'installing'];
	const LBL = { planned: 'Planned', loading: 'Loading', in_transit: 'In transit', delivered: 'Delivered', installing: 'Installing on site' };
	const TONE = { planned: '', loading: 'pill-violet', in_transit: 'pill-cyan', delivered: 'pill-ok', installing: 'pill-accent' };
	const nextOf = (s: Shipment['status']) => FLOW[FLOW.indexOf(s) + 1];

	const CITY: Record<string, [number, number]> = { 'Sample City': [28.47, 77.53], Delhi: [28.61, 77.21], Noida: [28.54, 77.39], Gurugram: [28.46, 77.03], Aurangabad: [19.88, 75.34], Pune: [18.52, 73.86], 'Navi Mumbai': [19.03, 73.03], Baddi: [30.96, 76.79] };
	/** Delhi-NCR drops sit on top of the plant at this scale, so they are listed instead of labelled. */
	const NCR = new Set(['Delhi', 'Noida', 'Gurugram']);
	let hover = $state<string | null>(null);

	const active = $derived(plant.shipments.filter((s) => s.status !== 'delivered'));
	const savings = $derived(plant.shipments.reduce((s, x) => s + (x.backhaul?.savingInr ?? 0), 0));
	const co2 = $derived(plant.shipments.reduce((s, x) => s + x.kgCo2e, 0));
	const transit = $derived(plant.shipments.filter((s) => s.status === 'in_transit' || s.status === 'loading').reduce((s, x) => s + x.units, 0));
</script>

<PageHeader title="Dispatch & site delivery" sub="Finished AHUs, close-control units, fans and coils leaving the bottom driveway for customer sites and the fictional South Campus. The sample FreightLink view illustrates potential return loads.">
	<a class="btn" href="/twin?zone=dock"><Icon name="cube" size={14} /> Dispatch yard</a>
</PageHeader>

<div class="g4" style="margin-bottom:16px">
	<Kpi i={0} label="Active shipments" value={String(active.length)} icon="truck" tone="accent" delta="{plant.shipments.filter((s) => s.status === 'planned').length} planned" />
	<Kpi i={1} label="Units loading / in transit" value={String(transit)} icon="package" tone="cyan" />
	<Kpi i={2} label="Freight emissions" value={kg(co2)} unit="CO₂e" icon="leaf" tone="ok" delta="Road freight, all shipments" />
	<Kpi i={3} label="FreightLink savings" value={inr(savings, true)} icon="route" tone="violet" delta="Return loads matched" />
</div>

<div class="split">
	<div class="stack">
		{#each plant.shipments as s (s.id)}
			{@const wo = plant.wo(s.wo)}
			<article class="panel ship" class:hl={hover === s.city} onmouseenter={() => (hover = s.city)} onmouseleave={() => (hover = null)}>
				<div class="row between wrap">
					<div class="row"><span class="mono id">{s.id}</span><span class="pill {TONE[s.status]}">{LBL[s.status]}</span></div>
					<span class="fine">{s.vehicle} · {s.transporter}</span>
				</div>
				<h3>Sample City → {s.to}, {s.city}</h3>
				<p class="fine">{s.units} units · <a class="t-accent" href="/production/{s.wo}">{s.wo}</a>{wo ? ` · ${wo.model}` : ''} · {num(s.km)} km · {kg(s.kgCo2e)} CO₂e</p>
				<div class="track">
					{#each FLOW as f, i (f)}
						<div class="st" class:done={FLOW.indexOf(s.status) >= i}><span></span><small>{LBL[f]}</small></div>
					{/each}
				</div>
				<div class="row between wrap foot">
					<span class="fine">Departs {day(s.departs)} · ETA {day(s.eta)}</span>
					<div class="row">
						{#if nextOf(s.status)}<button class="btn btn-sm btn-primary" onclick={() => plant.setShipment(s.id, nextOf(s.status))}>Mark {LBL[nextOf(s.status)].toLowerCase()}</button>{/if}
					</div>
				</div>
				{#if s.km > 300}
					<div class="bh" class:found={s.backhaul && s.backhaul.savingInr > 0}>
						<Icon name="route" size={16} />
						{#if s.backhaul && s.backhaul.savingInr > 0}
							<div class="grow"><b>Return load matched · saves {inr(s.backhaul.savingInr)}</b><small>{s.backhaul.load} · {num(s.backhaul.kmSaved)} empty km avoided</small></div>
						{:else}
							<div class="grow"><b>Truck returns empty from {s.city}</b><small>{num(s.km)} km of empty running unless a return load is found</small></div>
							<button class="btn btn-sm" onclick={() => plant.matchBackhaul(s.id)}>Find return load</button>
						{/if}
					</div>
				{/if}
			</article>
		{/each}
	</div>
	<div class="stack">
		<div class="panel">
			<div class="panel-head"><div><h3>Lanes from Sample City</h3><p>Hover a shipment to highlight its lane</p></div></div>
			<IndiaDots lanes={plant.shipments.filter((x) => !NCR.has(x.city)).map((x) => ({ id: x.id, city: x.city, at: CITY[x.city] ?? CITY.Delhi, status: x.status }))} highlight={hover} height={420} />
			<p class="fine" style="margin-top:12px">NCR drops: {plant.shipments.filter((s) => NCR.has(s.city)).map((s) => `${s.city} ${s.km} km`).join(' · ') || 'none'}. Schematic projection — not to map scale.</p>
		</div>
		<div class="panel">
			<div class="panel-head"><div><h3>Assembly at site</h3><p>Sample site assembly workflow</p></div></div>
			<ul class="sites">
				<li><Icon name="factory" size={16} /><div><b>Sample Pharma A · Delhi</b><small>Modular AHU panels rigged outdoors with harnesses and helmets</small></div></li>
				<li><Icon name="factory" size={16} /><div><b>Sample Pharma B · Aurangabad</b><small>Large modular AHU and ductwork installation</small></div></li>
			</ul>
		</div>
	</div>
</div>

<style>
	.ship {
		display: flex;
		flex-direction: column;
		gap: 8px;
		transition: border-color 150ms, box-shadow 150ms;
	}
	.ship.hl {
		border-color: var(--accent);
		box-shadow: var(--shadow-2);
	}
	.id {
		font-size: 12px;
		color: var(--accent);
		font-weight: 650;
	}
	.ship h3 {
		font-size: 16px;
	}
	.track {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 4px;
		margin-top: 4px;
	}
	.st {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}
	.st span {
		height: 5px;
		border-radius: 3px;
		background: var(--surface-3);
	}
	.st.done span {
		background: var(--accent);
	}
	.st small {
		font-size: 10.5px;
		color: var(--muted);
	}
	.st.done small {
		color: var(--text-2);
	}
	.bh {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 12px;
		background: var(--warn-soft);
		color: var(--warn);
	}
	.bh.found {
		background: var(--ok-soft);
		color: var(--ok);
	}
	.bh .grow {
		display: flex;
		flex-direction: column;
	}
	.bh b {
		color: var(--text);
		font-size: 13px;
	}
	.bh small {
		color: var(--text-2);
		font-size: 11.5px;
	}
	.sites {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.sites li {
		display: flex;
		gap: 10px;
		color: var(--accent);
	}
	.sites div {
		display: flex;
		flex-direction: column;
	}
	.sites b {
		color: var(--text);
		font-size: 13px;
	}
	.sites small {
		color: var(--muted);
		font-size: 11.5px;
	}
</style>
