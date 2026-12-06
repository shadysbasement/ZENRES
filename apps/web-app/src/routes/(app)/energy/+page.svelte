<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Kpi from '$lib/components/ui/Kpi.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import Spark from '$lib/components/ui/Spark.svelte';
	import EChart from '$lib/components/charts/EChart.svelte';
	import { plant } from '$lib/flakt/store.svelte';
	import { DAILY, ORG, type SensorLayer } from '$lib/flakt/data';
	import { ZONES, zoneById } from '$lib/flakt/plant';
	import { inr, num } from '$lib/format';

	const LAYERS: { id: SensorLayer; title: string; tone: string; blurb: string; items: string[] }[] = [
		{ id: 'product', title: 'Layer 1 · Product-embedded', tone: 'accent', blurb: 'Factory-fitted and wired into every AHU and Multi-DENCO, read during burn-in and test.', items: ['Supply / return / frost temperature', 'RH & dew point', 'Filter & fan ΔP', 'Ultrasonic airflow (VAV)', 'EEV pressure & superheat', 'Water-leak tape', 'EC fan kW & rpm'] },
		{ id: 'lab', title: 'Layer 2 · QA lab & end-of-line rigs', tone: 'violet', blurb: 'Precision metrology in the Lab for CCU, coil leak-test tank and AMCA fan rig.', items: ['CCU lab T/RH, airflow, electrical load', 'AMCA 210/300 nozzle ΔP, tacho, sound', 'AHRI coil tank pressure & bubble check', 'EN 1886 casing leakage & deflection'] },
		{ id: 'floor', title: 'Layer 3 · CNC machinery & EHS', tone: 'cyan', blurb: 'Machine automation, building and utility metering on the shop floor.', items: ['Amada servo axis & spindle health', 'Press-brake light curtains & backgauge', 'Fin-press tonnage & feed counters', 'Compressed air, incomer demand', 'Office CO₂ (demand-controlled ventilation)'] }
	];
	let layer = $state<'all' | SensorLayer>('all');
	let proto = $state('all');
	const protocols = $derived([...new Set(plant.sensors.map((s) => s.protocol))]);
	const rows = $derived(plant.sensors.filter((s) => (layer === 'all' || s.layer === layer) && (proto === 'all' || s.protocol === proto)));
	const outOfRange = $derived(plant.sensors.filter((s) => s.value > s.hi || s.value < s.lo));

	const workDays = DAILY.filter((d) => d.units > 0);
	const enpi = workDays.reduce((s, d) => s + d.kwh, 0) / workDays.reduce((s, d) => s + d.units, 0);
	const todayKwh = $derived(Math.round(DAILY[DAILY.length - 1].kwh * (new Date(plant.now).getHours() / 24)) || 0);
	const monthKwh = DAILY.reduce((s, d) => s + d.kwh, 0);
	const scope2 = (monthKwh * ORG.gridEf) / 1000;
	const scope1 = DAILY.reduce((s, d) => s + d.dieselL * 2.68 + d.lpgKg * 2.98, 0) / 1000;
	const demand = $derived(plant.sensors.find((s) => s.id === 's22'));
	const air = $derived(plant.sensors.find((s) => s.id === 's18'));

	const zoneLoad = $derived(
		ZONES.map((z) => ({ name: z.code, kw: plant.zoneKw(z.id) }))
			.filter((x) => x.kw > 0)
			.sort((a, b) => b.kw - a.kw)
	);
	const loadOption = $derived({
		tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => `${v} kW` },
		grid: { left: 6, right: 16, top: 8, bottom: 4, containLabel: true },
		xAxis: { type: 'value' },
		yAxis: { type: 'category', data: zoneLoad.map((z) => z.name).reverse() },
		series: [{ type: 'bar', data: zoneLoad.map((z) => z.kw).reverse(), barWidth: 12, itemStyle: { borderRadius: 6 } }]
	});
	const dailyOption = {
		tooltip: { trigger: 'axis' },
		legend: { data: ['Grid kWh', 'DG diesel (L)'] },
		xAxis: { type: 'category', data: DAILY.map((d) => d.date.slice(5)) },
		yAxis: [{ type: 'value' }, { type: 'value', splitLine: { show: false } }],
		series: [
			{ name: 'Grid kWh', type: 'bar', data: DAILY.map((d) => d.kwh), itemStyle: { borderRadius: [3, 3, 0, 0] } },
			{ name: 'DG diesel (L)', type: 'line', yAxisIndex: 1, smooth: true, symbol: 'none', data: DAILY.map((d) => d.dieselL) }
		]
	};
	const demandOption = $derived({
		tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v} kW` },
		xAxis: { type: 'category', show: false, data: demand?.history.map((_, i) => i) ?? [] },
		yAxis: { type: 'value', min: (v: { min: number }) => Math.floor(v.min * 0.9) },
		series: [{ type: 'line', smooth: true, symbol: 'none', areaStyle: { opacity: 0.15 }, data: demand?.history ?? [], markLine: { silent: true, symbol: 'none', data: [{ yAxis: 300, label: { formatter: 'Contract demand alarm' } }], lineStyle: { type: 'dashed' } } }]
	});

	// ISO 50001 opportunity register — engineering estimates, not audited savings.
	const SOLAR_KWP = Math.round((4848 * 0.62) / 5.2);
	const OPPS = [
		{ t: 'Rooftop solar on the main hall', d: `~${SOLAR_KWP} kWp on ~62 % of the 4,848 m² roof`, kwh: SOLAR_KWP * 1450, capex: SOLAR_KWP * 42000 },
		{ t: 'Fix compressed-air leaks (Panel Cell 3)', d: '2 leaks tagged in the last survey; header at 6.8 bar', kwh: 21000, capex: 60000 },
		{ t: 'Drop air header 6.8 → 6.2 bar', d: 'Each bar ≈ 7 % compressor energy', kwh: 14500, capex: 0 },
		{ t: 'LED high-bays with daylight dimming', d: '44 fittings under the ridge skylights', kwh: 38000, capex: 900000 },
		{ t: 'Climatic-chamber heat recovery', d: 'Recover CCU test-load heat for the office AHU', kwh: 26000, capex: 650000 }
	];
	const TARIFF = 8.9;
</script>

<PageHeader title="Energy & BMS" sub="One view of the three sensor layers the Greater Noida plant runs on — product-embedded, QA lab and shop floor — over BACnet IP/MS/TP, Modbus TCP/RTU, OPC UA and MQTT, with ISO 50001 energy performance tracking.">
	<a class="btn" href="/twin"><Icon name="thermo" size={14} /> Sensors on twin</a>
</PageHeader>

<div class="g4" style="margin-bottom:16px">
	<Kpi i={0} label="Plant demand (main incomer)" value={num(demand?.value ?? plant.demandKw)} unit="kW" icon="zap" tone="cyan" spark={demand?.history.slice(-30)} />
	<Kpi i={1} label="Energy so far today" value={num(todayKwh)} unit="kWh" icon="activity" tone="accent" delta="{num(monthKwh / 1000, 1)} MWh last 30 days" />
	<Kpi i={2} label="EnPI · kWh per unit" value={num(enpi, 0)} unit="kWh" icon="gauge" tone="violet" delta="ISO 50001:2018 baseline" />
	<Kpi i={3} label="Points out of range" value={String(outOfRange.length)} unit="/ {plant.sensors.length}" icon="alert" tone={outOfRange.length ? 'warn' : 'ok'} delta="Compressed air {num(air?.value ?? 0, 1)} bar" deltaTone="muted" />
</div>

<div class="layers">
	{#each LAYERS as l, i (l.id)}
		{@const ss = plant.sensors.filter((s) => s.layer === l.id)}
		<button class="panel layer {l.tone}" class:on={layer === l.id} onclick={() => (layer = layer === l.id ? 'all' : l.id)} style="--i:{i}">
			<div class="row between"><h3>{l.title}</h3><span class="pill pill-{l.tone}">{ss.length} live points</span></div>
			<p>{l.blurb}</p>
			<ul>{#each l.items as it (it)}<li>{it}</li>{/each}</ul>
			<div class="protos">{#each [...new Set(ss.map((s) => s.protocol))] as p (p)}<span class="mono">{p}</span>{/each}</div>
		</button>
		{#if i < LAYERS.length - 1}<span class="arrow" aria-hidden="true"><Icon name="arrow" size={16} /></span>{/if}
	{/each}
</div>

<div class="panel flush" style="margin-top:16px">
	<div class="panel-head pad">
		<div><h3>BMS point list</h3><p>Live values every 2 s · click a layer card above to filter</p></div>
		<div class="row wrap">
			<div class="tabs" role="group" aria-label="Layer">
				{#each [['all', 'All layers'], ['product', 'Product'], ['lab', 'Lab'], ['floor', 'Floor']] as [id, l] (id)}<button aria-pressed={layer === id} onclick={() => (layer = id as typeof layer)}>{l}</button>{/each}
			</div>
			<select class="select" style="width:150px" bind:value={proto} aria-label="Protocol"><option value="all">All protocols</option>{#each protocols as p (p)}<option>{p}</option>{/each}</select>
		</div>
	</div>
	<div class="table-wrap">
		<table class="table">
			<thead><tr><th>Tag</th><th>Point</th><th>Zone</th><th>Protocol</th><th>Trend</th><th class="r">Value</th><th>Range</th><th>Status</th></tr></thead>
			<tbody>
				{#each rows as s (s.id)}
					{@const out = s.value > s.hi || s.value < s.lo}
					<tr>
						<td class="mono">{s.tag}</td>
						<td><strong>{s.name}</strong></td>
						<td><a class="t-accent" href="/twin?zone={s.zone}">{zoneById(s.zone)?.code}</a></td>
						<td class="fine">{s.protocol}</td>
						<td style="width:110px"><Spark values={s.history.slice(-36)} tone={out ? 'alert' : s.layer === 'lab' ? 'violet' : s.layer === 'product' ? 'accent' : 'cyan'} /></td>
						<td class="r num"><b class:t-alert={out}>{s.unit === 'state' ? (s.value ? 'LEAK' : 'Dry') : num(s.value, s.jitter < 1 ? 2 : 0)}</b> <span class="fine">{s.unit === 'state' ? '' : s.unit}</span></td>
						<td class="fine num">{s.unit === 'state' ? '—' : `${num(s.lo)}–${num(s.hi)}`}</td>
						<td><span class="pill {out ? 'pill-alert' : 'pill-ok'}"><span class="dot"></span>{out ? 'Alarm' : 'Normal'}</span></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<div class="g3" style="margin-top:16px">
	<div class="panel">
		<div class="panel-head"><div><h3>Live load by zone</h3><p>Machine kW mapped to the twin</p></div></div>
		<EChart option={loadOption} height={280} />
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>Demand trend</h3><p>Main incomer, live</p></div></div>
		<EChart option={demandOption} height={280} />
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>30-day energy</h3><p>Scope 1 {num(scope1, 1)} t · Scope 2 {num(scope2, 1)} tCO₂e</p></div></div>
		<EChart option={dailyOption} height={280} />
	</div>
</div>

<div class="split" style="margin-top:16px">
	<div class="panel flush">
		<div class="panel-head pad"><div><h3>ISO 50001 opportunity register</h3><p>Engineering estimates at ₹{TARIFF}/kWh and {ORG.gridEf} kgCO₂/kWh — validate before investment</p></div></div>
		<div class="table-wrap">
			<table class="table">
				<thead><tr><th>Opportunity</th><th class="r">kWh / yr</th><th class="r">₹ / yr</th><th class="r">tCO₂e / yr</th><th class="r">Payback</th></tr></thead>
				<tbody>
					{#each OPPS as o (o.t)}
						{@const save = o.kwh * TARIFF}
						<tr>
							<td><strong>{o.t}</strong><div class="fine">{o.d}</div></td>
							<td class="r num">{num(o.kwh)}</td>
							<td class="r num">{inr(save, true)}</td>
							<td class="r num">{num((o.kwh * ORG.gridEf) / 1000, 0)}</td>
							<td class="r num">{o.capex ? `${(o.capex / save).toFixed(1)} yr` : 'Immediate'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>Control platforms</h3><p>Fläkt systems the workspace reads from</p></div></div>
		<ul class="plat">
			<li><b>ISYteq 4.0</b><small>Central AHU DDC · BACnet IP, BACnet MS/TP, Modbus TCP/RTU · EN 18031</small><span class="pill pill-violet">Simulated</span></li>
			<li><b>C5-12 microprocessor</b><small>Multi-DENCO 4.3" HMI · sensor averaging, auto-changeover</small><span class="pill pill-violet">Simulated</span></li>
			<li><b>FläktEdge mini-BMS</b><small>Ventilation, chilled water, lighting, room CO₂/occupancy</small><span class="pill pill-violet">Simulated</span></li>
			<li><b>CAREconnect cloud</b><small>Remote telemetry and trend logging</small><span class="pill">Not connected</span></li>
		</ul>
		<a class="btn btn-sm" href="/settings" style="margin-top:12px">Manage integrations</a>
	</div>
</div>

<style>
	.pad {
		padding: 18px 20px 0;
	}
	.layers {
		display: grid;
		grid-template-columns: 1fr auto 1fr auto 1fr;
		gap: 10px;
		align-items: stretch;
	}
	.arrow {
		display: grid;
		place-items: center;
		color: var(--faint);
	}
	.layer {
		text-align: left;
		display: flex;
		flex-direction: column;
		gap: 10px;
		border-top: 3px solid var(--accent);
		transition: transform 160ms, box-shadow 160ms;
	}
	.layer:hover {
		transform: translateY(-2px);
		box-shadow: var(--shadow-2);
	}
	.layer.violet {
		border-top-color: var(--violet);
	}
	.layer.cyan {
		border-top-color: var(--cyan);
	}
	.layer.on {
		outline: 2px solid var(--accent);
	}
	.layer h3 {
		font-size: 14px;
	}
	.layer p {
		font-size: 12.5px;
		color: var(--text-2);
	}
	.layer ul {
		margin: 0;
		padding-left: 16px;
		font-size: 12px;
		color: var(--muted);
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.protos {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin-top: auto;
	}
	.protos span {
		font-size: 10.5px;
		padding: 3px 7px;
		border-radius: 6px;
		background: var(--surface-3);
		color: var(--text-2);
	}
	@media (max-width: 1100px) {
		.layers {
			grid-template-columns: 1fr;
		}
		.arrow {
			transform: rotate(90deg);
		}
	}
	.plat {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.plat li {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 2px 10px;
		padding: 10px 12px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--surface-2);
	}
	.plat b {
		color: var(--text);
		font-size: 13px;
	}
	.plat small {
		grid-column: 1;
		font-size: 11.5px;
		color: var(--muted);
	}
	.plat .pill {
		grid-row: 1 / 3;
		grid-column: 2;
		align-self: center;
	}
</style>
