<script lang="ts">
	import { page } from '$app/state';
	import QRCode from 'qrcode';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { plant, TEST_LABEL } from '$lib/flakt/store.svelte';
	import { MATERIAL_EF, ORG, productById } from '$lib/flakt/data';
	import { day, kg, num } from '$lib/format';

	const serial = $derived(page.params.serial ?? '');
	const w = $derived(plant.workOrders.find((x) => x.serials.includes(serial)));
	const p = $derived(w ? productById(w.product) : undefined);
	const c = $derived(w ? plant.carbonPerUnit(w.product) : null);
	const idx = $derived(w ? w.serials.indexOf(serial) : -1);
	const tests = $derived(plant.tests.filter((t) => t.ref === serial || (w && t.wo === w.id && t.ref === serial)));
	const orderTests = $derived(w ? plant.tests.filter((t) => t.wo === w.id) : []);
	const mass = $derived(p ? Object.values(p.bom).reduce((s, v) => s + v, 0) : 0);
	const recyclable = $derived(p ? (p.bom.steel + p.bom.aluminium + p.bom.copper) / mass : 0);
	let qr = $state('');
	$effect(() => {
		const url = `${location.origin}/passport/${serial}`;
		QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#0f1b2d', light: '#ffffff' } }).then((d) => (qr = d));
	});
	const cell = $derived.by(() => {
		if (!w || !p) return '';
		if (p.cell === 'ahu') return plant.ahuCellsFor(w)[0]?.replace('ahu', 'AHU Assembly Cell ') || 'AHU cells 1–6';
		return { ccu: 'CCU Cell · Multi-DENCO', fab: 'Production / fabrication bay', coil: 'Coil Mfg Cell (AHRI)' }[p.cell] ?? '';
	});
</script>

{#if !w || !p || !c}
	<div class="panel empty">No unit with serial <span class="mono">{serial}</span> exists in this workspace.</div>
{:else}
	<div class="wrap">
		<div class="actions">
			<a class="btn btn-sm" href="/production/{w.id}"><Icon name="chevron" size={12} class="flip" /> {w.id}</a>
			<button class="btn btn-sm" onclick={() => window.print()}><Icon name="download" size={13} /> Print label</button>
		</div>
		<article class="passport panel">
			<header>
				<div>
					<span class="eyebrow">Digital product passport</span>
					<h2>{p.name} <span>· {w.model}</span></h2>
					<p class="mono serial">{serial}</p>
				</div>
				{#if qr}<img src={qr} alt="QR code linking to this passport" width="132" height="132" />{/if}
			</header>
			<div class="grid3">
				<div><span class="eyebrow">Manufacturer</span><b>{ORG.name}</b><small>{ORG.site}, {ORG.city}</small></div>
				<div><span class="eyebrow">Built in</span><b>{cell}</b><small>Order {w.id} · unit {idx + 1} of {w.qty} · released {day(w.created)}</small></div>
				<div><span class="eyebrow">Destination</span><b>{w.customer}</b><small>{w.project} · {w.city}</small></div>
			</div>

			<section>
				<h3>Carbon footprint</h3>
				<div class="cf">
					<div class="big"><b class="num">{kg(c.total)}</b><small>CO₂e per unit · cradle-to-gate</small></div>
					<div class="parts">
						{#each c.parts as x (x.k)}<div><span>{x.k}</span><div class="bar grow cyan"><span style="width:{(x.v / c.total) * 100}%"></span></div><b class="num">{kg(x.v)}</b></div>{/each}
						<div><span>assembly energy</span><div class="bar grow warn"><span style="width:{(c.energy / c.total) * 100}%"></span></div><b class="num">{kg(c.energy)}</b></div>
					</div>
				</div>
			</section>

			<div class="g2">
				<section>
					<h3>Material composition</h3>
					<table class="table">
						<tbody>
							{#each Object.entries(p.bom) as [k, v] (k)}<tr><td style="text-transform:capitalize">{k}</td><td class="r num">{num(v)} kg</td><td class="r num fine">{MATERIAL_EF[k as keyof typeof MATERIAL_EF]} kg/kg</td></tr>{/each}
							<tr><td><strong>Total mass</strong></td><td class="r num"><strong>{num(mass)} kg</strong></td><td class="r fine">{Math.round(recyclable * 100)}% metal, recyclable</td></tr>
						</tbody>
					</table>
				</section>
				<section>
					<h3>Quality & certification</h3>
					<ul class="certs">{#each p.certs as cc (cc)}<li><Icon name="shield" size={13} />{cc}</li>{/each}</ul>
					{#each tests.length ? tests : orderTests.slice(0, 3) as t (t.id)}
						<div class="t"><span class="pill {t.result === 'pass' ? 'pill-ok' : t.result === 'fail' ? 'pill-alert' : 'pill-violet'}">{t.result}</span><span>{TEST_LABEL[t.kind]}{t.ref !== serial ? ' (batch)' : ''}</span><small class="mono">{t.id}</small></div>
					{:else}
						<p class="fine">End-of-line test record will attach when the unit is tested.</p>
					{/each}
				</section>
			</div>
			<footer class="fine">Issued by ZENRES for {ORG.short}. Footprint uses pilot emission factors and India grid factor {ORG.gridEf} kgCO₂/kWh; not a third-party verified EPD.</footer>
		</article>
	</div>
{/if}

<style>
	.wrap {
		max-width: 920px;
		margin: 0 auto;
	}
	.actions {
		display: flex;
		justify-content: space-between;
		margin-bottom: 12px;
	}
	.actions :global(.flip) {
		transform: rotate(180deg);
	}
	.passport {
		display: flex;
		flex-direction: column;
		gap: 20px;
		padding: 28px;
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 20px;
		padding-bottom: 18px;
		border-bottom: 1px solid var(--border);
	}
	h2 {
		font-size: 26px;
		margin-top: 6px;
	}
	h2 span {
		color: var(--muted);
		font-weight: 500;
		font-size: 18px;
	}
	.serial {
		margin-top: 6px;
		font-size: 15px;
		color: var(--accent);
		font-weight: 600;
	}
	img {
		border-radius: 10px;
		border: 1px solid var(--border);
		background: #fff;
		padding: 6px;
	}
	.grid3 {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 14px;
	}
	.grid3 div {
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.grid3 b {
		color: var(--text);
		font-size: 14px;
	}
	.grid3 small {
		color: var(--muted);
		font-size: 12px;
	}
	h3 {
		font-size: 13px;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
		margin-bottom: 10px;
	}
	.cf {
		display: grid;
		grid-template-columns: 220px 1fr;
		gap: 20px;
		align-items: center;
	}
	.big {
		display: flex;
		flex-direction: column;
		padding: 18px;
		border-radius: 14px;
		background: linear-gradient(135deg, var(--lemon), var(--peach));
	}
	.big b {
		font-size: 38px;
		font-weight: 300;
		color: var(--ink);
		letter-spacing: -0.02em;
	}
	.big small {
		color: rgba(13, 12, 11, 0.7);
		font-size: 12px;
	}
	.parts {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.parts div {
		display: grid;
		grid-template-columns: 120px 1fr 70px;
		gap: 10px;
		align-items: center;
		font-size: 12px;
		color: var(--text-2);
	}
	.parts span:first-child {
		text-transform: capitalize;
	}
	.parts b {
		text-align: right;
		color: var(--text);
	}
	.certs {
		list-style: none;
		padding: 0;
		margin: 0 0 10px;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.certs li {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 5px 9px;
		border-radius: 8px;
		background: var(--surface-2);
		border: 1px solid var(--border);
		font-size: 12px;
		color: var(--text-2);
	}
	.certs :global(svg) {
		color: var(--ok);
	}
	.t {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 0;
		font-size: 12.5px;
		color: var(--text);
	}
	.t small {
		margin-left: auto;
		color: var(--muted);
	}
	footer {
		border-top: 1px solid var(--border);
		padding-top: 14px;
	}
	@media (max-width: 760px) {
		.grid3,
		.cf {
			grid-template-columns: 1fr;
		}
	}
	@media print {
		:global(.side),
		:global(.top),
		:global(.foot),
		.actions {
			display: none !important;
		}
		.passport {
			box-shadow: none;
			border: 0;
		}
	}
</style>
