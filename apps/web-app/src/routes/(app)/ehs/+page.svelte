<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Drawer from '$lib/components/ui/Drawer.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { plant } from '$lib/flakt/store.svelte';
	import { FIVE_S, PPE, TEAM, type Incident, type Permit } from '$lib/flakt/data';
	import { ZONES, zoneById } from '$lib/flakt/plant';
	import { ago, dayTime, num, time } from '$lib/format';

	const D = 86400e3;
	const ltiDays = $derived(Math.floor((plant.now - plant.lastLti) / D));
	const KIND: Record<Incident['kind'], [string, string]> = { lti: ['Lost-time injury', 'pill-alert'], first_aid: ['First aid', 'pill-warn'], near_miss: ['Near miss', 'pill-violet'], unsafe_act: ['Unsafe act', 'pill-cyan'], unsafe_condition: ['Unsafe condition', 'pill-accent'] };
	const PTW: Record<Permit['kind'], string> = { hot_work: 'Hot work', height: 'Work at height', electrical: 'Electrical isolation', confined: 'Confined space' };
	const ppeAvg = PPE.reduce((s, p) => s + p.compliance, 0) / PPE.length;
	const fiveS = FIVE_S.reduce((s, x) => s + x.score, 0) / FIVE_S.length;
	const pyramid = $derived(
		(['lti', 'first_aid', 'near_miss', 'unsafe_condition', 'unsafe_act'] as Incident['kind'][]).map((k) => ({ k, n: plant.incidents.filter((i) => i.kind === k).length }))
	);
	const floorZones = ZONES.filter((z) => !['lawn', 'parking', 'mezz', 'expo'].includes(z.id));

	let open = $state(false);
	let form = $state({ kind: 'near_miss' as Incident['kind'], zone: 'ahu3', title: '', reporter: 'Kiran Pal' });
	onMount(() => {
		if (page.url.searchParams.get('new') === '1') open = true;
	});
	function report(e: SubmitEvent) {
		e.preventDefault();
		if (!form.title.trim()) return;
		plant.reportIncident({ ...form, title: form.title.trim() });
		form.title = '';
		open = false;
	}
	let actionText = $state<Record<string, string>>({});
	let ptw = $state({ kind: 'hot_work' as Permit['kind'], zone: 'coil', title: '', holder: 'Vikas Yadav', hours: 4 });
	function requestPermit(e: SubmitEvent) {
		e.preventDefault();
		if (!ptw.title.trim()) return;
		plant.addPermit({ kind: ptw.kind, zone: ptw.zone, title: ptw.title.trim(), holder: ptw.holder, from: Date.now(), to: Date.now() + ptw.hours * 3600e3 });
		ptw.title = '';
	}
</script>

<PageHeader title="EHS & safety" sub="Zero-accident tracking for the Greater Noida floor: observations from anyone, permits to work, PPE compliance from the Safety Corner and 5S audits by cell. Certified to ISO 45001:2018.">
	<button class="btn btn-primary" onclick={() => (open = true)}><Icon name="plus" size={14} /> Report observation</button>
</PageHeader>

<div class="hero panel rise">
	<div class="days">
		<span class="eyebrow">Days without a lost-time injury</span>
		<strong class="num">{num(ltiDays)}</strong>
		<small>Zero accidents reported across the year while keeping operations running</small>
	</div>
	<div class="hk">
		<div><span class="num">{plant.openIncidents.length}</span><small>Open observations</small></div>
		<div><span class="num">{plant.permits.filter((p) => p.status === 'active').length}</span><small>Active permits</small></div>
		<div><span class="num">{Math.round(ppeAvg * 100)}%</span><small>PPE compliance</small></div>
		<div><span class="num">{Math.round(fiveS)}</span><small>Avg 5S score</small></div>
	</div>
</div>

<div class="split" style="margin-top:16px">
	<div class="panel flush">
		<div class="panel-head pad"><div><h3>Safety observations</h3><p>Reported from the floor, actioned by the EHS officer</p></div></div>
		<ul class="inc">
			{#each plant.incidents as i (i.id)}
				<li>
					<div class="row between wrap">
						<div class="row"><span class="pill {KIND[i.kind][1]}">{KIND[i.kind][0]}</span><span class="mono fine">{i.id}</span></div>
						<span class="fine">{zoneById(i.zone)?.name} · {i.reporter} · {ago(i.at, plant.now)}</span>
					</div>
					<strong>{i.title}</strong>
					{#if i.action}<p class="act"><Icon name="check" size={13} /> {i.action}</p>{/if}
					{#if i.status !== 'closed'}
						<div class="row">
							<input class="input" placeholder="Corrective action…" bind:value={actionText[i.id]} />
							{#if i.status === 'open'}<button class="btn btn-sm" onclick={() => plant.setIncident(i.id, 'action', actionText[i.id])}>Assign action</button>{/if}
							<button class="btn btn-sm btn-primary" onclick={() => plant.setIncident(i.id, 'closed', actionText[i.id])}>Close</button>
						</div>
					{:else}
						<span class="pill pill-ok" style="width:fit-content">Closed</span>
					{/if}
				</li>
			{/each}
		</ul>
	</div>
	<div class="stack">
		<div class="panel">
			<div class="panel-head"><div><h3>Safety pyramid</h3><p>Leading indicators keep the top at zero</p></div></div>
			<div class="pyr">
				{#each pyramid as p, i (p.k)}
					<div class="lvl" style="--w:{30 + i * 17.5}%"><span>{KIND[p.k][0]}</span><b class="num">{p.n}</b></div>
				{/each}
			</div>
		</div>
		<div class="panel">
			<div class="panel-head"><div><h3>PPE compliance by cell</h3><p>Spot checks from the Safety Corner</p></div></div>
			{#each PPE as p (p.zone)}
				<div class="ppe"><span><b>{p.label}</b><small>{p.items}</small></span><div class="bar grow" class:ok={p.compliance >= 0.97} class:warn={p.compliance < 0.95}><span style="width:{p.compliance * 100}%"></span></div><b class="num">{Math.round(p.compliance * 100)}%</b></div>
			{/each}
		</div>
	</div>
</div>

<div class="split" style="margin-top:16px">
	<div class="panel">
		<div class="panel-head"><div><h3>Permits to work</h3><p>Hot work at brazing, work at height on the crane rails, electrical isolation</p></div></div>
		<ul class="ptw">
			{#each plant.permits as p (p.id)}
				<li>
					<span class="pill {p.status === 'active' ? 'pill-ok' : p.status === 'requested' ? 'pill-warn' : ''}">{p.status}</span>
					<div class="grow"><strong>{PTW[p.kind]} · {p.title}</strong><small><span class="mono">{p.id}</span> · {zoneById(p.zone)?.name} · {p.holder} · {time(p.from)}–{time(p.to)}</small></div>
					{#if p.status === 'requested'}<button class="btn btn-sm" onclick={() => plant.setPermit(p.id, 'active')}>Approve</button>{/if}
					{#if p.status === 'active'}<button class="btn btn-sm" onclick={() => plant.setPermit(p.id, 'closed')}>Close out</button>{/if}
				</li>
			{/each}
		</ul>
		<form class="pform" onsubmit={requestPermit}>
			<select class="select" bind:value={ptw.kind} aria-label="Permit type">{#each Object.entries(PTW) as [k, l] (k)}<option value={k}>{l}</option>{/each}</select>
			<select class="select" bind:value={ptw.zone} aria-label="Zone">{#each floorZones as z (z.id)}<option value={z.id}>{z.name}</option>{/each}</select>
			<input class="input grow" placeholder="Task description" bind:value={ptw.title} aria-label="Task" />
			<select class="select" bind:value={ptw.holder} aria-label="Permit holder">{#each TEAM as t (t.id)}<option>{t.name}</option>{/each}</select>
			<input class="input" type="number" min="1" max="12" bind:value={ptw.hours} style="width:80px" aria-label="Hours" />
			<button class="btn" type="submit" disabled={!ptw.title.trim()}>Request</button>
		</form>
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>5S audit scores</h3><p>Latest monthly audit, by cell</p></div></div>
		<div class="fives">
			{#each FIVE_S as f (f.zone)}
				<a href="/twin?zone={f.zone}" class="fs" class:good={f.score >= 88} class:poor={f.score < 80}><b class="num">{f.score}</b><small>{zoneById(f.zone)?.code}</small></a>
			{/each}
		</div>
	</div>
</div>

<Drawer {open} title="Report a safety observation" eyebrow="Anyone can report — it's anonymous to the floor" onclose={() => (open = false)} width={460}>
	<form id="inc-form" class="form-grid" onsubmit={report}>
		<div class="field full"><span class="label">Type</span>
			<div class="tabs kinds" role="group" aria-label="Type">{#each ['near_miss', 'unsafe_act', 'unsafe_condition', 'first_aid'] as k (k)}<button type="button" aria-pressed={form.kind === k} onclick={() => (form.kind = k as Incident['kind'])}>{KIND[k as Incident['kind']][0]}</button>{/each}</div>
		</div>
		<label class="field full"><span class="label">Where</span><select class="select" bind:value={form.zone}>{#each floorZones as z (z.id)}<option value={z.id}>{z.name}</option>{/each}</select></label>
		<label class="field full"><span class="label">What happened? *</span><textarea class="textarea" bind:value={form.title} required placeholder="e.g. Pallet stacked over the orange walkway line at Panel Cell 3"></textarea></label>
		<label class="field full"><span class="label">Reported by</span><select class="select" bind:value={form.reporter}>{#each TEAM as t (t.id)}<option>{t.name}</option>{/each}<option>Anonymous</option></select></label>
		<p class="full fine">Logged at {dayTime(plant.now)}. The EHS officer is notified immediately.</p>
	</form>
	{#snippet footer()}
		<button class="btn" onclick={() => (open = false)}>Cancel</button>
		<button class="btn btn-primary" type="submit" form="inc-form" disabled={!form.title.trim()}>Submit</button>
	{/snippet}
</Drawer>

<style>
	.pad {
		padding: 18px 20px 0;
	}
	.hero {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 24px;
		flex-wrap: wrap;
		background: var(--lemon);
		border: 0;
		color: var(--ink);
	}
	.days {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.days strong {
		font-size: 84px;
		font-weight: 300;
		line-height: 1;
		color: var(--ink);
		letter-spacing: -0.05em;
	}
	.days .eyebrow {
		color: rgba(13, 12, 11, 0.7);
	}
	.days small {
		color: rgba(13, 12, 11, 0.7);
		font-size: 12.5px;
	}
	.hk {
		display: grid;
		grid-template-columns: repeat(4, minmax(110px, 1fr));
		gap: 10px;
		min-width: 0;
	}
	.hk div {
		display: flex;
		flex-direction: column;
		padding: 12px 14px;
		border-radius: 18px;
		background: rgba(255, 255, 255, 0.4);
	}
	.hk span {
		font-size: 30px;
		font-weight: 300;
		color: var(--ink);
	}
	.hk small {
		font-size: 11.5px;
		color: rgba(13, 12, 11, 0.7);
	}
	.inc {
		list-style: none;
		padding: 0;
		margin: 12px 0 0;
	}
	.inc li {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 12px 20px;
		border-top: 1px solid var(--border);
	}
	.inc strong {
		font-size: 13.5px;
		color: var(--text);
	}
	.act {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		color: var(--ok);
	}
	.inc .input {
		height: 30px;
		font-size: 12px;
	}
	.pyr {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}
	.lvl {
		width: var(--w);
		display: flex;
		justify-content: space-between;
		padding: 7px 12px;
		border-radius: 8px;
		background: var(--surface-3);
		font-size: 12px;
		color: var(--text-2);
	}
	.lvl:first-child {
		background: var(--ok-soft);
		color: var(--ok);
	}
	.lvl b {
		color: var(--text);
	}
	.ppe {
		display: grid;
		grid-template-columns: 170px 1fr 42px;
		gap: 10px;
		align-items: center;
		padding: 6px 0;
	}
	.ppe span {
		display: flex;
		flex-direction: column;
	}
	.ppe span b {
		font-size: 12.5px;
		color: var(--text);
	}
	.ppe small {
		font-size: 10.5px;
		color: var(--muted);
	}
	.ppe > b {
		text-align: right;
		color: var(--text);
		font-size: 12.5px;
	}
	.ptw {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.ptw li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 0;
		border-bottom: 1px solid var(--border);
	}
	.ptw .grow {
		display: flex;
		flex-direction: column;
	}
	.ptw strong {
		font-size: 13px;
		color: var(--text);
	}
	.ptw small {
		font-size: 11.5px;
		color: var(--muted);
	}
	.pform {
		display: flex;
		gap: 8px;
		margin-top: 12px;
		flex-wrap: wrap;
	}
	.pform .select {
		width: auto;
	}
	.fives {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 8px;
	}
	.fs {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 12px 6px;
		border-radius: 12px;
		background: var(--accent-soft);
		color: var(--accent);
		transition: transform 150ms;
	}
	.fs:hover {
		transform: translateY(-2px);
	}
	.fs b {
		font-size: 22px;
	}
	.fs small {
		font-size: 10.5px;
		font-family: var(--font-mono);
		color: var(--text-2);
	}
	.fs.good {
		background: var(--ok-soft);
		color: var(--ok);
	}
	.fs.poor {
		background: var(--warn-soft);
		color: var(--warn);
	}
	.kinds {
		width: 100%;
		flex-wrap: wrap;
	}
	.kinds button {
		flex: 1;
	}
	@media (max-width: 760px) {
		.hk {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			width: 100%;
		}
		.days strong {
			font-size: 64px;
		}
		.fives {
			grid-template-columns: repeat(3, 1fr);
		}
		.ppe {
			grid-template-columns: 1fr 70px 38px;
		}
	}
</style>
