<script lang="ts">
	import Kpi from '$lib/components/ui/Kpi.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import EChart from '$lib/components/charts/EChart.svelte';
	import Twin from '$lib/components/twin/Twin.svelte';
	import { plant } from '$lib/flakt/store.svelte';
	import { DAILY, ORG, PRODUCTS, STAGES, productById } from '$lib/flakt/data';
	import { ago, dueIn, num, pctf } from '$lib/format';
	import { TEST_LABEL } from '$lib/flakt/store.svelte';

	const D = 86400e3;
	const ltiDays = $derived(Math.floor((plant.now - plant.lastLti) / D));
	const demandSpark = $derived(plant.sensors.find((s) => s.id === 's22')?.history.slice(-30) ?? []);
	const work = DAILY.filter((d) => d.units > 0);
	const kwhPerUnit = work.reduce((s, d) => s + d.kwh, 0) / work.reduce((s, d) => s + d.units, 0);

	type Item = { tone: 'alert' | 'warn' | 'info'; icon: string; title: string; sub: string; href: string };
	const attention = $derived.by<Item[]>(() => {
		const out: Item[] = [];
		for (const m of plant.down) out.push({ tone: 'alert', icon: 'wrench', title: `${m.maker} ${m.model} is down`, sub: m.detail ?? m.name, href: `/machines?m=${m.id}` });
		for (const t of plant.tests.filter((x) => x.result === 'fail' && plant.now - x.at < 2 * D)) out.push({ tone: 'warn', icon: 'flask', title: `${TEST_LABEL[t.kind]} failed`, sub: `${t.ref}${t.note ? ' — ' + t.note : ''}`, href: '/quality' });
		for (const w of plant.atRisk.slice(0, 4)) out.push({ tone: plant.risk(w) === 'late' ? 'alert' : 'warn', icon: 'clipboard', title: `${w.id} at risk · ${dueIn(w.due, plant.now).label}`, sub: `${w.customer} · ${STAGES.find((s) => s.id === w.stage)?.label}`, href: `/production/${w.id}` });
		for (const m of plant.lowStock.slice(0, 3)) out.push({ tone: 'warn', icon: 'package', title: `${m.name} below reorder`, sub: `${num(m.qty)} ${m.uom} on hand · reorder at ${num(m.reorder)}`, href: `/stores?q=${m.sku}` });
		for (const m of plant.machines.filter((x) => plant.now - x.lastPm > x.pmEveryDays * D)) out.push({ tone: 'info', icon: 'clock', title: `PM overdue · ${m.maker} ${m.model}`, sub: `Last PM ${Math.floor((plant.now - m.lastPm) / D)} days ago`, href: `/machines?m=${m.id}` });
		return out;
	});

	const stageCounts = $derived(STAGES.map((s) => ({ ...s, n: plant.workOrders.filter((w) => w.stage === s.id).reduce((a, w) => a + w.qty, 0) })));
	const outputOption = {
		tooltip: { trigger: 'axis' },
		legend: { data: ['Units shipped', 'First-pass yield'] },
		xAxis: { type: 'category', data: DAILY.map((d) => d.date.slice(5)) },
		yAxis: [{ type: 'value', name: '' }, { type: 'value', min: 90, max: 100, axisLabel: { formatter: '{value}%' }, splitLine: { show: false } }],
		series: [
			{ name: 'Units shipped', type: 'bar', data: DAILY.map((d) => d.units), barWidth: '55%', itemStyle: { borderRadius: [4, 4, 0, 0] } },
			{ name: 'First-pass yield', type: 'line', yAxisIndex: 1, smooth: true, symbol: 'none', data: DAILY.map((d) => d.fpy), lineStyle: { width: 2 }, connectNulls: true }
		]
	};
	const energyOption = {
		tooltip: { trigger: 'axis' },
		xAxis: { type: 'category', data: DAILY.map((d) => d.date.slice(5)) },
		yAxis: { type: 'value' },
		series: [{ name: 'kWh', type: 'line', smooth: true, symbol: 'none', areaStyle: { opacity: 0.12 }, data: DAILY.map((d) => d.kwh) }]
	};
	const mix = $derived(PRODUCTS.map((p) => ({ name: p.name, value: plant.openWOs.filter((w) => w.product === p.id).reduce((s, w) => s + w.qty, 0) })).filter((x) => x.value));
	const mixOption = $derived({
		tooltip: { trigger: 'item', formatter: '{b}: {c} units ({d}%)' },
		series: [{ type: 'pie', radius: ['58%', '84%'], center: ['50%', '52%'], avoidLabelOverlap: true, itemStyle: { borderRadius: 6, borderWidth: 2, borderColor: 'transparent' }, label: { show: false }, data: mix }]
	});
	const EV_ICON = { production: 'clipboard', quality: 'flask', machine: 'wrench', safety: 'hardhat', energy: 'zap', dispatch: 'truck', stores: 'package' } as const;
</script>

<div class="stack">
	<div class="hero rise">
		<div>
			<span class="eyebrow">Unit 1 · Plot 87, Ecotech-1 Ext-1, Greater Noida</span>
			<h2>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'} — here's the floor right now.</h2>
			<p>{plant.running} of {plant.machines.length} machines running · {plant.openWOs.length} open work orders · {num(plant.demandKw)} kW plant demand</p>
		</div>
		<div class="hero-actions">
			<a class="btn" href="/production?new=1"><Icon name="plus" size={14} /> New work order</a>
			<a class="btn btn-primary" href="/twin"><Icon name="cube" size={14} /> Open digital twin</a>
		</div>
	</div>

	<div class="kpis">
		<Kpi i={0} label="Plant OEE · critical assets" value={pctf(plant.oee, 1)} icon="gauge" tone="accent" delta="World-class target 85%" href="/machines" />
		<Kpi i={1} label="Live demand" value={num(plant.demandKw)} unit="kW" icon="zap" tone="cyan" spark={demandSpark} href="/energy" />
		<Kpi i={2} label="First-pass yield" value={pctf(plant.fpy, 1)} icon="flask" tone={plant.fpy < 0.9 ? 'warn' : 'ok'} delta="{plant.tests.length} tests logged" href="/quality" />
		<Kpi i={3} label="Orders at risk" value={String(plant.atRisk.length)} unit="/ {plant.openWOs.length} open" icon="clipboard" tone={plant.atRisk.length ? 'warn' : 'ok'} delta="{plant.dueThisWeek.length} due this week" href="/production" />
		<Kpi i={4} label="Days without LTI" value={num(ltiDays)} icon="hardhat" tone="ok" delta="Zero accidents reported" href="/ehs" />
		<Kpi i={5} label="Crew on floor" value={num(plant.present)} unit="/ {plant.planned}" icon="users" tone="violet" delta="{ORG.people}+ people in India" href="/settings" />
	</div>

	<div class="split">
		<div class="rise" style="--i:3"><Twin compact height="460px" /></div>
		<div class="panel rise attn" style="--i:4">
			<div class="panel-head">
				<div><h3>Needs attention</h3><p>Raised automatically from machines, tests, orders and stores</p></div>
				<span class="pill {attention.some((a) => a.tone === 'alert') ? 'pill-alert' : 'pill-warn'}">{attention.length}</span>
			</div>
			<ul class="att">
				{#each attention as a, i (a.title + i)}
					<li>
						<a href={a.href} class="ai {a.tone}">
							<span class="ic"><Icon name={a.icon} size={15} /></span>
							<span class="t"><strong>{a.title}</strong><small>{a.sub}</small></span>
							<Icon name="chevron" size={13} />
						</a>
					</li>
				{:else}
					<li class="empty">Nothing needs attention. The floor is running clean.</li>
				{/each}
			</ul>
		</div>
	</div>

	<div class="g3">
		<div class="panel rise" style="--i:5">
			<div class="panel-head"><div><h3>Output & first-pass yield</h3><p>Last 30 days, units leaving test</p></div></div>
			<EChart option={outputOption} height={230} />
		</div>
		<div class="panel rise" style="--i:6">
			<div class="panel-head"><div><h3>Plant energy</h3><p>Daily kWh · {num(kwhPerUnit, 0)} kWh per unit shipped</p></div><a class="btn btn-sm" href="/energy">Energy & BMS</a></div>
			<EChart option={energyOption} height={230} />
		</div>
		<div class="panel rise" style="--i:7">
			<div class="panel-head"><div><h3>Pipeline by stage</h3><p>Units in each stage of open orders</p></div><a class="btn btn-sm" href="/production">Board</a></div>
			<div class="funnel">
				{#each stageCounts as s (s.id)}
					{@const max = Math.max(...stageCounts.map((x) => x.n), 1)}
					<div class="fr">
						<span class="fl">{s.label}</span>
						<div class="bar grow" class:cyan={s.id === 'testing'} class:ok={s.id === 'dispatched'}><span style="width:{(s.n / max) * 100}%"></span></div>
						<span class="num fv">{s.n}</span>
					</div>
				{/each}
			</div>
		</div>
	</div>

	<div class="g3">
		<div class="panel rise" style="--i:8">
			<div class="panel-head"><div><h3>Open work by product line</h3><p>Units across open orders</p></div></div>
			<div class="mix">
				<EChart option={mixOption} height={190} />
				<ul>
					{#each mix as m (m.name)}
						{@const p = PRODUCTS.find((x) => x.name === m.name)}
						<li><span>{m.name}</span><small>{p?.family}</small><b class="num">{m.value}</b></li>
					{/each}
				</ul>
			</div>
		</div>
		<div class="panel rise feed" style="--i:9">
			<div class="panel-head"><div><h3>Live shift log</h3><p>Every event on the floor, newest first</p></div><span class="pill pill-ok"><span class="dot"></span>Live</span></div>
			<ul>
				{#each plant.events.slice(0, 9) as e (e.id)}
					<li><span class="ei {e.kind}"><Icon name={EV_ICON[e.kind]} size={13} /></span><span class="et">{e.text}</span><small>{ago(e.at, plant.now)}</small></li>
				{/each}
			</ul>
		</div>
		<div class="panel rise" style="--i:10">
			<div class="panel-head"><div><h3>Certified plant</h3><p>Management systems & product certifications</p></div></div>
			<div class="certs">
				{#each ORG.certs as c (c)}<span class="cert"><Icon name="shield" size={13} />{c}</span>{/each}
			</div>
			<div class="carbon">
				<div>
					<span class="eyebrow">Embodied carbon · eQ Master AHU</span>
					<strong class="num">{num(plant.carbonPerUnit('eqm').total / 1000, 2)} tCO₂e</strong>
					<small>per unit, cradle-to-gate incl. assembly energy</small>
				</div>
				<a class="btn btn-sm" href="/carbon">Passports</a>
			</div>
			<p class="fine" style="margin-top:12px">Product lines built here: {PRODUCTS.map((p) => p.name).join(' · ')}. {productById('denco')?.name} units ship with the C5-12 controller.</p>
		</div>
	</div>
</div>

<style>
	.hero {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 20px;
		flex-wrap: wrap;
	}
	.hero h2 {
		font-size: clamp(20px, 2vw, 26px);
		margin-top: 6px;
		letter-spacing: -0.03em;
	}
	.hero p {
		margin-top: 6px;
		color: var(--muted);
		font-size: 13px;
	}
	.hero-actions {
		display: flex;
		gap: 8px;
	}
	.kpis {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 14px;
	}
	@media (max-width: 1500px) {
		.kpis {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (max-width: 700px) {
		.kpis {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.attn {
		display: flex;
		flex-direction: column;
		max-height: 516px;
	}
	.att {
		list-style: none;
		padding: 0;
		margin: 0 -8px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.ai {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 8px;
		border-radius: 10px;
		color: var(--faint);
		transition: background 140ms;
	}
	.ai:hover {
		background: var(--surface-2);
	}
	.ai .ic {
		width: 32px;
		height: 32px;
		border-radius: 9px;
		display: grid;
		place-items: center;
		flex: none;
		background: var(--accent-soft);
		color: var(--accent);
	}
	.ai.alert .ic {
		background: var(--alert-soft);
		color: var(--alert);
	}
	.ai.warn .ic {
		background: var(--warn-soft);
		color: var(--warn);
	}
	.ai .t {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.ai strong {
		font-size: 13px;
		color: var(--text);
		font-weight: 600;
	}
	.ai small {
		font-size: 11.5px;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.funnel {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding-top: 4px;
	}
	.fr {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.fl {
		width: 86px;
		font-size: 12px;
		color: var(--text-2);
	}
	.fr .bar {
		height: 10px;
	}
	.fv {
		width: 30px;
		text-align: right;
		font-weight: 650;
		color: var(--text);
		font-size: 13px;
	}
	.mix {
		display: grid;
		grid-template-columns: 170px 1fr;
		gap: 12px;
		align-items: center;
	}
	.mix ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.mix li {
		display: grid;
		grid-template-columns: 1fr auto;
		font-size: 12.5px;
		color: var(--text);
	}
	.mix li small {
		grid-column: 1;
		color: var(--muted);
		font-size: 11px;
	}
	.mix li b {
		grid-row: 1 / 3;
		grid-column: 2;
		align-self: center;
		font-size: 14px;
	}
	.feed ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
	}
	.feed li {
		display: grid;
		grid-template-columns: 26px 1fr auto;
		gap: 10px;
		align-items: start;
		padding: 8px 0;
		border-bottom: 1px solid var(--border);
		font-size: 12.5px;
	}
	.feed li:last-child {
		border-bottom: 0;
	}
	.ei {
		width: 26px;
		height: 26px;
		border-radius: 8px;
		display: grid;
		place-items: center;
		background: var(--surface-3);
		color: var(--text-2);
	}
	.ei.quality {
		background: var(--violet-soft);
		color: var(--violet);
	}
	.ei.machine {
		background: var(--alert-soft);
		color: var(--alert);
	}
	.ei.production {
		background: var(--accent-soft);
		color: var(--accent);
	}
	.ei.energy,
	.ei.dispatch {
		background: var(--cyan-soft);
		color: var(--cyan);
	}
	.ei.safety,
	.ei.stores {
		background: var(--warn-soft);
		color: var(--warn);
	}
	.et {
		color: var(--text-2);
		line-height: 1.45;
		padding-top: 4px;
	}
	.feed small {
		color: var(--faint);
		font-size: 11px;
		white-space: nowrap;
		padding-top: 5px;
	}
	.certs {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.cert {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 10px;
		border-radius: 9px;
		background: var(--surface-2);
		border: 1px solid var(--border);
		font-size: 12px;
		color: var(--text-2);
	}
	.cert :global(svg) {
		color: var(--ok);
	}
	.carbon {
		margin-top: 14px;
		padding: 14px;
		border-radius: 12px;
		background: linear-gradient(135deg, var(--ok-soft), var(--cyan-soft));
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.carbon div {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.carbon strong {
		font-size: 22px;
		color: var(--text);
		letter-spacing: -0.02em;
	}
	.carbon small {
		font-size: 11.5px;
		color: var(--muted);
	}
</style>
