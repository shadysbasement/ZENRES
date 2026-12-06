<script lang="ts">
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Kpi from '$lib/components/ui/Kpi.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import EChart from '$lib/components/charts/EChart.svelte';
	import { plant } from '$lib/flakt/store.svelte';
	import { DAILY, MATERIAL_EF, ORG, PRODUCTS, productById } from '$lib/flakt/data';
	import { kg, num } from '$lib/format';

	const KEYS = ['steel', 'aluminium', 'copper', 'insulation', 'electronics', 'other'] as const;
	const pcf = PRODUCTS.map((p) => ({ p, c: plant.carbonPerUnit(p.id) }));
	const pcfOption = {
		tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => `${num(v)} kg` },
		legend: { data: [...KEYS.map((k) => k[0].toUpperCase() + k.slice(1)), 'Assembly energy'], left: 0, right: 0 },
		grid: { left: 6, right: 10, top: 58, bottom: 4, containLabel: true },
		xAxis: { type: 'category', data: PRODUCTS.map((p) => p.name) },
		yAxis: { type: 'value', axisLabel: { formatter: (v: number) => `${v / 1000} t` } },
		series: [
			...KEYS.map((k) => ({ name: k[0].toUpperCase() + k.slice(1), type: 'bar', stack: 'pcf', data: pcf.map(({ c }) => Math.round(c.parts.find((x) => x.k === k)?.v ?? 0)) })),
			{ name: 'Assembly energy', type: 'bar', stack: 'pcf', data: pcf.map(({ c }) => Math.round(c.energy)), itemStyle: { borderRadius: [4, 4, 0, 0] } }
		]
	};

	// Plant inventory over the last 30 days.
	const kwh = DAILY.reduce((s, d) => s + d.kwh, 0);
	const s1 = DAILY.reduce((s, d) => s + d.dieselL * 2.68 + d.lpgKg * 2.98, 0) / 1000;
	const s2 = (kwh * ORG.gridEf) / 1000;
	const s3m = $derived(plant.workOrders.filter((w) => w.stage === 'dispatched' || w.done > 0).reduce((s, w) => s + plant.carbonPerUnit(w.product).materials * w.done, 0) / 1000);
	const s3f = $derived(plant.shipments.reduce((s, x) => s + x.kgCo2e, 0) / 1000);
	const scopeOption = $derived({
		tooltip: { trigger: 'item', formatter: '{b}: {c} t ({d}%)' },
		series: [{ type: 'pie', radius: ['55%', '82%'], label: { show: false }, itemStyle: { borderRadius: 5, borderColor: 'transparent', borderWidth: 2 }, data: [
			{ name: 'Scope 1 · DG diesel & brazing LPG', value: +s1.toFixed(1) },
			{ name: 'Scope 2 · grid electricity', value: +s2.toFixed(1) },
			{ name: 'Scope 3.1 · purchased materials', value: +s3m.toFixed(1) },
			{ name: 'Scope 3.4/3.9 · road freight', value: +s3f.toFixed(1) }
		] }]
	});

	// What-if simulator on a selected product.
	let sim = $state('eqm');
	let recycledAl = $state(0);
	let greenSteel = $state(0);
	let solar = $state(0);
	const p = $derived(productById(sim)!);
	const base = $derived(plant.carbonPerUnit(sim));
	const after = $derived.by(() => {
		const steel = p.bom.steel * MATERIAL_EF.steel * (1 - (greenSteel / 100) * 0.7);
		const al = p.bom.aluminium * (MATERIAL_EF.aluminium * (1 - recycledAl / 100) + 4.0 * (recycledAl / 100));
		const rest = base.parts.filter((x) => x.k !== 'steel' && x.k !== 'aluminium').reduce((s, x) => s + x.v, 0);
		const energy = base.energy * (1 - solar / 100);
		return steel + al + rest + energy;
	});

	let q = $state('');
	const units = $derived(
		plant.workOrders
			.flatMap((w) => w.serials.slice(0, w.done).map((s) => ({ s, w })))
			.filter((x) => !q.trim() || `${x.s} ${x.w.customer} ${x.w.model}`.toLowerCase().includes(q.trim().toLowerCase()))
			.slice(0, 40)
	);
</script>

<PageHeader title="Carbon & product passports" sub="Cradle-to-gate footprints for every product line built in Greater Noida, the plant's Scope 1–3 inventory, and a QR digital product passport for each finished unit.">
	<a class="btn" href="/energy"><Icon name="zap" size={14} /> Energy data</a>
</PageHeader>

<div class="g4" style="margin-bottom:16px">
	<Kpi i={0} label="Scope 1 · 30 days" value={num(s1, 1)} unit="tCO₂e" icon="flame" tone="warn" delta="DG set diesel, brazing LPG" deltaTone="muted" />
	<Kpi i={1} label="Scope 2 · 30 days" value={num(s2, 1)} unit="tCO₂e" icon="zap" tone="cyan" delta="{num(kwh / 1000, 1)} MWh × {ORG.gridEf} kg/kWh" deltaTone="muted" />
	<Kpi i={2} label="Scope 3 · materials in built units" value={num(s3m, 0)} unit="tCO₂e" icon="package" tone="violet" />
	<Kpi i={3} label="Passports issued" value={String(plant.workOrders.reduce((s, w) => s + w.done, 0))} icon="qr" tone="ok" delta="One per finished unit" deltaTone="muted" />
</div>

<div class="split">
	<div class="panel">
		<div class="panel-head"><div><h3>Product carbon footprint by line</h3><p>kgCO₂e per unit, cradle-to-gate · materials × emission factor + assembly energy × grid factor</p></div></div>
		<EChart option={pcfOption} height={320} />
		<div class="pcf">
			{#each pcf as x (x.p.id)}
				<div><span>{x.p.name}</span><b class="num">{kg(x.c.total)}</b><small>{x.p.family}</small></div>
			{/each}
		</div>
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>Plant inventory · last 30 days</h3><p>GHG Protocol scopes</p></div></div>
		<EChart option={scopeOption} height={220} />
		<ul class="sc">
			<li><i style="background:var(--accent)"></i>Scope 1 <b class="num">{num(s1, 1)} t</b></li>
			<li><i style="background:var(--cyan)"></i>Scope 2 <b class="num">{num(s2, 1)} t</b></li>
			<li><i style="background:var(--violet)"></i>Scope 3 materials <b class="num">{num(s3m, 0)} t</b></li>
			<li><i style="background:var(--warn)"></i>Scope 3 freight <b class="num">{num(s3f, 1)} t</b></li>
		</ul>
	</div>
</div>

<div class="split" style="margin-top:16px">
	<div class="panel">
		<div class="panel-head">
			<div><h3>Decarbonisation what-if</h3><p>Move the levers to see the effect on one unit's footprint</p></div>
			<select class="select" style="width:200px" bind:value={sim} aria-label="Product">{#each PRODUCTS as x (x.id)}<option value={x.id}>{x.name}</option>{/each}</select>
		</div>
		<div class="sim">
			<div class="levers">
				<label><span>Recycled aluminium fin foil <b>{recycledAl}%</b></span><input type="range" min="0" max="100" step="5" bind:value={recycledAl} /><small>Primary ~{MATERIAL_EF.aluminium} → recycled ~4 kgCO₂e/kg</small></label>
				<label><span>Low-carbon steel share <b>{greenSteel}%</b></span><input type="range" min="0" max="100" step="5" bind:value={greenSteel} /><small>Assumes ~70 % lower factor (scrap-EAF / H-DRI)</small></label>
				<label><span>Assembly energy from rooftop solar <b>{solar}%</b></span><input type="range" min="0" max="100" step="5" bind:value={solar} /><small>Hall roof supports ~580 kWp — see Energy</small></label>
			</div>
			<div class="res">
				<span class="eyebrow">{p.name} · per unit</span>
				<div class="cmp"><span>Today</span><b class="num">{kg(base.total)}</b></div>
				<div class="cmp after"><span>With levers</span><b class="num">{kg(after)}</b></div>
				<div class="delta"><Icon name="leaf" size={16} /> −{num(((base.total - after) / base.total) * 100, 1)}% · saves {kg(base.total - after)} per unit</div>
				<p class="fine">Across the {plant.openWOs.filter((w) => w.product === sim).reduce((s, w) => s + w.qty, 0)} {p.name} units in open orders: <b>{num(((base.total - after) * plant.openWOs.filter((w) => w.product === sim).reduce((s, w) => s + w.qty, 0)) / 1000, 1)} tCO₂e</b> avoided.</p>
			</div>
		</div>
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>Passport readiness</h3><p>What each unit's passport carries</p></div></div>
		<ul class="ready">
			<li><Icon name="check" size={14} />Serial, model, build cell and date</li>
			<li><Icon name="check" size={14} />End-of-line test results (AHRI, AMCA, EN 1886, CCU run)</li>
			<li><Icon name="check" size={14} />Bill-of-materials composition and recyclability</li>
			<li><Icon name="check" size={14} />Cradle-to-gate carbon footprint with method</li>
			<li><Icon name="check" size={14} />Certifications and controls platform</li>
			<li class="todo"><Icon name="clock" size={14} />Third-party verified EPD — needs LCA practitioner sign-off</li>
		</ul>
	</div>
</div>

<div class="panel flush" style="margin-top:16px">
	<div class="panel-head pad">
		<div><h3>Unit passports</h3><p>Every finished unit gets a QR passport — open one to print its label</p></div>
		<div class="search"><Icon name="search" size={14} /><input class="input" placeholder="Search serial, customer, model…" bind:value={q} /></div>
	</div>
	<div class="table-wrap">
		<table class="table">
			<thead><tr><th>Serial</th><th>Model</th><th>Customer</th><th>Order</th><th class="r">Footprint</th><th></th></tr></thead>
			<tbody>
				{#each units as u (u.s)}
					<tr>
						<td class="mono"><strong>{u.s}</strong></td>
						<td>{u.w.model}</td>
						<td>{u.w.customer}</td>
						<td><a class="t-accent mono" href="/production/{u.w.id}">{u.w.id}</a></td>
						<td class="r num">{kg(plant.carbonPerUnit(u.w.product).total)}</td>
						<td class="r"><a class="btn btn-sm" href="/passport/{u.s}"><Icon name="qr" size={13} /> Open</a></td>
					</tr>
				{:else}
					<tr><td colspan="6" class="empty">No finished units match.</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
	<p class="fine method">Method: material masses from the product bill of materials × cradle-to-gate factors (steel {MATERIAL_EF.steel}, aluminium {MATERIAL_EF.aluminium}, copper {MATERIAL_EF.copper}, insulation {MATERIAL_EF.insulation}, electronics {MATERIAL_EF.electronics} kgCO₂e/kg) plus assembly kWh × India grid factor {ORG.gridEf} kgCO₂/kWh. Indicative pilot figures — replace with supplier-specific data and verified LCA before external claims.</p>
</div>

<style>
	.pad {
		padding: 18px 20px 0;
	}
	.pcf {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 8px;
		margin-top: 12px;
	}
	.pcf div {
		display: flex;
		flex-direction: column;
		padding: 10px;
		border-radius: 10px;
		background: var(--surface-2);
		font-size: 12px;
		color: var(--text-2);
	}
	.pcf b {
		font-size: 16px;
		color: var(--text);
	}
	.pcf small {
		font-size: 10.5px;
		color: var(--muted);
	}
	@media (max-width: 1300px) {
		.pcf {
			grid-template-columns: repeat(3, 1fr);
		}
	}
	.sc {
		list-style: none;
		padding: 0;
		margin: 8px 0 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 12.5px;
		color: var(--text-2);
	}
	.sc li {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.sc i {
		width: 10px;
		height: 10px;
		border-radius: 3px;
	}
	.sc b {
		margin-left: auto;
		color: var(--text);
	}
	.sim {
		display: grid;
		grid-template-columns: 1.2fr 1fr;
		gap: 20px;
	}
	@media (max-width: 900px) {
		.sim {
			grid-template-columns: 1fr;
		}
	}
	.levers {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	.levers label {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		color: var(--text-2);
	}
	.levers span {
		display: flex;
		justify-content: space-between;
	}
	.levers b {
		color: var(--text);
	}
	.levers small {
		font-size: 11px;
		color: var(--muted);
	}
	input[type='range'] {
		accent-color: var(--accent);
		width: 100%;
	}
	.res {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 16px;
		border-radius: 14px;
		background: var(--surface-2);
		border: 1px solid var(--border);
	}
	.cmp {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		font-size: 13px;
		color: var(--muted);
	}
	.cmp b {
		font-size: 22px;
		color: var(--text);
	}
	.cmp.after b {
		color: var(--ok);
	}
	.delta {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border-radius: 10px;
		background: var(--ok-soft);
		color: var(--ok);
		font-weight: 600;
		font-size: 13px;
	}
	.ready {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-size: 13px;
		color: var(--text-2);
	}
	.ready li {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.ready :global(svg) {
		color: var(--ok);
	}
	.ready .todo :global(svg) {
		color: var(--warn);
	}
	.search {
		position: relative;
		display: flex;
		align-items: center;
		width: 280px;
		color: var(--faint);
	}
	.search :global(svg) {
		position: absolute;
		left: 11px;
	}
	.search .input {
		padding-left: 32px;
	}
	.method {
		padding: 14px 20px 18px;
		border-top: 1px solid var(--border);
	}
</style>
