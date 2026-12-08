<script lang="ts">
	import { page } from '$app/state';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { plant, TEST_LABEL } from '$lib/demo/store.svelte';
	import { STAGES, productById, type Stage } from '$lib/demo/data';
	import { zoneById } from '$lib/demo/plant';
	import { day, dayTime, dueIn, kg, num } from '$lib/format';

	const w = $derived(plant.wo(page.params.id ?? ''));
	const p = $derived(w ? productById(w.product) : undefined);
	const idx = $derived(w ? STAGES.findIndex((s) => s.id === w.stage) : 0);
	const tests = $derived(w ? plant.tests.filter((t) => t.wo === w.id) : []);
	const ship = $derived(w ? plant.shipments.find((s) => s.wo === w.id) : undefined);
	const carbon = $derived(w ? plant.carbonPerUnit(w.product) : null);
	const cells = $derived.by(() => {
		if (!w || !p) return [] as string[];
		if (p.cell === 'ahu') return plant.ahuCellsFor(w);
		return [{ ccu: 'ccu', fab: 'fab', coil: 'coil' }[p.cell] ?? ''].filter(Boolean);
	});
	const skip = (s: Stage) => !!p && ((s === 'coil' && !['ahu', 'ccu', 'coil'].includes(p.cell)) || ((s === 'sheet_metal' || s === 'assembly') && p.cell === 'coil'));
	function unitState(i: number) {
		if (!w) return ['', ''];
		if (w.stage === 'dispatched') return ['Shipped', 'pill-ok'];
		if (i < w.done) return w.stage === 'packing' ? ['Packed', 'pill-ok'] : w.stage === 'testing' ? ['Tested', 'pill-ok'] : ['Built', 'pill-accent'];
		if (i === w.done && ['sheet_metal', 'coil', 'assembly', 'testing'].includes(w.stage)) return ['In build', 'pill-violet'];
		return ['Queued', ''];
	}
	const PRI = { normal: '', high: 'pill-warn', critical: 'pill-alert' } as const;
</script>

{#if !w || !p}
	<div class="panel empty">Work order {page.params.id} was not found. <a class="t-accent" href="/production">Back to production</a></div>
{:else}
	{@const due = dueIn(w.due, plant.now)}
	<a href="/production" class="back"><Icon name="chevron" size={13} class="flip" /> All work orders</a>
	<div class="head rise">
		<div>
			<div class="row wrap"><span class="mono id">{w.id}</span>{#if w.priority !== 'normal'}<span class="pill {PRI[w.priority]}">{w.priority}</span>{/if}<span class="pill {plant.risk(w) === 'late' ? 'pill-alert' : plant.risk(w) === 'watch' ? 'pill-warn' : 'pill-ok'}">{plant.risk(w) === 'ok' ? 'On track' : plant.risk(w) === 'late' ? 'Late' : 'Watch'}</span></div>
			<p class="fine">Priority = business urgency; delivery health = schedule status. Both are sample assessments.</p>
			<h2>{w.customer} · {w.project}</h2>
			<p>{w.qty} × {w.model} ({p.family}) · {w.city} · owner {w.owner}</p>
		</div>
		<div class="row wrap">
			<button class="btn" onclick={() => plant.logUnits(w.id, -1)} disabled={w.done === 0}>−1 unit</button>
			<button class="btn" onclick={() => plant.logUnits(w.id, 1)} disabled={w.done >= w.qty}>+1 unit complete</button>
			{#if w.stage !== 'dispatched'}<button class="btn btn-primary" onclick={() => plant.advance(w.id)}>Advance stage <Icon name="arrow" size={13} /></button>{/if}
		</div>
	</div>

	<div class="panel steps rise" style="--i:1">
		{#each STAGES as s, i (s.id)}
			<button class="step" class:done={i < idx} class:cur={i === idx} class:skip={skip(s.id)} onclick={() => plant.setStage(w.id, s.id)} disabled={skip(s.id)} title={skip(s.id) ? 'Not in this routing' : `Set stage to ${s.label}`}>
				<span class="dotc">{#if i < idx}<Icon name="check" size={12} />{:else}{i + 1}{/if}</span>
				<span>{s.label}</span>
			</button>
		{/each}
	</div>

	<div class="split">
		<div class="stack">
			<div class="g3">
				<div class="panel stat"><span class="eyebrow">Progress</span><strong class="num">{w.done}/{w.qty}</strong><div class="bar"><span style="width:{(w.done / w.qty) * 100}%"></span></div></div>
				<div class="panel stat"><span class="eyebrow">Due</span><strong>{day(w.due)}</strong><span class="t-{due.tone} fine">{w.stage === 'dispatched' ? 'Shipped' : due.label}</span></div>
				<div class="panel stat"><span class="eyebrow">Build effort</span><strong class="num">{num(p.taktH * w.qty)} h</strong><span class="fine">{p.taktH} h takt per unit</span></div>
			</div>

			<div class="panel flush">
				<div class="panel-head pad"><div><h3>Units & passports</h3><p>Each unit gets a serial and a QR product passport when it leaves assembly</p></div></div>
				<div class="table-wrap">
					<table class="table">
						<thead><tr><th>#</th><th>Serial</th><th>Status</th><th class="r">Embodied</th><th></th></tr></thead>
						<tbody>
							{#each w.serials as s, i (s)}
								{@const [label, cls] = unitState(i)}
								<tr>
									<td class="num">{i + 1}</td>
									<td class="mono">{s}</td>
									<td><span class="pill {cls}">{label}</span></td>
									<td class="r num">{carbon ? kg(carbon.total) : '—'}</td>
									<td class="r">{#if i < w.done}<a class="btn btn-sm" href="/passport/{s}"><Icon name="qr" size={13} /> Passport</a>{/if}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>

			<div class="panel">
				<div class="panel-head"><div><h3>Tests on this order</h3><p>Results recorded in the Quality Lab</p></div><a class="btn btn-sm" href="/quality?new=1&wo={w.id}">Record test</a></div>
				{#each tests as t (t.id)}
					<div class="test">
						<span class="pill {t.result === 'pass' ? 'pill-ok' : t.result === 'fail' ? 'pill-alert' : 'pill-violet'}">{t.result}</span>
						<div class="grow"><strong>{TEST_LABEL[t.kind]}</strong><small class="mono">{t.ref} · {t.id}</small>{#if t.note}<small>{t.note}</small>{/if}</div>
						<small>{dayTime(t.at)}</small>
					</div>
				{:else}
					<p class="fine">No tests recorded yet.</p>
				{/each}
			</div>
		</div>

		<div class="stack">
			<div class="panel">
				<div class="panel-head"><h3>Routing</h3></div>
				<dl>
					<dt>Product line</dt><dd>{p.name} · {p.family}</dd>
					<dt>Built in</dt>
					<dd>
						{#each cells as c (c)}<a class="pill pill-accent" href="/twin?zone={c}">{zoneById(c)?.name}</a> {/each}
						{#if !cells.length}<span class="muted">Allocated when assembly starts</span>{/if}
					</dd>
					<dt>Sample standards</dt><dd>{p.certs.join(' · ')}</dd>
					<dt>Released</dt><dd>{day(w.created)}</dd>
				</dl>
				{#if w.notes}<p class="fine note">{w.notes}</p>{/if}
			</div>
			<div class="panel">
				<div class="panel-head"><div><h3>Carbon footprint</h3><p>Cradle-to-gate, per unit</p></div><a class="btn btn-sm" href="/carbon">Method</a></div>
				{#if carbon}
					<div class="big num">{kg(carbon.total)} <small>CO₂e / unit</small></div>
					{#each carbon.parts as x (x.k)}
						<div class="cb"><span>{x.k}</span><div class="bar grow cyan"><span style="width:{(x.v / carbon.total) * 100}%"></span></div><span class="num">{kg(x.v)}</span></div>
					{/each}
					<div class="cb"><span>assembly energy</span><div class="bar grow warn"><span style="width:{(carbon.energy / carbon.total) * 100}%"></span></div><span class="num">{kg(carbon.energy)}</span></div>
					<p class="fine" style="margin-top:10px">Order total ≈ <b>{num((carbon.total * w.qty) / 1000, 2)} tCO₂e</b></p>
				{/if}
			</div>
			<div class="panel">
				<div class="panel-head"><h3>Dispatch</h3>{#if ship}<a class="btn btn-sm" href="/dispatch">Open</a>{/if}</div>
				{#if ship}
					<dl>
						<dt>Shipment</dt><dd class="mono">{ship.id}</dd>
						<dt>Status</dt><dd><span class="pill pill-cyan">{ship.status.replace('_', ' ')}</span></dd>
						<dt>Route</dt><dd>Sample City → {ship.city} · {num(ship.km)} km</dd>
						<dt>Vehicle</dt><dd>{ship.vehicle} · {ship.transporter}</dd>
					</dl>
				{:else}
					<p class="fine">A shipment is planned automatically when the order is dispatched.</p>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.back {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 12.5px;
		color: var(--muted);
		margin-bottom: 10px;
	}
	.back :global(.flip) {
		transform: rotate(180deg);
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 16px;
		flex-wrap: wrap;
		margin-bottom: 16px;
	}
	.id {
		font-size: 13px;
		color: var(--accent);
		font-weight: 650;
	}
	.head h2 {
		font-size: 22px;
		margin-top: 6px;
	}
	.head p {
		color: var(--muted);
		font-size: 13px;
		margin-top: 4px;
	}
	.steps {
		display: flex;
		gap: 6px;
		padding: 10px;
		margin-bottom: 16px;
		overflow-x: auto;
	}
	.step {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border-radius: 10px;
		font-size: 12.5px;
		font-weight: 550;
		color: var(--muted);
		white-space: nowrap;
		transition: background 150ms;
	}
	.step:hover:not(:disabled) {
		background: var(--surface-2);
	}
	.dotc {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--surface-3);
		font-size: 11px;
		flex: none;
	}
	.step.done {
		color: var(--text-2);
	}
	.step.done .dotc {
		background: var(--ok);
		color: #fff;
	}
	.step.cur {
		background: var(--accent-soft);
		color: var(--accent);
	}
	.step.cur .dotc {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.step.skip {
		opacity: 0.4;
		text-decoration: line-through;
	}
	.stat {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.stat strong {
		font-size: 22px;
		color: var(--text);
	}
	.pad {
		padding: 18px 20px 0;
	}
	.test {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		padding: 10px 0;
		border-bottom: 1px solid var(--border);
	}
	.test:last-child {
		border-bottom: 0;
	}
	.test .grow {
		display: flex;
		flex-direction: column;
	}
	.test strong {
		color: var(--text);
		font-size: 13px;
	}
	.test small {
		font-size: 11.5px;
		color: var(--muted);
	}
	dl {
		display: grid;
		grid-template-columns: 110px 1fr;
		gap: 9px 12px;
		margin: 0;
		font-size: 13px;
	}
	dt {
		color: var(--muted);
	}
	dd {
		margin: 0;
		color: var(--text);
	}
	.note {
		margin-top: 12px;
		padding: 10px;
		border-radius: 10px;
		background: var(--surface-2);
	}
	.big {
		font-size: 26px;
		font-weight: 650;
		color: var(--text);
		margin-bottom: 12px;
	}
	.big small {
		font-size: 12px;
		color: var(--muted);
		font-weight: 500;
	}
	.cb {
		display: grid;
		grid-template-columns: 110px 1fr 64px;
		gap: 10px;
		align-items: center;
		font-size: 12px;
		color: var(--text-2);
		padding: 4px 0;
	}
	.cb span:first-child {
		text-transform: capitalize;
	}
	.cb .num {
		text-align: right;
		color: var(--text);
	}
</style>
