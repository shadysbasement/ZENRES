<script lang="ts">
	/**
	 * Five-stage domestic manufacturing & dispatch flow:
	 * Tally & Costing → 3D Plant Twin → Quality & Stock → GST & Dispatch → FreightLink & POD.
	 */
	import { onMount } from 'svelte';
	import { DOMESTIC_STAGES } from '$lib/content';

	let active = $state(0);
	let panels: HTMLElement[] = [];

	onMount(() => {
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) if (e.isIntersecting) active = Number((e.target as HTMLElement).dataset.i);
			},
			{ rootMargin: '-40% 0px -40% 0px' }
		);
		panels.forEach((p) => io.observe(p));
		return () => io.disconnect();
	});
</script>

<section class="flow container-wide" id="lifecycle" aria-label="Five domestic dispatch stages">
	<aside class="index">
		<span class="eyebrow"><span class="idx">02</span> — Domestic dispatch flow</span>
		<ol role="list" aria-hidden="true">
			{#each DOMESTIC_STAGES as s, i (s.n)}
				<li class:on={i === active} class:done={i < active}><span class="num">{s.n}</span>{s.name}</li>
			{/each}
		</ol>
		<div class="meter"><span style="transform:scaleY({(active + 1) / DOMESTIC_STAGES.length})"></span></div>
		<a class="avail" href="/features">See live Tally, 3D Twin &amp; FreightLink modules →</a>
	</aside>

	<div class="panels">
		{#each DOMESTIC_STAGES as s, i (s.n)}
			<article class="panel" class:on={i <= active} data-i={i} bind:this={panels[i]}>
				<div class="text">
					<span class="eyebrow">Stage {s.n} — {s.name}</span>
					<h3>{s.title} <span>{s.accent}</span></h3>
					<p>{s.body}</p>
					<ul role="list">
						{#each s.points as pt (pt)}<li>{pt}</li>{/each}
					</ul>
				</div>

				<div class="mock">
					{#if i === 0}
						<div class="m-tally">
							<div class="mt-head"><span>TALLY.ERP 9 · DAY BOOK SYNC</span><span class="pill-tag">Idempotent</span></div>
							<b class="mt-title">Batch A-104 · Aluminium Extrusion 6063</b>
							{#each [['Raw billet · 6.2 t', '14,88,000'], ['Job-work anodising', '1,42,000'], ['Power & DG fuel', '68,400'], ['Wastage allowance (4.5%)', '66,960'], ['Factory overhead', '94,200']] as [k, v], j (k)}
								<div class="mt-row" style="--j:{j}"><span>{k}</span><span class="mono">₹ {v}</span></div>
							{/each}
							<div class="mt-total">
								<div><small>EX-WORKS CHAKAN · MARGIN</small><strong>₹ 24,18,000</strong></div>
								<div class="r"><small>net margin</small><em>23.1%</em></div>
							</div>
						</div>
					{:else if i === 1}
						<div class="m-twin">
							<div class="tw-head"><span class="mono">CHAKAN PLANT · 3D TWIN TELEMETRY</span><span class="live-dot">36 on shift</span></div>
							<div class="tw-zones">
								{#each [['PROD-A', 'Smelting & Casting', '142 kW', '11/12 workers', true], ['PROD-B', 'Extrusion Line', '118 kW', '12/12 workers', true], ['PACK-01', 'Bundling & QR', '34 kW', '07/08 workers', false], ['WH-01', 'Dispatch Bay', '16 kW', '06/06 workers', false]] as [code, name, kw, staff, hot] (code)}
									<div class="zone" class:hot>
										<div class="z-top"><span class="mono">{code}</span><span class="mono z-kw">{kw}</span></div>
										<b>{name}</b>
										<small>{staff}</small>
									</div>
								{/each}
							</div>
							<div class="tw-foot mono">Scope 1 + 2 meter logs · synced across every open tab</div>
						</div>
					{:else if i === 2}
						<div class="m-qc">
							<div class="qc-head"><span>FLOOR QC &amp; INVENTORY</span><span class="mono">3.2 / 6.0 t WIP</span></div>
							<div class="qc-gates">
								{#each [['Raw Billet', 'Spectro check · PASS'], ['Dimensional', '±0.08 mm · PASS'], ['Surface Finish', 'Anodise 18 µm · PASS']] as [k, v], j (k)}
									<div class="gate" style="--j:{j}"><small>0{j + 1}</small><b>{k}</b><span>{v}</span></div>
								{/each}
							</div>
							<div class="inv-bars">
								{#each [['Raw materials', 78, '₹ 2.21 Cr'], ['Work in progress', 46, '₹ 39.8 L'], ['Finished goods', 64, '₹ 84.5 L']] as [lbl, w, val] (lbl)}
									<div class="ibar">
										<div class="ib-top"><span>{lbl}</span><span class="mono">{val}</span></div>
										<div class="ib-track"><span style="width:{w}%"></span></div>
									</div>
								{/each}
							</div>
						</div>
					{:else if i === 3}
						<div class="m-gst">
							<div class="gst-grid">
								{#each [['Tax Invoice', 'INV/26-27/0418'], ['e-Invoice IRN', '9f2c…41a8 verified'], ['e-Way Bill', 'EWB-4410-8912-03'], ['Delivery Challan', 'CH-1104 · Gate out'], ['Batch QR Tag', 'A-104 · Verified'], ['GST Ledger', 'CGST + SGST 18%']] as [k, v], j (k)}
									<div class="gdoc" style="--j:{j}"><b>{k}</b><span class="mono">{v}</span></div>
								{/each}
							</div>
							<div class="gst-foot"><span>One order drafts every domestic dispatch record automatically.</span></div>
						</div>
					{:else}
						<div class="m-fl">
							<div class="fl-top">
								<span class="mono">FREIGHTLINK INDIA · DEL ↔ BOM</span>
								<span class="fl-pill">Backhaul matched</span>
							</div>
							<div class="fl-cards">
								<div class="fl-box">
									<small>OUTBOUND</small>
									<b>Chakan → Delhi NCR</b>
									<span>MH-14-HG-3320 · 14 t closed body</span>
								</div>
								<div class="fl-box dark">
									<small>RETURN NETWORK LOAD</small>
									<b>Okhla → Pune (14 km detour)</b>
									<span>40 L diesel avoided · Digital POD → Tally</span>
								</div>
							</div>
						</div>
					{/if}
				</div>
			</article>
		{/each}
	</div>
</section>

<style>
	.flow {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 9fr);
		gap: clamp(24px, 4vw, 72px);
		padding-block: clamp(80px, 10vw, 140px);
	}
	.index {
		position: sticky;
		top: 120px;
		align-self: start;
		display: flex;
		flex-direction: column;
		gap: 28px;
	}
	.index ol {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.index li {
		display: flex;
		align-items: baseline;
		gap: 14px;
		padding: 8px 0;
		font-size: 21px;
		font-weight: 700;
		letter-spacing: -0.03em;
		color: var(--border-strong);
		transition: color 500ms var(--ease-out), transform 600ms var(--ease-expo);
	}
	.index li .num {
		font-family: var(--font-mark);
		font-size: 11px;
		font-weight: 400;
		letter-spacing: 0;
		color: inherit;
	}
	.index li.done {
		color: var(--ink-faint);
	}
	.index li.on {
		color: var(--ink-primary);
		transform: translateX(8px);
	}
	.avail {
		font-size: 12.5px;
		color: var(--ink-faint);
		max-width: 24ch;
		line-height: 1.5;
	}
	.avail:hover {
		color: var(--ink-primary);
	}
	.meter {
		width: 2px;
		height: 100px;
		background: var(--border-hairline);
		overflow: hidden;
	}
	.meter span {
		display: block;
		height: 100%;
		background: var(--ink-primary);
		transform-origin: top;
		transition: transform 700ms var(--ease-expo);
	}

	.panels {
		display: flex;
		flex-direction: column;
	}
	.panel {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		gap: clamp(24px, 4vw, 64px);
		align-items: center;
		min-height: 76vh;
		padding-block: 56px;
		border-top: 1px solid var(--border-hairline);
	}
	.panel:first-child {
		border-top: 0;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 18px;
		opacity: 0.3;
		transform: translateY(14px);
		transition: opacity 750ms var(--ease-expo), transform 850ms var(--ease-expo);
	}
	.panel.on .text {
		opacity: 1;
		transform: none;
	}
	.text h3 {
		font-size: clamp(2rem, 3.2vw, 3.3rem);
		letter-spacing: -0.045em;
		line-height: 1.02;
	}
	.text h3 span {
		display: block;
		color: var(--zr-steel);
	}
	.text p {
		line-height: 1.65;
		max-width: 46ch;
	}
	.text ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 9px;
		font-weight: 600;
		color: var(--ink-primary);
	}
	.text li {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 14px;
	}
	.text li::before {
		content: '';
		width: 6px;
		height: 6px;
		background: var(--ink-primary);
		transform: rotate(45deg);
		flex: none;
	}

	.mock {
		background: var(--surface-card);
		border: 1px solid var(--border-hairline);
		border-radius: 22px;
		padding: clamp(20px, 3vw, 32px);
		box-shadow: var(--shadow-float);
	}

	/* Stage 01: Tally */
	.mt-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		font-family: var(--font-mono);
		font-size: 11px;
		color: var(--ink-faint);
		margin-bottom: 10px;
	}
	.pill-tag {
		padding: 3px 9px;
		border-radius: 999px;
		background: #e7f1fc;
		color: #436c9b;
		font-weight: 600;
	}
	.mt-title {
		display: block;
		font-size: 1.1rem;
		color: var(--ink-primary);
		margin-bottom: 14px;
	}
	.mt-row {
		display: flex;
		justify-content: space-between;
		padding: 9px 0;
		border-bottom: 1px solid var(--border-hairline);
		font-size: 13px;
		color: var(--ink-secondary);
	}
	.mt-total {
		margin-top: 14px;
		padding: 16px 18px;
		border-radius: 14px;
		background: #111111;
		color: #f5f5f6;
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
	}
	.mt-total small {
		display: block;
		font-family: var(--font-mono);
		font-size: 10px;
		color: #8a8f98;
	}
	.mt-total strong {
		font-size: 1.6rem;
		letter-spacing: -0.03em;
	}
	.mt-total .r {
		text-align: right;
	}
	.mt-total em {
		font-style: normal;
		font-weight: 700;
		color: #99c7f2;
	}

	/* Stage 02: 3D Twin */
	.tw-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 11px;
		color: var(--ink-faint);
		margin-bottom: 14px;
	}
	.live-dot {
		padding: 3px 9px;
		border-radius: 999px;
		background: #111111;
		color: #99c7f2;
		font-family: var(--font-mono);
	}
	.tw-zones {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}
	.zone {
		padding: 14px;
		border-radius: 14px;
		border: 1px solid var(--border-hairline);
		background: var(--surface-canvas);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.zone.hot {
		background: #151618;
		border-color: #2e3035;
		color: #f5f5f6;
	}
	.z-top {
		display: flex;
		justify-content: space-between;
		font-size: 10.5px;
		color: #8a8f98;
	}
	.zone.hot .z-kw {
		color: #99c7f2;
	}
	.zone b {
		font-size: 14px;
		margin-top: 4px;
	}
	.zone small {
		font-size: 11.5px;
		color: var(--ink-muted);
	}
	.zone.hot small {
		color: #b9bcc2;
	}
	.tw-foot {
		margin-top: 12px;
		font-size: 11px;
		color: var(--ink-muted);
	}

	/* Stage 03: QC & Stock */
	.qc-head {
		display: flex;
		justify-content: space-between;
		font-size: 11px;
		color: var(--ink-faint);
		margin-bottom: 12px;
	}
	.qc-gates {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
		margin-bottom: 16px;
	}
	.gate {
		padding: 12px;
		border-radius: 12px;
		border: 1px solid var(--border-hairline);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.gate small {
		font-family: var(--font-mono);
		font-size: 10px;
		color: var(--ink-faint);
	}
	.gate b {
		font-size: 13px;
		color: var(--ink-primary);
	}
	.gate span {
		font-size: 11px;
		color: #436c9b;
		font-weight: 600;
	}
	.inv-bars {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.ib-top {
		display: flex;
		justify-content: space-between;
		font-size: 12px;
		color: var(--ink-secondary);
		margin-bottom: 5px;
	}
	.ib-track {
		height: 6px;
		border-radius: 999px;
		background: var(--surface-subtle);
		overflow: hidden;
	}
	.ib-track span {
		display: block;
		height: 100%;
		background: #436c9b;
		border-radius: 999px;
	}

	/* Stage 04: GST */
	.gst-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}
	.gdoc {
		padding: 13px 14px;
		border-radius: 12px;
		border: 1px solid var(--border-hairline);
		background: var(--surface-canvas);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.gdoc b {
		font-size: 13.5px;
		color: var(--ink-primary);
	}
	.gdoc span {
		font-size: 11px;
		color: #436c9b;
	}
	.gst-foot {
		margin-top: 12px;
		font-size: 12px;
		color: var(--ink-muted);
	}

	/* Stage 05: FreightLink */
	.fl-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 11px;
		color: var(--ink-faint);
		margin-bottom: 14px;
	}
	.fl-pill {
		padding: 4px 10px;
		border-radius: 999px;
		background: #f1eafa;
		color: #8265a8;
		font-weight: 600;
	}
	.fl-cards {
		display: grid;
		gap: 10px;
	}
	.fl-box {
		padding: 16px;
		border-radius: 14px;
		border: 1px solid var(--border-hairline);
		background: var(--surface-canvas);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.fl-box small {
		font-family: var(--font-mono);
		font-size: 10px;
		color: var(--ink-faint);
	}
	.fl-box b {
		font-size: 15px;
		color: var(--ink-primary);
	}
	.fl-box span {
		font-size: 12.5px;
		color: var(--ink-secondary);
	}
	.fl-box.dark {
		background: #111111;
		border-color: #111111;
		color: #f5f5f6;
	}
	.fl-box.dark small {
		color: #99c7f2;
	}
	.fl-box.dark b {
		color: #f5f5f6;
	}
	.fl-box.dark span {
		color: #b9bcc2;
	}

	@media (max-width: 1100px) {
		.flow {
			grid-template-columns: 1fr;
		}
		.index {
			display: none;
		}
		.panel {
			grid-template-columns: 1fr;
			min-height: 0;
		}
	}
	@media (max-width: 640px) {
		.tw-zones,
		.qc-gates,
		.gst-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
