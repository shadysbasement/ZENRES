<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Kpi from '$lib/components/ui/Kpi.svelte';
	import Drawer from '$lib/components/ui/Drawer.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { plant } from '$lib/flakt/store.svelte';
	import type { Material } from '$lib/flakt/data';
	import { ago, inr, num } from '$lib/format';

	let q = $state('');
	let cat = $state('all');
	onMount(() => (q = page.url.searchParams.get('q') ?? ''));

	const CATS: Record<Material['category'], string> = { sheet: 'Sheet', coil: 'Fin foil', tube: 'Copper tube', fan: 'EC fans', insulation: 'Insulation', electrical: 'Controls', consumable: 'Consumables', filter: 'Filters' };
	const rows = $derived(plant.materials.filter((m) => (cat === 'all' || m.category === cat) && (!q.trim() || `${m.sku} ${m.name} ${m.location} ${m.supplier}`.toLowerCase().includes(q.trim().toLowerCase()))));
	const value = $derived(plant.materials.reduce((s, m) => s + m.qty * m.unitCost, 0));
	const carbon = $derived(plant.materials.reduce((s, m) => s + m.qty * m.ef, 0));
	const openPrs = $derived(plant.prs.filter((p) => p.status !== 'received'));

	let mv = $state<{ id: string; dir: 1 | -1 } | null>(null);
	let qty = $state(0);
	let reason = $state('');
	const mat = $derived(mv ? plant.materials.find((m) => m.id === mv!.id) : undefined);
	function openMove(id: string, dir: 1 | -1) {
		const m = plant.materials.find((x) => x.id === id);
		mv = { id, dir };
		qty = m ? Math.max(1, Math.round((m.max - m.reorder) / 10)) : 1;
		reason = dir < 0 ? 'Issued to ' + (plant.openWOs[0]?.id ?? 'production') : 'GRN against supplier invoice';
	}
	function commit(e: SubmitEvent) {
		e.preventDefault();
		if (!mv || qty <= 0) return;
		plant.moveStock(mv.id, mv.dir * qty, reason || (mv.dir < 0 ? 'Issue' : 'Receipt'));
		mv = null;
	}
	const locs = $derived(
		Object.entries(
			plant.materials.reduce<Record<string, { fill: number; n: number; low: boolean }>>((acc, m) => {
				const k = m.location;
				const e = (acc[k] ??= { fill: 0, n: 0, low: false });
				e.fill += Math.min(1, m.qty / m.max);
				e.n++;
				e.low ||= m.qty < m.reorder;
				return acc;
			}, {})
		).sort(([a], [b]) => a.localeCompare(b))
	);
</script>

<PageHeader title="Stores & materials" sub="Kanban racking on the shop floor (aisles E1a–E1b), the RM Store on the mezzanine and the Fiber & Laminate Room. Stock below the reorder point raises a purchase request automatically.">
	<a class="btn" href="/twin?zone=stores"><Icon name="cube" size={14} /> Racking on twin</a>
</PageHeader>

<div class="g4" style="margin-bottom:16px">
	<Kpi i={0} label="Stock value" value={inr(value, true)} icon="package" tone="accent" delta="{plant.materials.length} SKUs tracked" />
	<Kpi i={1} label="Below reorder point" value={String(plant.lowStock.length)} icon="alert" tone={plant.lowStock.length ? 'warn' : 'ok'} />
	<Kpi i={2} label="Open purchase requests" value={String(openPrs.length)} icon="clipboard" tone="violet" />
	<Kpi i={3} label="Embodied carbon in stock" value={num(carbon / 1000, 0)} unit="tCO₂e" icon="leaf" tone="ok" delta="Feeds product passports" href="/carbon" />
</div>

<div class="split">
	<div class="panel flush">
		<div class="panel-head pad">
			<div class="row wrap grow">
				<div class="search"><Icon name="search" size={14} /><input class="input" placeholder="Search SKU, name, location, supplier…" bind:value={q} /></div>
				<select class="select" style="width:170px" bind:value={cat} aria-label="Category"><option value="all">All categories</option>{#each Object.entries(CATS) as [k, l] (k)}<option value={k}>{l}</option>{/each}</select>
			</div>
		</div>
		<div class="table-wrap">
			<table class="table">
				<thead><tr><th>Material</th><th>Location</th><th style="min-width:170px">On hand</th><th class="r">Value</th><th>Supplier</th><th></th></tr></thead>
				<tbody>
					{#each rows as m (m.id)}
						{@const low = m.qty < m.reorder}
						<tr>
							<td><strong>{m.name}</strong><div class="fine mono">{m.sku} · {CATS[m.category]}</div></td>
							<td>{m.location}</td>
							<td>
								<div class="row"><span class="num" class:t-warn={low}><b>{num(m.qty)}</b> {m.uom}</span>{#if low}<span class="pill pill-warn">Reorder</span>{/if}</div>
								<div class="meter"><div class="bar" class:warn={low} class:ok={!low}><span style="width:{Math.min(100, (m.qty / m.max) * 100)}%"></span></div><i style="left:{(m.reorder / m.max) * 100}%"></i></div>
							</td>
							<td class="r num">{inr(m.qty * m.unitCost, true)}</td>
							<td>{m.supplier}<div class="fine">{m.leadDays}-day lead time</div></td>
							<td class="r nowrap">
								<button class="btn btn-sm" onclick={() => openMove(m.id, -1)} title="Issue to production">Issue</button>
								<button class="btn btn-sm" onclick={() => openMove(m.id, 1)} title="Receive into stores">Receive</button>
								<button class="btn btn-sm btn-ghost" onclick={() => plant.raisePR(m.id, m.max - m.qty)} title="Raise purchase request" disabled={m.qty >= m.max}>PR</button>
							</td>
						</tr>
					{:else}
						<tr><td colspan="6" class="empty">No materials match “{q}”.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
	<div class="stack">
		<div class="panel">
			<div class="panel-head"><div><h3>Purchase requests</h3><p>Raised automatically or by hand</p></div></div>
			<ul class="prs">
				{#each plant.prs as p (p.id)}
					{@const m = plant.materials.find((x) => x.id === p.material)}
					<li>
						<div class="grow"><strong>{m?.name}</strong><small><span class="mono">{p.id}</span> · {num(p.qty)} {m?.uom} · {ago(p.at, plant.now)}</small></div>
						{#if p.status === 'received'}<span class="pill pill-ok">Received</span>{:else}<button class="btn btn-sm" onclick={() => plant.receivePR(p.id)}>Receive GRN</button>{/if}
					</li>
				{:else}
					<li class="fine">No purchase requests yet. Issue stock below a reorder point to see one raised automatically.</li>
				{/each}
			</ul>
		</div>
		<div class="panel">
			<div class="panel-head"><div><h3>Location fill</h3><p>Average fill of each rack location</p></div></div>
			<div class="locs">
				{#each locs as [loc, l] (loc)}
					<div class="loc" class:low={l.low} title="{loc}: {Math.round((l.fill / l.n) * 100)}% full">
						<span class="mono">{loc.replace('Stores · ', '').replace('RM Store · ', 'RM ')}</span>
						<div class="fillbar"><span style="height:{(l.fill / l.n) * 100}%"></span></div>
					</div>
				{/each}
			</div>
		</div>
	</div>
</div>

<Drawer open={!!mv} title={mv?.dir === -1 ? 'Issue stock' : 'Receive stock'} eyebrow={mat ? `${mat.sku} · ${mat.location}` : ''} onclose={() => (mv = null)} width={420}>
	{#if mat && mv}
		<form id="mv-form" class="form-grid" onsubmit={commit}>
			<div class="full fine">On hand: <b>{num(mat.qty)} {mat.uom}</b> · reorder at {num(mat.reorder)} · max {num(mat.max)}</div>
			<label class="field full"><span class="label">Quantity ({mat.uom})</span><input class="input" type="number" min="1" step="any" bind:value={qty} /></label>
			<label class="field full"><span class="label">{mv.dir < 0 ? 'Issued to / reason' : 'Reference'}</span>
				{#if mv.dir < 0}
					<select class="select" bind:value={reason}>{#each plant.openWOs as w (w.id)}<option value="Issued to {w.id}">{w.id} · {w.customer}</option>{/each}<option>Scrap / damage</option><option>Cycle-count adjustment</option></select>
				{:else}
					<input class="input" bind:value={reason} />
				{/if}
			</label>
			<div class="full fine">After this movement: <b>{num(Math.max(0, mat.qty + mv.dir * qty))} {mat.uom}</b>{#if mat.qty + mv.dir * qty < mat.reorder} — a purchase request will be raised automatically.{/if}</div>
		</form>
	{/if}
	{#snippet footer()}
		<button class="btn" onclick={() => (mv = null)}>Cancel</button>
		<button class="btn btn-primary" type="submit" form="mv-form">{mv?.dir === -1 ? 'Issue' : 'Receive'}</button>
	{/snippet}
</Drawer>

<style>
	.pad {
		padding: 16px 20px 0;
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
	.meter {
		position: relative;
		margin-top: 6px;
	}
	.meter i {
		position: absolute;
		top: -3px;
		width: 2px;
		height: 12px;
		background: var(--text-2);
		border-radius: 2px;
	}
	.nowrap {
		white-space: nowrap;
	}
	.prs {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.prs li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 9px 0;
		border-bottom: 1px solid var(--border);
	}
	.prs li:last-child {
		border-bottom: 0;
	}
	.prs .grow {
		display: flex;
		flex-direction: column;
	}
	.prs strong {
		font-size: 13px;
		color: var(--text);
		font-weight: 600;
	}
	.prs small {
		font-size: 11.5px;
		color: var(--muted);
	}
	.locs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(78px, 1fr));
		gap: 8px;
	}
	.loc {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 8px;
		border-radius: 10px;
		background: var(--surface-2);
		border: 1px solid var(--border);
		font-size: 10.5px;
		color: var(--text-2);
	}
	.loc.low {
		border-color: var(--warn);
	}
	.fillbar {
		height: 46px;
		border-radius: 6px;
		background: var(--surface-3);
		display: flex;
		align-items: flex-end;
		overflow: hidden;
	}
	.fillbar span {
		width: 100%;
		background: var(--accent);
		opacity: 0.85;
	}
	.loc.low .fillbar span {
		background: var(--warn);
	}
</style>
