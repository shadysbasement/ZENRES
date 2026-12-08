<script lang="ts">
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import Icon from '$lib/components/ui/Icon.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import ProductArt from '$lib/components/ui/ProductArt.svelte';
	import IndiaDots from '$lib/components/ui/IndiaDots.svelte';
	import EChart from '$lib/components/charts/EChart.svelte';
	import Twin from '$lib/components/twin/Twin.svelte';
	import { plant } from '$lib/demo/store.svelte';
	import { DAILY, PRODUCTS, SAMPLE_SNAPSHOT, STAGES, productById, type WorkOrder } from '$lib/demo/data';
	import { ago, day, dueIn, num } from '$lib/format';
	import { theme } from '$lib/stores/theme.svelte';

	const D = 86400e3;
	const CITY: Record<string, [number, number]> = { Delhi: [28.61, 77.21], Noida: [28.54, 77.39], Gurugram: [28.46, 77.03], Aurangabad: [19.88, 75.34], Pune: [18.52, 73.86], 'Navi Mumbai': [19.03, 73.03], Baddi: [30.96, 76.79], 'Sample City': [28.47, 77.53] };

	/* ---------- work orders card ---------- */
	const late = $derived(plant.openWOs.filter((w) => plant.risk(w) !== 'ok').length);
	const testing = $derived(plant.openWOs.filter((w) => w.stage === 'testing').length);
	const building = $derived(plant.openWOs.filter((w) => ['sheet_metal', 'coil', 'assembly'].includes(w.stage)).length);
	const built = $derived(plant.workOrders.reduce((s, w) => s + w.done, 0));
	const steps = $derived([
		{ n: late, label: 'At risk', kind: 'ink', h: 0.16 },
		{ n: testing, label: 'In test', kind: 'dots', h: 0.36 },
		{ n: building, label: 'In build', kind: 'stripes', h: 0.6 },
		{ n: built, label: 'Units built', kind: 'grad', h: 1 }
	]);

	/* ---------- machines card ---------- */
	const states = $derived([
		{ k: 'run', label: 'Running', n: plant.machines.filter((m) => m.state === 'run').length, fill: 'grad' },
		{ k: 'idle', label: 'Idle', n: plant.machines.filter((m) => m.state === 'idle').length, fill: 'dots' },
		{ k: 'setup', label: 'Setup', n: plant.machines.filter((m) => m.state === 'setup').length, fill: 'stripes' },
		{ k: 'down', label: 'Down', n: plant.machines.filter((m) => m.state === 'down' || m.state === 'off').length, fill: 'ink' }
	]);
	const wedges = $derived.by(() => {
		const total = states.reduce((s, x) => s + x.n, 0) || 1;
		let a = 0;
		return states
			.filter((s) => s.n > 0)
			.map((s) => {
				const span = (s.n / total) * Math.PI * 2;
				const w = { ...s, a0: a, a1: a + span };
				a += span;
				return w;
			});
	});
	const R = 112;
	const wedgePath = (a0: number, a1: number, r: number) => {
		const p = (a: number) => [Math.cos(a - Math.PI / 2) * r, Math.sin(a - Math.PI / 2) * r];
		const [x0, y0] = p(a0);
		const [x1, y1] = p(a1);
		return `M0 0 L${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1} Z`;
	};

	/* ---------- spotlight carousel ---------- */
	const spot = $derived(
		plant.openWOs
			.filter((w) => w.stage !== 'engineering')
			.sort((a, b) => ({ critical: 0, high: 1, normal: 2 })[a.priority] - ({ critical: 0, high: 1, normal: 2 })[b.priority] || a.due - b.due)
			.slice(0, 3)
	);
	let si = $state(0);
	const cur = $derived(spot[Math.min(si, spot.length - 1)]);
	let paused = $state(false);
	onMount(() => {
		const t = setInterval(() => {
			if (!paused && spot.length) si = (si + 1) % spot.length;
		}, 6500);
		return () => clearInterval(t);
	});

	/* ---------- dispatch card ---------- */
	const active = $derived(plant.shipments.filter((s) => s.status !== 'delivered'));
	const next = $derived(active.filter((s) => s.status === 'planned' || s.status === 'loading').sort((a, b) => a.departs - b.departs)[0]);
	const lanes = $derived(
		active.map((s) => ({ id: s.id, city: s.city, at: CITY[s.city] ?? CITY.Delhi, status: s.status, label: s.id === next?.id ? `${Math.max(0, Math.ceil((s.departs - plant.now) / D))}d out` : undefined }))
	);
	const shipThumbs = $derived(active.map((s) => plant.wo(s.wo)?.product).filter(Boolean) as string[]);

	/* ---------- table ---------- */
	let q = $state('');
	let fLine = $state('all');
	let fStage = $state('all');
	let fPri = $state('all');
	let sel = $state<Record<string, boolean>>({});
	const rows = $derived(
		plant.openWOs.filter(
			(w) =>
				(fLine === 'all' || w.product === fLine) &&
				(fStage === 'all' || w.stage === fStage) &&
				(fPri === 'all' || w.priority === fPri) &&
				(!q.trim() || `${w.id} ${w.customer} ${w.model} ${w.city}`.toLowerCase().includes(q.trim().toLowerCase()))
		)
	);
	const allSel = $derived(rows.length > 0 && rows.every((r) => sel[r.id]));
	function exportCsv() {
		const head = ['Order', 'Customer', 'Project', 'City', 'Model', 'Qty', 'Built', 'Stage', 'Due', 'Priority', 'Disclosure', 'Sample snapshot'];
		const body = rows.map((w) => [w.id, w.customer, w.project, w.city, w.model, w.qty, w.done, w.stage, new Date(w.due).toISOString().slice(0, 10), w.priority, 'Simulated sample data — fictional company, not a live plant. No endorsement implied.', SAMPLE_SNAPSHOT]);
		const csv = [head, ...body].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
		const a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
		a.download = `sample-oem-open-orders-${new Date().toISOString().slice(0, 10)}.csv`;
		a.click();
		URL.revokeObjectURL(a.href);
	}
	const PRI: Record<WorkOrder['priority'], [string, string]> = { critical: ['Critical', 'crit'], high: ['High', 'high'], normal: ['Normal', 'norm'] };

	/* ---------- lower row ---------- */
	const energyOption = $derived({
		tooltip: { trigger: 'axis' },
		grid: { left: 4, right: 8, top: 14, bottom: 4, containLabel: true },
		xAxis: { type: 'category', data: DAILY.map((d) => d.date.slice(8)), axisLabel: { interval: 4 } },
		yAxis: { type: 'value', splitNumber: 3 },
		series: [{ name: 'kWh', type: 'bar', data: DAILY.map((d) => d.kwh), barWidth: '62%', itemStyle: { borderRadius: [6, 6, 6, 6], color: theme.dark ? '#f3f2ee' : '#0d0c0b' } }]
	});
	type Item = { tone: 'alert' | 'warn' | 'info'; icon: string; title: string; sub: string; href: string };
	const attention = $derived.by<Item[]>(() => {
		const out: Item[] = [];
		for (const m of plant.down) out.push({ tone: 'alert', icon: 'wrench', title: `${m.maker} ${m.model} is down`, sub: m.detail ?? m.name, href: `/machines?m=${m.id}` });
		for (const t of plant.tests.filter((x) => x.result === 'fail' && plant.now - x.at < 2 * D)) out.push({ tone: 'warn', icon: 'flask', title: 'Test failed', sub: `${t.ref}${t.note ? ' — ' + t.note : ''}`, href: '/quality' });
		for (const m of plant.lowStock.slice(0, 3)) out.push({ tone: 'warn', icon: 'package', title: `${m.name} low`, sub: `${num(m.qty)} ${m.uom} · reorder at ${num(m.reorder)}`, href: `/stores?q=${m.sku}` });
		return out;
	});
	const EV_ICON = { production: 'clipboard', quality: 'flask', machine: 'wrench', safety: 'hardhat', energy: 'zap', dispatch: 'truck', stores: 'package' } as const;
	const hour = new Date().getHours();
</script>

<PageHeader title="Command Center" sub="Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'} — {plant.running} of {plant.machines.length} machines running, {plant.openWOs.length} open work orders and {num(plant.demandKw)} kW simulated demand in Sample City." />

<svg width="0" height="0" class="defs" aria-hidden="true">
	<defs>
		<pattern id="pat-dots" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.35" fill="#0d0c0b" /></pattern>
		<pattern id="pat-stripes" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="3.2" height="8" fill="#0d0c0b" /></pattern>
		<linearGradient id="pat-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d0c0b" stop-opacity="0" /><stop offset="0.75" stop-color="#0d0c0b" /></linearGradient>
		<radialGradient id="pat-radial" cx="0.5" cy="0.5" r="0.5"><stop offset="0.15" stop-color="#0d0c0b" stop-opacity="0.15" /><stop offset="1" stop-color="#0d0c0b" /></radialGradient>
	</defs>
</svg>

<section class="hero">
	<!-- Work orders (lemon) -->
	<a class="solid-lemon card-orders rise" href="/production" style="--i:0">
		<div class="ch"><h3>Work orders</h3><span class="round-btn" aria-hidden="true"><Icon name="filter" size={15} /></span></div>
		<div class="steps">
			{#each steps as s (s.label)}
				<div class="step">
					<div class="sv"><b class="display num">{num(s.n)}</b><small>{s.label}</small></div>
					<div class="sbar {s.kind}" style="height:{Math.round(92 + s.h * 132)}px"></div>
				</div>
			{/each}
		</div>
	</a>

	<!-- Machines (peach) -->
	<a class="solid-peach card-mach rise" href="/machines" style="--i:1">
		<div class="ch"><h3>Machines</h3><span class="round-btn" aria-hidden="true"><Icon name="filter" size={15} /></span></div>
		<ul class="legend">
			{#each states as s (s.k)}<li title="{s.n} {s.label.toLowerCase()}"><i class="sw {s.fill}"></i>{s.label}</li>{/each}
		</ul>
		<span class="count num">{plant.running}<small>/{plant.machines.length}</small></span>
		<svg class="pie" viewBox="-120 -120 240 240" aria-hidden="true">
			{#each wedges as w (w.k)}
				<path d={wedgePath(w.a0, w.a1, R)} fill={w.fill === 'grad' ? 'url(#pat-radial)' : w.fill === 'dots' ? 'url(#pat-dots)' : w.fill === 'stripes' ? 'url(#pat-stripes)' : '#0d0c0b'} stroke="#ff934f" stroke-width="3" />
			{/each}
		</svg>
	</a>

	<!-- Spotlight (ink) -->
	<div class="solid-ink card-spot rise" style="--i:2" role="region" aria-label="Order spotlight" onmouseenter={() => (paused = true)} onmouseleave={() => (paused = false)}>
		<div class="ch">
			<h3>Spotlight</h3>
			<div class="pager" role="tablist" aria-label="Spotlight orders">
				{#each spot as w, i (w.id)}<button role="tab" aria-selected={i === si} aria-label="Show {w.id}" class:on={i === si} onclick={() => (si = i)}></button>{/each}
			</div>
			<a class="round-btn" href="/production" aria-label="All work orders"><Icon name="arrow" size={15} /></a>
		</div>
		{#if cur}
			{@const p = productById(cur.product)}
			<div class="stack-card">
				<div class="ghost"></div>
				{#key cur.id}
					<div class="inner" in:fade={{ duration: theme.motion ? 350 : 0 }}>
						<a class="star round-btn" href="/production/{cur.id}" aria-label="Open {cur.id}"><Icon name="target" size={15} /></a>
						<div class="art"><ProductArt kind={cur.product} size={250} /></div>
						<div class="meta">
							<span class="tag {cur.priority}"><Icon name="zap" size={13} /> {cur.priority === 'critical' ? 'Critical order' : cur.priority === 'high' ? 'High priority' : 'On schedule'}</span>
							<h4 class="display">{p?.name} <span>{cur.model.replace(p?.name ?? '', '').trim()}</span></h4>
							<p>{cur.customer} · {cur.done}/{cur.qty} built · {dueIn(cur.due, plant.now).label}</p>
						</div>
						<a class="go" href="/production/{cur.id}" aria-label="Open work order {cur.id}"><Icon name="clipboard" size={18} /></a>
					</div>
				{/key}
			</div>
		{/if}
	</div>

	<!-- Dispatch (glass, overlapping) -->
	<a class="panel card-log rise" href="/dispatch" style="--i:3">
		<div class="lg-left">
			<div class="ch"><h3>Dispatch</h3></div>
			<div>
				<p class="lg-status">{next ? `Next truck to ${next.city} ${Math.ceil((next.departs - plant.now) / D) <= 0 ? 'leaves today' : `in ${Math.ceil((next.departs - plant.now) / D)}d`}` : 'No trucks planned'}</p>
				<div class="thumbs">
					{#each shipThumbs.slice(0, 3) as k, i (i)}<span class="tb"><ProductArt kind={k} size={40} /></span>{/each}
					{#if shipThumbs.length > 3}<span class="tb more">+{shipThumbs.length - 3}</span>{/if}
				</div>
			</div>
		</div>
		<div class="lg-map"><IndiaDots {lanes} height={230} compact /></div>
		<span class="round-btn lg-go" aria-hidden="true"><Icon name="arrow" size={15} /></span>
	</a>
</section>

<!-- toolbar + table -->
<section class="tbl rise" style="--i:4">
	<p class="fine">Priority = business urgency. Delivery health = schedule status (shown as “At risk” where applicable). Both use simulated data.</p>
	<div class="toolbar">
		<label class="search"><Icon name="search" size={16} /><input class="input" placeholder="Search" bind:value={q} aria-label="Search open orders" /></label>
		<select class="select" bind:value={fLine} aria-label="Product line"><option value="all">Product line</option>{#each PRODUCTS as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select>
		<select class="select" bind:value={fStage} aria-label="Stage"><option value="all">Stage</option>{#each STAGES.filter((s) => s.id !== 'dispatched') as s (s.id)}<option value={s.id}>{s.label}</option>{/each}</select>
		<select class="select" bind:value={fPri} aria-label="Priority"><option value="all">Priority</option><option value="critical">Critical</option><option value="high">High</option><option value="normal">Normal</option></select>
		<button class="glass-btn" onclick={() => { q = ''; fLine = fStage = fPri = 'all'; }} title="Clear filters" aria-label="Clear filters"><Icon name="filter" size={17} /></button>
		<button class="glass-btn" onclick={exportCsv} title="Export CSV" aria-label="Export open orders as CSV"><Icon name="upload" size={17} /></button>
		<a class="glass-btn lemon" href="/production?new=1" title="New sample work order" aria-label="New sample work order"><Icon name="plus" size={18} /></a>
	</div>
	<div class="table-wrap">
		<table class="table big">
			<thead>
				<tr>
					<th style="width:44px"><input type="checkbox" checked={allSel} onchange={(e) => { const v = e.currentTarget.checked; for (const r of rows) sel[r.id] = v; }} aria-label="Select all" /></th>
					<th>Order</th><th>Customer</th><th>Product line</th><th class="r">Qty</th><th class="r">Built</th><th>Stage</th><th>Due</th><th>Priority</th><th class="r">Action</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as w (w.id)}
					{@const p = productById(w.product)}
					{@const due = dueIn(w.due, plant.now)}
					<tr class="clickable" onclick={() => goto(`/production/${w.id}`)}>
						<td onclick={(e) => e.stopPropagation()}><input type="checkbox" bind:checked={sel[w.id]} aria-label="Select {w.id}" /></td>
						<td><div class="prod"><span class="thumb art-thumb"><ProductArt kind={w.product} size={40} /></span><span><strong>{w.model}</strong><small>{w.id}</small></span></div></td>
						<td>{w.customer}<div class="fine">{w.city}</div></td>
						<td>{p?.name}</td>
						<td class="r num">{w.qty}</td>
						<td class="r num">{w.done}</td>
						<td>{STAGES.find((s) => s.id === w.stage)?.label}</td>
						<td>{day(w.due)}<div class="fine t-{due.tone}">{due.label}</div></td>
						<td><span class="prio {PRI[w.priority][1]}"><Icon name="zap" size={12} /> {PRI[w.priority][0]}</span></td>
						<td class="r"><a class="icon-btn" href="/production/{w.id}" aria-label="Open {w.id}" onclick={(e) => e.stopPropagation()}><Icon name="chevron" size={15} /></a></td>
					</tr>
				{:else}
					<tr><td colspan="10" class="empty">No open orders match these filters.</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<section class="lower">
	<div class="panel rise" style="--i:5">
		<div class="panel-head"><div><h3>Plant energy</h3><p>Daily kWh, last 30 days</p></div><a class="round-btn glassy" href="/energy" aria-label="Energy & BMS"><Icon name="arrow" size={15} /></a></div>
		<EChart option={energyOption} height={200} />
	</div>
	<div class="panel rise" style="--i:6">
		<div class="panel-head"><div><h3>Needs attention</h3><p>Raised from machines, tests and stores</p></div><span class="pill pill-ink">{attention.length}</span></div>
		<ul class="att">
			{#each attention.slice(0, 5) as a, i (a.title + i)}
				<li><a href={a.href} class="ai {a.tone}"><span class="ic"><Icon name={a.icon} size={15} /></span><span class="t"><strong>{a.title}</strong><small>{a.sub}</small></span></a></li>
			{:else}
				<li class="empty">All clear.</li>
			{/each}
		</ul>
	</div>
	<div class="panel rise" style="--i:7">
		<div class="panel-head"><div><h3>Sample shift log</h3><p>Newest first</p></div><span class="pill pill-accent"><span class="dot"></span>Simulated</span></div>
		<ul class="feed">
			{#each plant.events.slice(0, 6) as e (e.id)}
				<li><span class="ei"><Icon name={EV_ICON[e.kind]} size={13} /></span><span class="et">{e.text}</span><small>{ago(e.at, plant.now)}</small></li>
			{/each}
		</ul>
	</div>
</section>

<section class="rise" style="--i:8; margin-top:16px">
	<Twin compact height="440px" />
</section>

<style>
	.defs {
		position: absolute;
	}
	.hero {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.98fr);
		grid-template-rows: 296px 214px;
		gap: 14px;
	}
	.ch {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		position: relative;
		z-index: 2;
	}
	.ch h3 {
		font-size: 19px;
		font-weight: 500;
		letter-spacing: -0.02em;
	}

	/* work orders */
	.card-orders {
		grid-column: 1;
		grid-row: 1;
		height: calc(100% + 64px);
		display: flex;
		flex-direction: column;
		padding-bottom: 0;
		transition: transform 260ms var(--ease-out);
	}
	.steps {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		align-items: end;
		gap: 8px;
		margin: 0 -6px;
	}
	.step {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.sv {
		display: flex;
		flex-direction: column;
		padding-left: 4px;
	}
	.sv b {
		font-size: 34px;
		color: var(--ink);
	}
	.sv small {
		font-size: 12px;
		color: rgba(13, 12, 11, 0.72);
	}
	.sbar {
		border-radius: 18px 18px 0 0;
		transition: height 700ms var(--ease-expo);
	}
	.sbar.ink {
		background: var(--ink);
	}
	.sbar.dots {
		background-image: radial-gradient(circle, rgba(13, 12, 11, 0.85) 1.4px, transparent 1.6px);
		background-size: 7px 7px;
	}
	.sbar.stripes {
		background: repeating-linear-gradient(-45deg, rgba(13, 12, 11, 0.85) 0 3px, transparent 3px 8px);
	}
	.sbar.grad {
		background: linear-gradient(180deg, rgba(13, 12, 11, 0.05), #0d0c0b 78%);
	}

	/* machines */
	.card-mach {
		grid-column: 2;
		grid-row: 1;
		height: calc(100% + 64px);
		display: flex;
		flex-direction: column;
	}
	.legend {
		list-style: none;
		margin: 26px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-size: 13px;
		position: relative;
		z-index: 2;
		width: 40%;
	}
	.legend li {
		display: flex;
		align-items: center;
		gap: 9px;
	}
	.sw {
		width: 13px;
		height: 13px;
		border-radius: 50%;
		flex: none;
	}
	.sw.grad {
		background: radial-gradient(circle at 35% 35%, rgba(13, 12, 11, 0.25), #0d0c0b);
	}
	.sw.dots {
		background-image: radial-gradient(circle, #0d0c0b 1.1px, transparent 1.3px);
		background-size: 4px 4px;
		box-shadow: inset 0 0 0 1px rgba(13, 12, 11, 0.4);
	}
	.sw.stripes {
		background: repeating-linear-gradient(-45deg, #0d0c0b 0 2px, transparent 2px 4px);
		box-shadow: inset 0 0 0 1px rgba(13, 12, 11, 0.4);
	}
	.sw.ink {
		background: #0d0c0b;
	}
	.count {
		position: absolute;
		left: 40%;
		top: 96px;
		z-index: 3;
		padding: 8px 16px;
		border-radius: 14px;
		background: var(--lemon);
		color: var(--ink);
		font-size: 19px;
		font-weight: 550;
	}
	.count small {
		font-size: 12px;
		opacity: 0.65;
	}
	.pie {
		position: absolute;
		right: -46px;
		bottom: -34px;
		width: 290px;
		height: 290px;
		transition: transform 600ms var(--ease-expo);
	}
	.card-mach:hover .pie {
		transform: rotate(-6deg);
	}

	/* spotlight */
	.card-spot {
		grid-column: 3;
		grid-row: 1 / span 2;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.card-spot .ch h3 {
		margin-right: auto;
	}
	.pager {
		display: flex;
		gap: 5px;
	}
	.pager button {
		width: 14px;
		height: 3px;
		border-radius: 3px;
		background: rgba(255, 255, 255, 0.25);
		transition:
			width 250ms,
			background 250ms;
	}
	.pager button.on {
		width: 22px;
		background: #f3f2ee;
	}
	.stack-card {
		position: relative;
		flex: 1;
		margin-top: 10px;
	}
	.ghost {
		position: absolute;
		left: 18px;
		right: 18px;
		top: -12px;
		height: 40px;
		border-radius: 22px;
		background: #242321;
	}
	.inner {
		position: absolute;
		inset: 0;
		border-radius: 22px;
		background: linear-gradient(165deg, #2b2a28, #171615 60%);
		padding: 18px;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
	}
	.star {
		position: absolute;
		top: 14px;
		right: 14px;
		z-index: 3;
	}
	.art {
		position: absolute;
		left: 50%;
		top: 4%;
		transform: translateX(-50%);
		filter: drop-shadow(0 30px 30px rgba(0, 0, 0, 0.5));
	}
	.meta {
		position: relative;
		z-index: 2;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-right: 64px;
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		width: fit-content;
		height: 30px;
		padding: 0 12px;
		border-radius: 10px;
		background: var(--peach);
		color: var(--ink);
		font-size: 12px;
		font-weight: 600;
	}
	.tag.critical {
		background: var(--alert);
		color: #fff;
	}
	.tag.normal {
		background: rgba(255, 255, 255, 0.14);
		color: #f3f2ee;
	}
	.meta h4 {
		font-size: 30px;
		color: #f3f2ee;
	}
	.meta h4 span {
		font-size: 17px;
		opacity: 0.6;
	}
	.meta p {
		font-size: 12px;
		color: rgba(243, 242, 238, 0.62);
	}
	.go {
		position: absolute;
		right: 16px;
		bottom: 16px;
		width: 52px;
		height: 52px;
		border-radius: 16px;
		display: grid;
		place-items: center;
		background: var(--lemon);
		color: var(--ink);
		z-index: 3;
		transition: transform 200ms var(--ease-out);
	}
	.go:hover {
		transform: scale(1.06);
	}

	/* dispatch (glass over the colour cards) */
	.card-log {
		grid-column: 1 / span 2;
		grid-row: 2;
		z-index: 4;
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.3fr);
		gap: 12px;
		padding: 20px 22px;
		position: relative;
		overflow: hidden;
		background: var(--surface-glass);
		color: var(--text);
		transition: box-shadow 220ms;
	}
	.card-log:hover {
		box-shadow: var(--shadow-2);
	}
	.lg-left {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		z-index: 2;
	}
	.lg-status {
		font-size: 14px;
		color: var(--text);
		margin-bottom: 12px;
	}
	.thumbs {
		display: flex;
		gap: 0;
	}
	.tb {
		width: 52px;
		height: 52px;
		border-radius: 16px;
		background: var(--surface-solid);
		border: 2px solid var(--surface-glass);
		display: grid;
		place-items: center;
		margin-right: -8px;
		overflow: hidden;
	}
	.tb :global(svg) {
		transform: scale(1.15);
	}
	.tb.more {
		font-size: 13px;
		font-weight: 600;
		width: 58px;
		border-radius: 18px;
	}
	.lg-map {
		margin: -40px -10px -50px 0;
	}
	.lg-go {
		position: absolute;
		top: 16px;
		right: 16px;
		background: var(--surface-3);
		z-index: 3;
	}

	/* table */
	.tbl {
		margin-top: 22px;
	}
	.toolbar {
		display: flex;
		gap: 10px;
		align-items: center;
		flex-wrap: wrap;
		margin-bottom: 8px;
	}
	.search {
		position: relative;
		flex: 1 1 280px;
		display: flex;
		align-items: center;
		color: var(--muted);
	}
	.search :global(svg) {
		position: absolute;
		left: 18px;
	}
	.search .input {
		height: 50px;
		border-radius: 18px;
		padding-left: 46px;
	}
	.toolbar .select {
		width: 180px;
		height: 50px;
		border-radius: 18px;
	}
	.toolbar .glass-btn {
		width: 50px;
		height: 50px;
		border-radius: 18px;
	}
	.glass-btn.lemon {
		background: var(--lemon);
		border-color: transparent;
		color: var(--ink);
	}
	.table.big td {
		padding-top: 12px;
		padding-bottom: 12px;
	}
	.table.big tbody tr td {
		border-bottom-color: transparent;
	}
	.prod {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.prod span:last-child {
		display: flex;
		flex-direction: column;
	}
	.prod small {
		font-size: 11.5px;
		color: var(--muted);
	}
	.art-thumb {
		width: 52px;
		height: 52px;
		border-radius: 16px;
		background: var(--surface-solid);
		overflow: hidden;
	}
	.art-thumb :global(svg) {
		transform: scale(1.2);
	}
	.prio {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		height: 28px;
		padding: 0 11px;
		border-radius: 10px;
		font-size: 12px;
		font-weight: 600;
	}
	.prio.high {
		background: var(--peach);
		color: var(--ink);
	}
	.prio.crit {
		background: var(--alert);
		color: #fff;
	}
	.prio.norm {
		background: var(--blue);
		color: #fff;
	}

	/* lower */
	.lower {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 14px;
		margin-top: 22px;
	}
	.round-btn.glassy {
		background: var(--surface-3);
	}
	.att,
	.feed {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.ai {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 8px 6px;
		border-radius: 14px;
		transition: background 140ms;
	}
	.ai:hover {
		background: var(--surface-2);
	}
	.ai .ic {
		width: 38px;
		height: 38px;
		border-radius: 12px;
		display: grid;
		place-items: center;
		flex: none;
		background: var(--surface-3);
		color: var(--text);
	}
	.ai.alert .ic {
		background: var(--alert);
		color: #fff;
	}
	.ai.warn .ic {
		background: var(--peach);
		color: var(--ink);
	}
	.ai .t {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.ai strong {
		font-size: 13px;
		font-weight: 550;
		color: var(--text);
	}
	.ai small {
		font-size: 11.5px;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.feed li {
		display: grid;
		grid-template-columns: 30px 1fr auto;
		gap: 10px;
		align-items: start;
		padding: 7px 0;
		font-size: 12.5px;
	}
	.ei {
		width: 30px;
		height: 30px;
		border-radius: 10px;
		display: grid;
		place-items: center;
		background: var(--surface-3);
		color: var(--text);
	}
	.et {
		color: var(--text-2);
		line-height: 1.4;
		padding-top: 6px;
	}
	.feed small {
		color: var(--faint);
		font-size: 11px;
		padding-top: 7px;
		white-space: nowrap;
	}

	@media (max-width: 1280px) {
		.hero {
			grid-template-columns: 1fr 1fr;
			grid-template-rows: 296px 214px auto;
		}
		.card-spot {
			grid-column: 1 / span 2;
			grid-row: 3;
			min-height: 380px;
		}
		.lower {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (max-width: 760px) {
		.hero {
			grid-template-columns: 1fr;
			grid-template-rows: auto;
		}
		.card-orders,
		.card-mach,
		.card-spot,
		.card-log {
			grid-column: 1;
			grid-row: auto;
			min-height: 300px;
			height: auto;
		}
		.card-log {
			margin-top: 0;
			grid-template-columns: 1fr;
		}
		.lower {
			grid-template-columns: 1fr;
		}
		.toolbar .select {
			flex: 1 1 140px;
			width: auto;
		}
	}
</style>
