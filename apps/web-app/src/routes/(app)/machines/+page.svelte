<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Kpi from '$lib/components/ui/Kpi.svelte';
	import Drawer from '$lib/components/ui/Drawer.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import StatePill from '$lib/components/ui/StatePill.svelte';
	import Spark from '$lib/components/ui/Spark.svelte';
	import EChart from '$lib/components/charts/EChart.svelte';
	import { plant } from '$lib/flakt/store.svelte';
	import { TEAM, type MachineState, type Ticket } from '$lib/flakt/data';
	import { zoneById } from '$lib/flakt/plant';
	import { ago, day, num } from '$lib/format';

	const D = 86400e3;
	const sel = $derived(page.url.searchParams.get('m'));
	const m = $derived(sel ? plant.machine(sel) : undefined);
	const oee = (x: { availability: number; performance: number; quality: number }) => x.availability * x.performance * x.quality;
	const nextPm = (x: { lastPm: number; pmEveryDays: number }) => x.lastPm + x.pmEveryDays * D;
	const pmDue = $derived(plant.machines.filter((x) => nextPm(x) - plant.now < 7 * D));
	const openTickets = $derived(plant.tickets.filter((t) => t.status !== 'done'));
	let filter = $state<'all' | 'A' | 'attention'>('all');
	const rows = $derived(plant.machines.filter((x) => filter === 'all' || (filter === 'A' ? x.criticality === 'A' : x.state !== 'run' || nextPm(x) < plant.now)));

	const chart = $derived({
		tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
		legend: { data: ['Availability', 'Performance', 'OEE'] },
		xAxis: { type: 'category', data: plant.machines.filter((x) => x.criticality === 'A').map((x) => x.code), axisLabel: { interval: 0, rotate: 30 } },
		yAxis: { type: 'value', min: 50, max: 100, axisLabel: { formatter: '{value}%' } },
		series: [
			{ name: 'Availability', type: 'bar', data: plant.machines.filter((x) => x.criticality === 'A').map((x) => +(x.availability * 100).toFixed(1)), barGap: 0 },
			{ name: 'Performance', type: 'bar', data: plant.machines.filter((x) => x.criticality === 'A').map((x) => +(x.performance * 100).toFixed(1)) },
			{ name: 'OEE', type: 'line', symbolSize: 7, data: plant.machines.filter((x) => x.criticality === 'A').map((x) => +(oee(x) * 100).toFixed(1)), markLine: { silent: true, symbol: 'none', data: [{ yAxis: 85, label: { formatter: 'World-class 85%' } }], lineStyle: { type: 'dashed' } } }
		]
	});

	const STATES: [MachineState, string][] = [['run', 'Run'], ['idle', 'Idle'], ['setup', 'Setup'], ['down', 'Down'], ['off', 'Off']];
	let reason = $state('');
	let tk = $state({ kind: 'breakdown' as Ticket['kind'], title: '', assignee: 'Manoj Tiwari' });
	function openTk(e: SubmitEvent) {
		e.preventDefault();
		if (!m || !tk.title.trim()) return;
		plant.openTicket({ machine: m.id, kind: tk.kind, title: tk.title.trim(), assignee: tk.assignee });
		tk.title = '';
	}
	const close = () => goto('/machines', { replaceState: true, noScroll: true, keepFocus: true });
	const TK = { open: 'pill-alert', in_progress: 'pill-warn', done: 'pill-ok' } as const;
</script>

<PageHeader title="Machines & maintenance" sub="Live state, OEE and preventive maintenance for the CNC, coil-line, lab and utility assets on the Greater Noida floor. Connected over OPC UA, Modbus TCP/RTU and BACnet.">
	<a class="btn" href="/twin"><Icon name="cube" size={14} /> View on twin</a>
</PageHeader>

<div class="g4" style="margin-bottom:16px">
	<Kpi i={0} label="OEE · critical (A) assets" value="{(plant.oee * 100).toFixed(1)}%" icon="gauge" tone="accent" delta="Availability × performance × quality" />
	<Kpi i={1} label="Running now" value={String(plant.running)} unit="/ {plant.machines.length}" icon="activity" tone="ok" delta="{plant.down.length} down" deltaTone={plant.down.length ? 'alert' : 'muted'} />
	<Kpi i={2} label="Open maintenance tickets" value={String(openTickets.length)} icon="wrench" tone={openTickets.length ? 'warn' : 'ok'} />
	<Kpi i={3} label="PM due ≤ 7 days" value={String(pmDue.length)} icon="clock" tone="violet" delta="{plant.machines.filter((x) => nextPm(x) < plant.now).length} overdue" deltaTone="muted" />
</div>

<div class="panel flush">
	<div class="panel-head pad">
		<div><h3>Asset register</h3><p>Click a machine for live detail, state control, PM and tickets</p></div>
		<div class="tabs" role="group" aria-label="Filter">
			<button aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>All</button>
			<button aria-pressed={filter === 'A'} onclick={() => (filter = 'A')}>Critical (A)</button>
			<button aria-pressed={filter === 'attention'} onclick={() => (filter = 'attention')}>Needs attention</button>
		</div>
	</div>
	<div class="table-wrap">
		<table class="table">
			<thead><tr><th>Asset</th><th>Location</th><th>State</th><th style="min-width:140px">OEE</th><th class="r">Load</th><th class="r">MTBF</th><th>Next PM</th><th>Link</th></tr></thead>
			<tbody>
				{#each rows as x (x.id)}
					{@const o = oee(x)}
					{@const pm = nextPm(x)}
					<tr class="clickable" onclick={() => goto(`/machines?m=${x.id}`, { noScroll: true, keepFocus: true })}>
						<td><strong>{x.maker} {x.model}</strong><div class="fine">{x.name} · <span class="mono">{x.code}</span> · class {x.criticality}</div></td>
						<td><a href="/twin?zone={x.zone}" class="t-accent" onclick={(e) => e.stopPropagation()}>{zoneById(x.zone)?.name ?? x.zone}</a></td>
						<td><StatePill state={x.state} />{#if x.detail}<div class="fine">{x.detail}</div>{/if}</td>
						<td><div class="row"><div class="bar grow" class:ok={o >= 0.75} class:warn={o < 0.65}><span style="width:{o * 100}%"></span></div><span class="num fine">{(o * 100).toFixed(0)}%</span></div></td>
						<td class="r num">{x.kw}<span class="fine"> / {x.ratedKw} kW</span></td>
						<td class="r num">{num(x.mtbfH)} h</td>
						<td class:t-alert={pm < plant.now}>{day(pm)}<div class="fine">{pm < plant.now ? `${Math.ceil((plant.now - pm) / D)}d overdue` : `in ${Math.ceil((pm - plant.now) / D)}d`}</div></td>
						<td class="fine">{x.protocol}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<div class="split" style="margin-top:16px">
	<div class="panel">
		<div class="panel-head"><div><h3>OEE of critical assets</h3><p>Against the 85 % world-class benchmark</p></div></div>
		<EChart option={chart} height={260} />
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>Maintenance queue</h3><p>Breakdowns, PM, calibration and kaizen</p></div></div>
		<ul class="tickets">
			{#each plant.tickets.slice(0, 8) as t (t.id)}
				{@const mm = plant.machine(t.machine)}
				<li>
					<div class="grow"><strong>{t.title}</strong><small><span class="mono">{t.id}</span> · {mm?.maker} {mm?.model} · {t.kind} · {t.assignee} · {ago(t.opened, plant.now)}{t.downtimeMin ? ` · ${Math.round(t.downtimeMin)} min down` : ''}</small></div>
					{#if t.status === 'done'}<span class="pill pill-ok">Done</span>
					{:else}<button class="pill {TK[t.status]}" onclick={() => plant.setTicket(t.id, t.status === 'open' ? 'in_progress' : 'done')}>{t.status === 'open' ? 'Open → start' : 'In progress → done'}</button>{/if}
				</li>
			{/each}
		</ul>
	</div>
</div>

<Drawer open={!!m} title={m ? `${m.maker} ${m.model}` : ''} eyebrow={m ? `${m.code} · ${zoneById(m.zone)?.name}` : ''} onclose={close} width={480}>
	{#if m}
		{@const o = oee(m)}
		<div class="stack">
			<div class="row between"><StatePill state={m.state} /><span class="fine">{m.protocol} · class {m.criticality}</span></div>
			{#if m.detail}<p class="detail">{m.detail}</p>{/if}
			<div class="field">
				<span class="label">Set machine state</span>
				<div class="tabs" role="group" aria-label="Machine state">
					{#each STATES as [s, l] (s)}<button aria-pressed={m.state === s} onclick={() => plant.setMachine(m.id, s, s === 'down' ? reason || 'Reported from asset register' : s === 'setup' ? reason || 'Changeover' : undefined)}>{l}</button>{/each}
				</div>
				<input class="input" placeholder="Reason / fault code (used for Down and Setup)" bind:value={reason} />
			</div>
			<div class="oee">
				{#each [['Availability', m.availability], ['Performance', m.performance], ['Quality', m.quality], ['OEE', o]] as [l, v] (l)}
					<div><span class="eyebrow">{l}</span><strong class="num">{((v as number) * 100).toFixed(1)}%</strong></div>
				{/each}
			</div>
			<div class="g2">
				<div class="mini"><span class="eyebrow">Live load</span><strong class="num">{m.kw} kW</strong><div class="bar cyan"><span style="width:{(m.kw / m.ratedKw) * 100}%"></span></div></div>
				<div class="mini"><span class="eyebrow">Cycles</span><strong class="num">{num(m.cycles)}</strong><span class="fine">MTBF {num(m.mtbfH)} h</span></div>
			</div>
			{#each plant.zoneSensors(m.zone) as s (s.id)}
				<div class="sen"><span class="grow"><b>{s.name}</b><small class="mono">{s.tag}</small></span><span style="width:80px"><Spark values={s.history.slice(-30)} tone="cyan" /></span><b class="num">{num(s.value, s.jitter < 1 ? 1 : 0)} {s.unit}</b></div>
			{/each}
			<div class="pm">
				<div class="grow"><b>Preventive maintenance</b><small>Every {m.pmEveryDays} days · last {day(m.lastPm)} · next {day(nextPm(m))}</small></div>
				<button class="btn btn-sm" onclick={() => plant.completePm(m.id)}>Log PM done</button>
			</div>
			<div>
				<span class="label">Tickets</span>
				<ul class="tickets">
					{#each plant.tickets.filter((t) => t.machine === m.id) as t (t.id)}
						<li><div class="grow"><strong>{t.title}</strong><small>{t.id} · {t.kind} · {ago(t.opened, plant.now)}</small></div><span class="pill {TK[t.status]}">{t.status.replace('_', ' ')}</span></li>
					{:else}
						<li class="fine">No tickets for this asset.</li>
					{/each}
				</ul>
			</div>
			<form class="form-grid" onsubmit={openTk}>
				<label class="field"><span class="label">Ticket type</span><select class="select" bind:value={tk.kind}><option value="breakdown">Breakdown</option><option value="preventive">Preventive</option><option value="calibration">Calibration</option><option value="improvement">Improvement</option></select></label>
				<label class="field"><span class="label">Assign to</span><select class="select" bind:value={tk.assignee}>{#each TEAM as p (p.id)}<option>{p.name}</option>{/each}</select></label>
				<label class="field full"><span class="label">What needs doing?</span><input class="input" bind:value={tk.title} placeholder="e.g. Replace worn punch station 12" /></label>
				<button class="btn btn-primary full" type="submit" disabled={!tk.title.trim()}>Open ticket</button>
			</form>
		</div>
	{/if}
</Drawer>

<style>
	.pad {
		padding: 18px 20px 0;
	}
	.tickets {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
	}
	.tickets li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 0;
		border-bottom: 1px solid var(--border);
	}
	.tickets li:last-child {
		border-bottom: 0;
	}
	.tickets .grow {
		display: flex;
		flex-direction: column;
	}
	.tickets strong {
		font-size: 13px;
		color: var(--text);
		font-weight: 600;
	}
	.tickets small {
		font-size: 11.5px;
		color: var(--muted);
	}
	.tickets button.pill {
		cursor: pointer;
	}
	.detail {
		font-size: 12.5px;
		color: var(--warn);
		padding: 8px 10px;
		background: var(--warn-soft);
		border-radius: 10px;
	}
	.oee {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 8px;
	}
	.oee div,
	.mini {
		padding: 10px;
		border-radius: 12px;
		background: var(--surface-2);
		border: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.oee strong,
	.mini strong {
		font-size: 17px;
		color: var(--text);
	}
	.sen {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 12px;
	}
	.sen .grow {
		display: flex;
		flex-direction: column;
	}
	.sen b {
		color: var(--text);
	}
	.sen small {
		color: var(--muted);
		font-size: 10.5px;
	}
	.pm {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px;
		border-radius: 12px;
		background: var(--violet-soft);
	}
	.pm .grow {
		display: flex;
		flex-direction: column;
	}
	.pm b {
		color: var(--text);
		font-size: 13px;
	}
	.pm small {
		color: var(--text-2);
		font-size: 11.5px;
	}
	.tabs {
		width: 100%;
	}
	.tabs button {
		flex: 1;
	}
	.panel-head .tabs {
		width: auto;
	}
</style>
