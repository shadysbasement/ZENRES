<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Drawer from '$lib/components/ui/Drawer.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import Kpi from '$lib/components/ui/Kpi.svelte';
	import { plant } from '$lib/demo/store.svelte';
	import { PRODUCTS, STAGES, TEAM, productById, type Priority, type Stage } from '$lib/demo/data';
	import { day, dueIn, num } from '$lib/format';

	let view = $state<'board' | 'table'>('board');
	let q = $state('');
	let product = $state('all');
	let showDone = $state(false);
	let open = $state(false);

	const blank = () => ({ customer: '', project: '', city: 'Delhi', product: 'eqm', model: 'air handling unit 18-12', qty: 4, priority: 'normal' as Priority, owner: 'Sample AHU lead', dueDays: 21 });
	let form = $state(blank());
	const MODELS: Record<string, string[]> = {
		eqm: ['air handling unit 12-09 FAHU', 'air handling unit 15-12', 'air handling unit 18-12', 'air handling unit 21-15'],
		cair: ['hygienic air handling unit 18-15 hygienic', 'hygienic air handling unit 24-18', 'hygienic air handling unit 30-21 hygienic'],
		ccu: ['close-control unit F 60 A', 'close-control unit F 120 A', 'close-control unit F 160 W'],
		jm: ['axial fan unit 1000 mm', 'axial fan unit 1600 mm', 'long-case axial fan 1250 mm'],
		jt: ['jet fan unit 315', 'jet fan unit 400 reversible'],
		coil: ['4-row Cu/Al 3/8" coil', '6-row Cu/Al 3/8" coil', '8-row Cu/Al 1/2" coil']
	};
	$effect(() => {
		if (!MODELS[form.product].includes(form.model)) form.model = MODELS[form.product][0];
	});

	onMount(() => {
		if (page.url.searchParams.get('new') === '1') open = true;
		view = (localStorage.getItem('zr-prod-view') as 'board' | 'table') ?? 'board';
	});
	$effect(() => {
		localStorage.setItem('zr-prod-view', view);
	});

	const list = $derived(
		plant.workOrders.filter((w) => {
			if (!showDone && w.stage === 'dispatched') return false;
			if (product !== 'all' && w.product !== product) return false;
			const t = q.trim().toLowerCase();
			return !t || `${w.id} ${w.customer} ${w.project} ${w.model} ${w.city}`.toLowerCase().includes(t);
		})
	);
	const cols = $derived(STAGES.filter((s) => showDone || s.id !== 'dispatched').map((s) => ({ ...s, items: list.filter((w) => w.stage === s.id) })));
	const units = $derived(plant.openWOs.reduce((s, w) => s + w.qty, 0));
	const doneUnits = $derived(plant.openWOs.reduce((s, w) => s + w.done, 0));
	const shipped = $derived(plant.workOrders.filter((w) => w.stage === 'dispatched'));

	let dragId = $state<string | null>(null);
	function drop(stage: Stage) {
		if (dragId) plant.setStage(dragId, stage);
		dragId = null;
	}
	function submit(e: SubmitEvent) {
		e.preventDefault();
		if (!form.customer.trim() || form.qty < 1) return;
		const id = plant.createWO({ ...form, customer: form.customer.trim(), project: form.project.trim() || 'New project' });
		open = false;
		form = blank();
		goto(`/production/${id}`);
	}
	const PRI = { normal: '', high: 'pill-warn', critical: 'pill-alert' } as const;
</script>

<PageHeader title="Production" sub="Every order from engineering release through sheet metal, coil, assembly, test and dispatch. Drag cards between stages or advance them one step at a time.">
	<a class="btn" href="/twin?zone=ahu1"><Icon name="cube" size={14} /> See on twin</a>
	<button class="btn btn-primary" onclick={() => (open = true)}><Icon name="plus" size={14} /> New work order</button>
</PageHeader>

<p class="fine">Priority = business urgency. Delivery health = schedule status (on track, watch, or late). Both are sample assessments.</p>

<div class="g4" style="margin-bottom:16px">
	<Kpi i={0} label="Open work orders" value={String(plant.openWOs.length)} icon="clipboard" delta="{units} units in the pipeline" />
	<Kpi i={1} label="Units complete" value={num(doneUnits)} unit="/ {num(units)}" icon="check" tone="ok" />
	<Kpi i={2} label="At risk" value={String(plant.atRisk.length)} icon="alert" tone={plant.atRisk.length ? 'warn' : 'ok'} delta="Late or tight against remaining stages" deltaTone="muted" />
	<Kpi i={3} label="Dispatched orders" value={String(shipped.length)} unit="· {shipped.reduce((s, w) => s + w.qty, 0)} units" icon="truck" tone="cyan" delta="Last 30 days" href="/dispatch" />
</div>

<div class="toolbar">
	<div class="search"><Icon name="search" size={14} /><input class="input" placeholder="Search order, customer, model, city…" bind:value={q} /></div>
	<select class="select" bind:value={product} aria-label="Product line">
		<option value="all">All product lines</option>
		{#each PRODUCTS as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
	</select>
	<label class="chk"><input type="checkbox" bind:checked={showDone} /> Show dispatched</label>
	<div class="tabs" role="group" aria-label="View" style="margin-left:auto">
		<button aria-pressed={view === 'board'} onclick={() => (view = 'board')}><Icon name="grid" size={13} /> Board</button>
		<button aria-pressed={view === 'table'} onclick={() => (view = 'table')}><Icon name="menu" size={13} /> Table</button>
	</div>
</div>

{#if view === 'board'}
	<div class="board">
		{#each cols as c (c.id)}
			<section class="col" role="list" aria-label={c.label} ondragover={(e) => e.preventDefault()} ondrop={() => drop(c.id)}>
				<header><span>{c.label}</span><span class="cnt">{c.items.length}</span></header>
				{#each c.items as w (w.id)}
					{@const due = dueIn(w.due, plant.now)}
					{@const risk = plant.risk(w)}
					<article class="card wo" class:late={risk === 'late'} class:watch={risk === 'watch'} draggable="true" ondragstart={() => (dragId = w.id)} role="listitem">
						<a href="/production/{w.id}" class="top">
							<span class="mono id">{w.id}</span>
							{#if w.priority !== 'normal'}<span class="pill {PRI[w.priority]}">{w.priority}</span>{/if}
						</a>
						<strong>{w.customer}</strong>
						<small>{w.qty} × {w.model}</small>
						<div class="row prog"><div class="bar grow" class:ok={w.done === w.qty}><span style="width:{(w.done / w.qty) * 100}%"></span></div><span class="num fine">{w.done}/{w.qty}</span></div>
						<div class="row between foot">
							<span class="t-{due.tone} fine">{w.stage === 'dispatched' ? 'Shipped' : due.label}</span>
							{#if w.stage !== 'dispatched'}<button class="btn btn-sm adv" onclick={() => plant.advance(w.id)} title="Advance to next stage">Advance <Icon name="arrow" size={12} /></button>{/if}
						</div>
					</article>
				{:else}
					<p class="none">Nothing here</p>
				{/each}
			</section>
		{/each}
	</div>
{:else}
	<div class="panel flush">
		<div class="table-wrap">
			<table class="table">
				<thead><tr><th>Order</th><th>Customer · project</th><th>Product</th><th class="r">Qty</th><th>Progress</th><th>Stage</th><th>Due</th><th>Owner</th><th></th></tr></thead>
				<tbody>
					{#each list as w (w.id)}
						{@const due = dueIn(w.due, plant.now)}
						<tr class="clickable" onclick={() => goto(`/production/${w.id}`)}>
							<td class="mono"><strong>{w.id}</strong></td>
							<td><strong>{w.customer}</strong><div class="fine">{w.project} · {w.city}</div></td>
							<td>{productById(w.product)?.name}<div class="fine">{w.model}</div></td>
							<td class="r num">{w.qty}</td>
							<td style="min-width:120px"><div class="row"><div class="bar grow"><span style="width:{(w.done / w.qty) * 100}%"></span></div><span class="num fine">{w.done}</span></div></td>
							<td><span class="pill pill-accent">{STAGES.find((s) => s.id === w.stage)?.label}</span></td>
							<td><span class="t-{due.tone}">{day(w.due)}</span><div class="fine">{w.stage === 'dispatched' ? 'Shipped' : due.label}</div></td>
							<td>{w.owner}</td>
							<td class="r">{#if w.stage !== 'dispatched'}<button class="btn btn-sm" onclick={(e) => { e.stopPropagation(); plant.advance(w.id); }}>Advance</button>{/if}</td>
						</tr>
					{:else}
						<tr><td colspan="9" class="empty">No orders match.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
{/if}

<Drawer {open} title="New work order" eyebrow="Release to engineering" onclose={() => (open = false)} width={520}>
	<form id="wo-form" class="form-grid" onsubmit={submit}>
		<label class="field full"><span class="label">Customer *</span><input class="input" bind:value={form.customer} required placeholder="e.g. Sample Pharma A" /></label>
		<label class="field full"><span class="label">Project</span><input class="input" bind:value={form.project} placeholder="e.g. Pharma block HVAC retrofit" /></label>
		<label class="field"><span class="label">Site city</span><input class="input" bind:value={form.city} /></label>
		<label class="field"><span class="label">Owner</span>
			<select class="select" bind:value={form.owner}>{#each TEAM.filter((t) => t.access !== 'operator') as p (p.id)}<option>{p.name}</option>{/each}</select>
		</label>
		<label class="field"><span class="label">Product line</span>
			<select class="select" bind:value={form.product}>{#each PRODUCTS as p (p.id)}<option value={p.id}>{p.name} — {p.family}</option>{/each}</select>
		</label>
		<label class="field"><span class="label">Model</span>
			<select class="select" bind:value={form.model}>{#each MODELS[form.product] as m (m)}<option>{m}</option>{/each}</select>
		</label>
		<label class="field"><span class="label">Quantity</span><input class="input" type="number" min="1" max="500" bind:value={form.qty} /></label>
		<label class="field"><span class="label">Due in (days)</span><input class="input" type="number" min="1" max="365" bind:value={form.dueDays} /></label>
		<div class="field full"><span class="label">Priority</span>
			<div class="tabs" role="group" aria-label="Priority">{#each ['normal', 'high', 'critical'] as p (p)}<button type="button" aria-pressed={form.priority === p} onclick={() => (form.priority = p as Priority)}>{p}</button>{/each}</div>
		</div>
		<div class="full est">
			{#if productById(form.product)}
				{@const p = productById(form.product)!}
				<span>Routing: {p.cell === 'coil' ? 'Engineering → Coil → Test → Packing' : p.cell === 'fab' ? 'Engineering → Sheet metal → Assembly (fab bay) → AMCA test → Packing' : 'Engineering → Sheet metal → Coil → Assembly → Test → Packing'}</span>
				<span>Estimated build time ≈ <b>{num(p.taktH * form.qty)} h</b> · embodied ≈ <b>{num((plant.carbonPerUnit(form.product).total * form.qty) / 1000, 1)} tCO₂e</b></span>
			{/if}
		</div>
	</form>
	{#snippet footer()}
		<button class="btn" onclick={() => (open = false)}>Cancel</button>
		<button class="btn btn-primary" type="submit" form="wo-form" disabled={!form.customer.trim()}>Release order</button>
	{/snippet}
</Drawer>

<style>
	.toolbar {
		display: flex;
		gap: 10px;
		align-items: center;
		margin-bottom: 14px;
		flex-wrap: wrap;
	}
	.search {
		position: relative;
		display: flex;
		align-items: center;
		width: 300px;
		color: var(--faint);
	}
	.search :global(svg) {
		position: absolute;
		left: 11px;
	}
	.search .input {
		padding-left: 32px;
	}
	.toolbar .select {
		width: 200px;
	}
	.chk {
		display: flex;
		gap: 6px;
		align-items: center;
		font-size: 12.5px;
		color: var(--text-2);
	}
	.tabs button {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.board {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(240px, 1fr);
		gap: 12px;
		overflow-x: auto;
		padding-bottom: 8px;
	}
	.col {
		background: var(--surface-3);
		border: 1px solid var(--border);
		border-radius: 14px;
		padding: 10px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-height: 420px;
	}
	.col header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 2px 4px 4px;
		font-size: 12px;
		font-weight: 650;
		color: var(--text);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	.cnt {
		min-width: 22px;
		height: 20px;
		border-radius: 99px;
		display: grid;
		place-items: center;
		background: var(--surface);
		font-size: 11px;
		color: var(--muted);
	}
	.wo {
		padding: 11px 12px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		cursor: grab;
		box-shadow: var(--shadow-1);
		border-left: 3px solid var(--accent);
		transition: transform 150ms, box-shadow 150ms;
	}
	.wo:hover {
		transform: translateY(-1px);
		box-shadow: var(--shadow-2);
	}
	.wo.watch {
		border-left-color: var(--warn);
	}
	.wo.late {
		border-left-color: var(--alert);
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.id {
		font-size: 11.5px;
		color: var(--accent);
		font-weight: 600;
	}
	.wo strong {
		font-size: 13.5px;
		color: var(--text);
	}
	.wo small {
		font-size: 11.5px;
		color: var(--muted);
	}
	.prog {
		margin-top: 4px;
	}
	.foot {
		margin-top: 2px;
	}
	.adv {
		height: 26px;
		padding: 0 9px;
		font-size: 11.5px;
	}
	.none {
		font-size: 12px;
		color: var(--faint);
		text-align: center;
		padding: 18px 0;
	}
	.est {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 12px;
		border-radius: 10px;
		background: var(--accent-soft);
		font-size: 12px;
		color: var(--text-2);
	}
	.est b {
		color: var(--text);
	}
	.tabs button {
		text-transform: capitalize;
	}
</style>
