<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Kpi from '$lib/components/ui/Kpi.svelte';
	import Drawer from '$lib/components/ui/Drawer.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import EChart from '$lib/components/charts/EChart.svelte';
	import { plant, TEST_LABEL } from '$lib/demo/store.svelte';
	import { TEAM, productById, type Concern, type TestKind, type TestResult } from '$lib/demo/data';
	import { ago, dayTime } from '$lib/format';

	type Field = { k: string; label: string; unit?: string; type: 'n' | 's'; def: number | string; options?: string[] };
	const SPEC: Record<TestKind, { std: string; fields: Field[]; rule: string; judge: (r: Record<string, number | string>) => boolean; products: string[] }> = {
		coil_leak: {
			std: 'AHRI coil line · pneumatic water-immersion',
			products: ['coil', 'cair', 'eqm', 'ccu'],
			fields: [
				{ k: 'pressure_bar', label: 'Charge pressure', unit: 'bar', type: 'n', def: 31.5 },
				{ k: 'hold_min', label: 'Hold time', unit: 'min', type: 'n', def: 10 },
				{ k: 'bubbles', label: 'Bubble trails seen', type: 'n', def: 0 }
			],
			rule: 'Pass when held ≥ 30 bar for ≥ 10 min with zero bubble trails',
			judge: (r) => Number(r.pressure_bar) >= 30 && Number(r.hold_min) >= 10 && Number(r.bubbles) === 0
		},
		fan_amca: {
			std: 'AMCA 210 air performance · AMCA 300 sound',
			products: ['jm', 'jt'],
			fields: [
				{ k: 'airflow_m3h', label: 'Airflow', unit: 'm³/h', type: 'n', def: 40000 },
				{ k: 'static_pa', label: 'Static pressure', unit: 'Pa', type: 'n', def: 600 },
				{ k: 'efficiency_pct', label: 'Total efficiency', unit: '%', type: 'n', def: 78 },
				{ k: 'rpm', label: 'Speed', unit: 'rpm', type: 'n', def: 1450 },
				{ k: 'spl_dba', label: 'Sound pressure', unit: 'dB(A)', type: 'n', def: 84 }
			],
			rule: 'Pass when efficiency ≥ 70 % and sound ≤ 90 dB(A)',
			judge: (r) => Number(r.efficiency_pct) >= 70 && Number(r.spl_dba) <= 90
		},
		ccu_run: {
			std: 'Lab for CCU · 35 °C / 40 %RH functional run',
			products: ['ccu'],
			fields: [
				{ k: 'capacity_kw', label: 'Net capacity', unit: 'kW', type: 'n', def: 120 },
				{ k: 'sat_c', label: 'Supply air temp', unit: '°C', type: 'n', def: 18 },
				{ k: 'rh_pct', label: 'Supply RH', unit: '%', type: 'n', def: 48 },
				{ k: 'sh_k', label: 'EEV superheat', unit: 'K', type: 'n', def: 6 },
				{ k: 'eer', label: 'EER', type: 'n', def: 3.4 }
			],
			rule: 'Pass when superheat is 4–9 K and EER ≥ 3.2',
			judge: (r) => Number(r.sh_k) >= 4 && Number(r.sh_k) <= 9 && Number(r.eer) >= 3.2
		},
		casing_leak: {
			std: 'Eurovent / EN 1886 casing leakage at −400 Pa',
			products: ['eqm', 'cair'],
			fields: [
				{ k: 'class', label: 'Leakage class', type: 's', def: 'L1', options: ['L1', 'L2', 'L3'] },
				{ k: 'leak_ls_m2', label: 'Leakage', unit: 'l/s·m²', type: 'n', def: 0.15 },
				{ k: 'test_pa', label: 'Test pressure', unit: 'Pa', type: 'n', def: -400 },
				{ k: 'deflection', label: 'Casing deflection', type: 's', def: 'D1', options: ['D1', 'D2', 'D3'] }
			],
			rule: 'Pass at class L1 or L2 (≤ 0.44 l/s·m² at −400 Pa)',
			judge: (r) => (r.class === 'L1' || r.class === 'L2') && Number(r.leak_ls_m2) <= 0.44
		}
	};
	const KINDS = Object.keys(SPEC) as TestKind[];

	let tab = $state<'all' | TestKind>('all');
	let open = $state(false);
	let kind = $state<TestKind>('coil_leak');
	let wo = $state('');
	let ref = $state('');
	let operator = $state('Sample test technician');
	let note = $state('');
	let readings = $state<Record<string, number | string>>({});
	let override = $state<TestResult | ''>('');

	const eligible = $derived(plant.workOrders.filter((w) => SPEC[kind].products.includes(w.product) && w.stage !== 'dispatched'));
	$effect(() => {
		const k = kind;
		untrack(() => (readings = Object.fromEntries(SPEC[k].fields.map((f) => [f.k, f.def]))));
	});
	$effect(() => {
		if (!eligible.some((w) => w.id === untrack(() => wo))) wo = eligible[0]?.id ?? '';
	});
	$effect(() => {
		const id = wo;
		untrack(() => {
			const w = plant.wo(id);
			if (w) ref = w.serials[Math.min(w.done, w.serials.length - 1)] ?? '';
		});
	});
	const auto = $derived<TestResult>(SPEC[kind].judge(readings) ? 'pass' : 'fail');

	onMount(() => {
		const q = page.url.searchParams;
		if (q.get('new') === '1') {
			const w = q.get('wo') && plant.wo(q.get('wo')!);
			if (w) {
				const k = KINDS.find((k) => SPEC[k].products.includes(w.product));
				if (k) kind = k;
				setTimeout(() => (wo = w.id));
			}
			open = true;
		}
	});

	function save(e: SubmitEvent) {
		e.preventDefault();
		if (!ref.trim()) return;
		plant.recordTest(kind, ref.trim(), wo || undefined, $state.snapshot(readings), override || auto, operator, note.trim() || undefined);
		open = false;
		note = '';
		override = '';
	}

	const rows = $derived(plant.tests.filter((t) => tab === 'all' || t.kind === tab));
	const recent = $derived(plant.tests.filter((t) => plant.now - t.at < 7 * 86400e3 && t.result !== 'running'));
	const fails = $derived(recent.filter((t) => t.result === 'fail').length);
	const fpyBy = $derived(
		KINDS.map((k) => {
			const xs = plant.tests.filter((t) => t.kind === k && t.result !== 'running');
			return { k, n: xs.length, fpy: xs.length ? (xs.filter((t) => t.result === 'pass').length / xs.length) * 100 : 100 };
		})
	);
	const fpyOption = $derived({
		tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v.toFixed(1)}%` },
		grid: { left: 6, right: 16, top: 10, bottom: 4, containLabel: true },
		xAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
		yAxis: { type: 'category', data: fpyBy.map((x) => TEST_LABEL[x.k].replace(' test', '')) },
		series: [{ type: 'bar', data: fpyBy.map((x) => +x.fpy.toFixed(1)), barWidth: 14, itemStyle: { borderRadius: 7 }, label: { show: true, position: 'insideRight', formatter: '{c}%', color: '#fff', fontSize: 11 } }]
	});

	const STATUS: Concern['status'][] = ['open', 'containment', 'root_cause', 'closed'];
	const SL = { open: 'Open', containment: 'Containment', root_cause: 'Root cause', closed: 'Closed' };
	const SC = { open: 'pill-alert', containment: 'pill-warn', root_cause: 'pill-violet', closed: 'pill-ok' };
	const next = (s: Concern['status']) => STATUS[Math.min(STATUS.indexOf(s) + 1, STATUS.length - 1)];
	let newConcern = $state({ board: 'internal' as Concern['board'], title: '', source: '', owner: 'Sample coil engineer' });
	function addConcern(e: SubmitEvent) {
		e.preventDefault();
		if (!newConcern.title.trim()) return;
		plant.addConcern({ ...newConcern, title: newConcern.title.trim(), source: newConcern.source.trim() || 'Shop floor' });
		newConcern.title = '';
		newConcern.source = '';
	}
	const fmt = (v: number | string) => (typeof v === 'number' ? v.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : v);
</script>

<PageHeader title="Quality Lab" sub="Coil immersion leak tests, AMCA 210/300 fan tests, close-control unit run tests in the Lab for CCU and EN 1886 casing leakage — with the Customer Concern Room's Top-5 boards.">
	<button class="btn btn-primary" onclick={() => (open = true)}><Icon name="plus" size={14} /> Record test</button>
</PageHeader>

<div class="g4" style="margin-bottom:16px">
	<Kpi i={0} label="First-pass yield" value="{(plant.fpy * 100).toFixed(1)}%" icon="flask" tone={plant.fpy < 0.9 ? 'warn' : 'ok'} delta="All recorded tests" />
	<Kpi i={1} label="Tests · last 7 days" value={String(recent.length)} icon="activity" tone="accent" />
	<Kpi i={2} label="Failures · last 7 days" value={String(fails)} icon="alert" tone={fails ? 'alert' : 'ok'} delta={fails ? 'Rework routed back to cell' : 'No rework'} deltaTone="muted" />
	<Kpi i={3} label="Open concerns" value={String(plant.concerns.filter((c) => c.status !== 'closed').length)} icon="target" tone="violet" delta="Internal + customer Top-5" />
</div>

<div class="split">
	<div class="panel flush">
		<div class="panel-head pad">
			<div><h3>Test records</h3><p>Newest first · results feed FPY, concerns and unit passports</p></div>
			<div class="tabs" role="tablist" aria-label="Test type">
				<button role="tab" aria-selected={tab === 'all'} onclick={() => (tab = 'all')}>All</button>
				{#each KINDS as k (k)}<button role="tab" aria-selected={tab === k} onclick={() => (tab = k)}>{TEST_LABEL[k].replace(' test', '').replace('Coil immersion leak', 'Coil leak')}</button>{/each}
			</div>
		</div>
		<div class="table-wrap">
			<table class="table">
				<thead><tr><th>Test</th><th>Unit / ref</th><th>Readings</th><th>Result</th><th>Operator</th><th>When</th></tr></thead>
				<tbody>
					{#each rows as t (t.id)}
						<tr>
							<td><strong>{TEST_LABEL[t.kind]}</strong><div class="fine mono">{t.id}</div></td>
							<td class="mono">{t.ref}{#if t.wo}<div class="fine"><a href="/production/{t.wo}" class="t-accent">{t.wo}</a></div>{/if}</td>
							<td>
								<div class="rd">{#each Object.entries(t.readings) as [k, v] (k)}<span><small>{k.replace(/_/g, ' ')}</small>{fmt(v)}</span>{/each}</div>
								{#if t.note}<div class="fine t-warn">{t.note}</div>{/if}
							</td>
							<td><span class="pill {t.result === 'pass' ? 'pill-ok' : t.result === 'fail' ? 'pill-alert' : 'pill-violet'}">{#if t.result === 'running'}<span class="dot"></span>{/if}{t.result}</span></td>
							<td>{t.operator}</td>
							<td class="fine">{ago(t.at, plant.now)}</td>
						</tr>
					{:else}
						<tr><td colspan="6" class="empty">No tests of this type yet.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
	<div class="stack">
		<div class="panel">
			<div class="panel-head"><div><h3>First-pass yield by test</h3><p>Share of tests passing first time</p></div></div>
			<EChart option={fpyOption} height={170} />
		</div>
		<div class="panel">
			<div class="panel-head"><div><h3>Test capability on site</h3></div></div>
			<ul class="cap">
				{#each KINDS as k (k)}<li><Icon name="check" size={14} /><span><b>{TEST_LABEL[k]}</b><small>{SPEC[k].std} — {SPEC[k].rule}</small></span></li>{/each}
			</ul>
		</div>
	</div>
</div>

<div class="panel" style="margin-top:16px">
	<div class="panel-head">
		<div><h3>Customer Concern Room · Top-5 boards</h3><p>The glass-walled war room on the shop floor, digitised. Click a status to move a concern forward.</p></div>
	</div>
	<div class="g2">
		{#each [['internal', 'Internal Top 5'], ['customer', 'Customer Top 5']] as [b, title] (b)}
			<div class="board">
				<h4>{title}</h4>
				{#each plant.concerns.filter((c) => c.board === b).sort((x, y) => Number(x.status === 'closed') - Number(y.status === 'closed') || x.rank - y.rank) as c, i (c.id)}
					<div class="concern" class:closed={c.status === 'closed'}>
						<span class="rank">{i + 1}</span>
						<div class="grow"><strong>{c.title}</strong><small>{c.source} · {c.owner} · opened {ago(c.opened, plant.now)}</small></div>
						<button class="pill {SC[c.status]}" onclick={() => plant.setConcern(c.id, next(c.status))} title={c.status === 'closed' ? 'Closed' : `Move to ${SL[next(c.status)]}`} disabled={c.status === 'closed'}>{SL[c.status]}{#if c.status !== 'closed'} →{/if}</button>
					</div>
				{/each}
			</div>
		{/each}
	</div>
	<form class="addc" onsubmit={addConcern}>
		<select class="select" bind:value={newConcern.board} aria-label="Board"><option value="internal">Internal</option><option value="customer">Customer</option></select>
		<input class="input grow" placeholder="New concern…" bind:value={newConcern.title} aria-label="Concern" />
		<input class="input" placeholder="Source (cell, site…)" bind:value={newConcern.source} aria-label="Source" />
		<select class="select" bind:value={newConcern.owner} aria-label="Owner">{#each TEAM as p (p.id)}<option>{p.name}</option>{/each}</select>
		<button class="btn" type="submit" disabled={!newConcern.title.trim()}>Add</button>
	</form>
</div>

<Drawer {open} title="Record a test" eyebrow={SPEC[kind].std} onclose={() => (open = false)} width={520}>
	<form id="test-form" class="form-grid" onsubmit={save}>
		<div class="field full"><span class="label">Test type</span>
			<div class="tabs" role="group" aria-label="Test type">{#each KINDS as k (k)}<button type="button" aria-pressed={kind === k} onclick={() => (kind = k)}>{TEST_LABEL[k].replace(' test', '').replace('Coil immersion leak', 'Coil leak')}</button>{/each}</div>
		</div>
		<label class="field"><span class="label">Work order</span>
			<select class="select" bind:value={wo}>
				{#each eligible as w (w.id)}<option value={w.id}>{w.id} · {productById(w.product)?.name}</option>{/each}
				<option value="">— none —</option>
			</select>
		</label>
		<label class="field"><span class="label">Unit serial / ref *</span><input class="input mono" bind:value={ref} required /></label>
		{#each SPEC[kind].fields as f (f.k)}
			<label class="field"><span class="label">{f.label}{f.unit ? ` (${f.unit})` : ''}</span>
				{#if f.options}
					<select class="select" bind:value={readings[f.k]}>{#each f.options as o (o)}<option>{o}</option>{/each}</select>
				{:else}
					<input class="input" type="number" step="any" bind:value={readings[f.k]} />
				{/if}
			</label>
		{/each}
		<label class="field"><span class="label">Operator</span><select class="select" bind:value={operator}>{#each TEAM as p (p.id)}<option>{p.name}</option>{/each}</select></label>
		<label class="field full"><span class="label">Note</span><textarea class="textarea" bind:value={note} placeholder="Observations, rework instructions…"></textarea></label>
		<div class="full verdict {override || auto}">
			<Icon name={(override || auto) === 'pass' ? 'check' : 'alert'} size={16} />
			<div class="grow"><b>Result: {(override || auto).toUpperCase()}</b><small>{SPEC[kind].rule}{override ? ' · manual override' : ' · computed automatically'}</small></div>
			<select class="select sm" bind:value={override} aria-label="Override result"><option value="">Auto</option><option value="pass">Pass</option><option value="fail">Fail</option></select>
		</div>
	</form>
	{#snippet footer()}
		<button class="btn" onclick={() => (open = false)}>Cancel</button>
		<button class="btn btn-primary" type="submit" form="test-form">Save result</button>
	{/snippet}
</Drawer>

<style>
	.pad {
		padding: 18px 20px 0;
	}
	.rd {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		font-size: 12.5px;
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}
	.rd span {
		display: flex;
		flex-direction: column;
	}
	.rd small {
		font-size: 10px;
		color: var(--muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.cap {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.cap li {
		display: flex;
		gap: 10px;
		font-size: 12.5px;
	}
	.cap :global(svg) {
		color: var(--ok);
		margin-top: 2px;
	}
	.cap span {
		display: flex;
		flex-direction: column;
	}
	.cap b {
		color: var(--text);
	}
	.cap small {
		color: var(--muted);
		font-size: 11.5px;
	}
	.board {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.board h4 {
		font-size: 12px;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
		margin-bottom: 4px;
	}
	.concern {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 12px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--surface-2);
	}
	.concern.closed {
		opacity: 0.55;
	}
	.rank {
		width: 26px;
		height: 26px;
		border-radius: 8px;
		display: grid;
		place-items: center;
		font-weight: 700;
		font-size: 12px;
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--text);
		flex: none;
	}
	.concern .grow {
		display: flex;
		flex-direction: column;
	}
	.concern strong {
		font-size: 13px;
		color: var(--text);
		font-weight: 600;
	}
	.concern small {
		font-size: 11.5px;
		color: var(--muted);
	}
	.concern button.pill {
		cursor: pointer;
	}
	.addc {
		display: flex;
		gap: 8px;
		margin-top: 14px;
		flex-wrap: wrap;
	}
	.addc .select {
		width: auto;
	}
	.addc .input:not(.grow) {
		width: 200px;
	}
	.verdict {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px;
		border-radius: 12px;
		background: var(--ok-soft);
		color: var(--ok);
	}
	.verdict.fail {
		background: var(--alert-soft);
		color: var(--alert);
	}
	.verdict .grow {
		display: flex;
		flex-direction: column;
	}
	.verdict small {
		color: var(--text-2);
		font-size: 11.5px;
	}
	.select.sm {
		width: 100px;
		height: 32px;
	}
</style>
