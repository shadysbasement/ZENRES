<script lang="ts">
	/**
	 * The six planned export stages from the film, as a sticky-scroll chapter: the index on the left
	 * follows whichever stage is in view, and each stage's mock plays when it becomes active.
	 */
	import { onMount } from 'svelte';

	const STAGES = [
		{ n: '01', name: 'Costing', title: 'Price it right,', accent: 'first time.', body: 'Planned costing workflow rolling BOM, wastage, powder coating, antique finish, packing and inland freight into an FOB quote — with RoDTEP, drawback and FX cover in view.', points: ['BOM & wastage costing', 'Incentives in the margin', 'Planned FX quote tracking'] },
		{ n: '02', name: 'Production', title: 'Approved once.', accent: 'Tracked to the day.', body: 'Designed so prototypes check against the buyer’s CAD, finishes are logged, and planned Time & Action milestones flag delays while there is still buffer to absorb them.', points: ['Prototype vs CAD sign-off', 'Finish & job-worker log', 'Planned T&A delay alerts'] },
		{ n: '03', name: 'Quality', title: 'Three inspections.', accent: 'Zero surprises.', body: 'Planned scheduling for inline, midline and final inspections — plus accredited drop tests — tied to the T&A and structured to attach pass records to each order.', points: ['Inline · midline · final', 'AQL sampling records', 'Lab & drop-test reports'] },
		{ n: '04', name: 'Compliance', title: 'Audit-ready.', accent: 'Always.', body: 'A planned single vault for Sedex, environmental clearance, IEC, RCMC, AD code, LUT, ISPM-15 and ECGC — built to surface upcoming renewals before certificates lapse.', points: ['Planned certificate vault', 'Early renewal reminders', 'Buyer audit pack workflow'] },
		{ n: '05', name: 'Shipping', title: 'Export paperwork,', accent: 'from one order.', body: 'Designed so one purchase order drafts the invoice, packing list, e-invoice, e-way bill, shipping bill and certificate of origin — with milestones tracked from factory gate to vessel.', points: ['Docs drafted from the PO', 'ICEGATE workflow roadmap', 'Checkpoint tracking to vessel'] },
		{ n: '06', name: 'Payment', title: 'Get paid.', accent: 'Close the loop.', body: 'Planned tracking for original B/L release against funds received, followed by e-BRC, RoDTEP, drawback and GST reconciliation.', points: ['B/L held until paid', 'e-BRC, RoDTEP, drawback', 'Realisation tracking'] }
	];

	let active = $state(0);
	let panels: HTMLElement[] = [];

	onMount(() => {
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) if (e.isIntersecting) active = Number((e.target as HTMLElement).dataset.i);
			},
			{ rootMargin: '-45% 0px -45% 0px' }
		);
		panels.forEach((p) => io.observe(p));
		return () => io.disconnect();
	});
</script>

<section class="flow container-wide" aria-label="Six planned export stages">
	<aside class="index">
		<span class="eyebrow"><span class="idx">03</span> — Stage by stage</span>
		<ol role="list" aria-hidden="true">
			{#each STAGES as s, i (s.n)}
				<li class:on={i === active} class:done={i < active}><span class="num">{s.n}</span>{s.name}</li>
			{/each}
		</ol>
		<div class="meter"><span style="transform:scaleY({(active + 1) / STAGES.length})"></span></div>
		<a class="avail" href="/features">Product roadmap — see what’s interactive or live today →</a>
	</aside>

	<div class="panels">
		{#each STAGES as s, i (s.n)}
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
						<div class="m-quote">
							<div class="mq-head"><span>QUOTE · AL-LNT-320</span><span>4,800 pcs</span></div>
							<b class="mq-title">Antique brass lantern</b>
							{#each [['Raw material · brass 1.2 kg', '486'], ['Wastage 6%', '29'], ['Powder coating', '42'], ['Antique finish', '58'], ['Labour & overhead', '96'], ['Packing · 5-ply', '38'], ['Freight → ICD Dadri', '14']] as [k, v], j (k)}
								<div class="mq-row" style="--j:{j}"><span>{k}</span><span>₹ {v}</span></div>
							{/each}
							<div class="mq-total">
								<div><small>FOB NHAVA SHEVA · PER PIECE</small><strong>$10.72</strong></div>
								<div class="r"><small>incentives</small><em>+2.4%</em></div>
							</div>
						</div>
					{:else if i === 1}
						<div class="m-prod">
							<svg viewBox="0 0 200 220" class="lantern" aria-hidden="true">
								<circle cx="100" cy="16" r="9" /><path d="M100 25v16M70 41h60l20 23H50zM59 64h82v112H59zM75 170v-76a10 10 0 0 1 20 0v76M105 170v-76a10 10 0 0 1 20 0v76M50 176h100l-9 15H59zM66 191v11M134 191v11" />
							</svg>
							<span class="stamp">APPROVED</span>
							<div class="gantt">
								{#each [['CAD sign-off', 0, 8, 1], ['Raw material', 5, 20, 1], ['Fabrication', 20, 35, 1], ['Powder coating', 50, 15, 0.7], ['Antique finish', 62, 15, 0], ['Packing', 75, 12, 0]] as [k, x, w, done], j (k)}
									<div class="g-row" style="--j:{j}">
										<span>{k}</span>
										<i style="--x:{x}%; --w:{w}%"><b style="--d:{done}"></b></i>
									</div>
								{/each}
								<em class="today"></em>
								<div class="alert"><small>DELAY FLAGGED</small>Powder coating +2 days · buffer absorbed</div>
							</div>
						</div>
					{:else if i === 2}
						<div class="m-qc">
							<div class="qc-count"><strong>4,800</strong><span>/ 4,800 pcs</span></div>
							<div class="qc-bar"><i></i>{#each [15, 50, 100] as g (g)}<b style="left:{g}%"></b>{/each}</div>
							<div class="qc-gates">
								{#each [['Inline', 'Sampled 80 · 0 critical'], ['Midline', 'AQL 2.5 · passed'], ['Final', '315 pcs audited']] as [k, v], j (k)}
									<div class="gate" style="--j:{j}"><small>0{j + 1}</small><b>{k}</b><span>{v}</span><em>PASS</em></div>
								{/each}
							</div>
							<div class="drop"><span class="box"></span><div><b>Drop test passed</b><span>Accredited lab report attached</span></div></div>
						</div>
					{:else if i === 3}
						<div class="m-vault">
							{#each [['Sedex · SMETA', 72, 'Valid · 214 days'], ['IEC', 100, 'Active'], ['AD code', 100, '3 ports'], ['RCMC', 11, 'Renewal drafted'], ['LUT', 66, 'FY 26–27 filed'], ['ISPM-15', 100, 'Certified']] as [k, v, st], j (k)}
								<div class="cert" class:hot={k === 'RCMC'} style="--j:{j}; --v:{v}">
									<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" class="bg" /><circle cx="20" cy="20" r="16" class="fg" pathLength="100" /></svg>
									<b>{k}</b><span>{st}</span>
								</div>
							{/each}
						</div>
					{:else if i === 4}
						<div class="m-ship">
							<div class="docs">
								{#each ['Commercial invoice', 'Packing list', 'E-invoice · IRN', 'E-way bill', 'Shipping bill', 'Cert. of origin'] as d, j (d)}
									<div class="doc" style="--j:{j}"><span>{d}</span><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="M7 12.4l3.2 3.2L17 8.8" /></svg></div>
								{/each}
							</div>
							<div class="route">
								<i class="line"><b></b></i>
								{#each [['Factory', 'Gate out'], ['ICD Dadri', 'Shipping bill'], ['Nhava Sheva', 'LEO granted'], ['On board', 'B/L issued']] as [k, v], j (k)}
									<div class="stop" style="--j:{j}"><span class="dot"></span><b>{k}</b><small>{v}</small></div>
								{/each}
							</div>
						</div>
					{:else}
						<div class="m-pay">
							<div class="pay-top">
								<div class="bl"><small>ORIGINAL · 3/3</small><b>Bill of lading</b><span class="lock"></span></div>
								<div class="funds"><small>FUNDS RECEIVED</small><strong>$51,456</strong><span>realised in 12 days</span></div>
							</div>
							<div class="pay-tiles">
								{#each [['e-BRC', 'Issued via DGFT'], ['RoDTEP', '₹ 41,800 claimed'], ['Drawback', '₹ 28,300 claimed'], ['Cycle closed', 'GST reconciled']] as [k, v], j (k)}
									<div class="tile" class:dark={j === 3} style="--j:{j}"><b>{k}</b><span>{v}</span></div>
								{/each}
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
		font-size: 22px;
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
		max-width: 22ch;
		line-height: 1.5;
		pointer-events: auto;
	}
	.avail:hover {
		color: var(--ink-primary);
	}
	.meter {
		width: 2px;
		height: 120px;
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
		min-height: 86vh;
		padding-block: 64px;
		border-top: 1px solid var(--border-hairline);
	}
	.panel:first-child {
		border-top: 0;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 20px;
		opacity: 0.25;
		transform: translateY(16px);
		transition: opacity 800ms var(--ease-expo), transform 900ms var(--ease-expo);
	}
	.panel.on .text {
		opacity: 1;
		transform: none;
	}
	.text h3 {
		font-size: clamp(2rem, 3.2vw, 3.4rem);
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
		gap: 10px;
		font-weight: 600;
		color: var(--ink-primary);
		font-size: 15px;
	}
	.text li {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.text li::before {
		content: '';
		width: 7px;
		height: 7px;
		background: var(--ink-primary);
		transform: rotate(45deg);
	}

	/* shared mock frame */
	.mock {
		position: relative;
		border-radius: 28px;
		background: var(--surface-card);
		border: 1px solid var(--border-hairline);
		padding: clamp(20px, 2.4vw, 34px);
		box-shadow: var(--shadow-pop);
		opacity: 0;
		transform: translateY(40px) scale(0.98);
		transition: opacity 900ms var(--ease-expo), transform 1100ms var(--ease-expo);
		overflow: hidden;
	}
	.panel.on .mock {
		opacity: 1;
		transform: none;
	}
	small {
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.16em;
		color: var(--ink-faint);
	}
	/* stagger helper for children with --j */
	.mock [style*='--j'] {
		opacity: 0;
		transform: translateY(12px);
		transition: opacity 600ms var(--ease-expo), transform 700ms var(--ease-expo);
		transition-delay: calc(300ms + var(--j) * 90ms);
	}
	.panel.on .mock [style*='--j'] {
		opacity: 1;
		transform: none;
	}

	/* 01 quote */
	.mq-head {
		display: flex;
		justify-content: space-between;
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.16em;
		color: var(--ink-faint);
	}
	.mq-title {
		display: block;
		margin: 6px 0 14px;
		font-size: 24px;
		letter-spacing: -0.02em;
		color: var(--ink-primary);
	}
	.mq-row {
		display: flex;
		justify-content: space-between;
		padding: 10px 0;
		border-bottom: 1px solid var(--border-hairline);
		font-size: 14px;
	}
	.mq-row span:last-child {
		font-weight: 700;
		color: var(--ink-primary);
		font-variant-numeric: tabular-nums;
	}
	.mq-total {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		margin: 18px calc(-1 * clamp(20px, 2.4vw, 34px)) calc(-1 * clamp(20px, 2.4vw, 34px));
		padding: 22px clamp(20px, 2.4vw, 34px);
		background: #111;
		color: #f5f5f6;
	}
	.mq-total strong {
		display: block;
		font-size: clamp(44px, 5vw, 68px);
		letter-spacing: -0.05em;
		line-height: 1;
	}
	.mq-total small {
		display: block;
		margin-bottom: 8px;
		line-height: 1.3;
	}
	.mq-total .r {
		text-align: right;
	}
	.mq-total em {
		display: block;
		font-style: normal;
		font-size: 28px;
		font-weight: 700;
		color: var(--zr-sky);
	}

	/* 02 production */
	.m-prod {
		display: grid;
		grid-template-columns: 150px 1fr;
		gap: 24px;
		align-items: center;
	}
	.lantern {
		width: 100%;
	}
	.lantern circle,
	.lantern path {
		fill: none;
		stroke: var(--ink-primary);
		stroke-width: 2.4;
		stroke-linejoin: round;
		stroke-dasharray: 900;
		stroke-dashoffset: 900;
		transition: stroke-dashoffset 1800ms var(--ease-in-out) 200ms;
	}
	.panel.on .lantern circle,
	.panel.on .lantern path {
		stroke-dashoffset: 0;
	}
	.stamp {
		position: absolute;
		left: 34px;
		top: 120px;
		padding: 6px 12px;
		border: 2.5px solid var(--ink-primary);
		border-radius: 8px;
		font-family: var(--font-mark);
		font-size: 13px;
		color: var(--ink-primary);
		background: rgba(255, 255, 255, 0.8);
		opacity: 0;
		transform: rotate(-12deg) scale(2);
		transition: all 300ms cubic-bezier(0.34, 1.56, 0.64, 1) 1700ms;
	}
	.panel.on .stamp {
		opacity: 1;
		transform: rotate(-12deg) scale(1);
	}
	.gantt {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.g-row {
		display: grid;
		grid-template-columns: 110px 1fr;
		align-items: center;
		gap: 10px;
		font-size: 12.5px;
		font-weight: 600;
		color: var(--ink-secondary);
	}
	.g-row i {
		position: relative;
		height: 12px;
		border-radius: 99px;
		background: var(--surface-subtle);
	}
	.g-row i b {
		position: absolute;
		left: var(--x);
		width: var(--w);
		top: 0;
		bottom: 0;
		border-radius: 99px;
		background: linear-gradient(90deg, #111 calc(var(--d) * 100%), var(--border-strong) calc(var(--d) * 100%));
	}
	.today {
		position: absolute;
		left: calc(110px + 10px + (100% - 120px) * 0.62);
		top: -6px;
		bottom: 40px;
		width: 2px;
		background: var(--zr-blue);
	}
	.alert {
		position: relative;
		z-index: 1;
		margin-top: 6px;
		padding: 12px 14px;
		border-radius: 12px;
		background: #111;
		color: #f5f5f6;
		font-size: 13px;
		font-weight: 600;
	}
	.alert small {
		display: block;
		color: #8a8f98;
		margin-bottom: 2px;
	}

	/* 03 quality */
	.qc-count strong {
		font-size: 44px;
		letter-spacing: -0.04em;
		color: var(--ink-primary);
	}
	.qc-count span {
		margin-left: 8px;
		color: var(--ink-faint);
		font-weight: 600;
	}
	.qc-bar {
		position: relative;
		height: 10px;
		margin: 14px 0 22px;
		border-radius: 99px;
		background: var(--surface-subtle);
	}
	.qc-bar i {
		position: absolute;
		inset: 0;
		border-radius: 99px;
		background: linear-gradient(90deg, var(--zr-blue), var(--zr-sky));
		transform: scaleX(0);
		transform-origin: left;
		transition: transform 1600ms var(--ease-in-out) 200ms;
	}
	.panel.on .qc-bar i {
		transform: none;
	}
	.qc-bar b {
		position: absolute;
		top: -6px;
		width: 2px;
		height: 22px;
		background: var(--ink-primary);
	}
	.qc-gates {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
	}
	.gate {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 16px;
		border-radius: 16px;
		border: 1px solid var(--border-strong);
	}
	.gate b {
		font-size: 18px;
		color: var(--ink-primary);
	}
	.gate span {
		font-size: 12.5px;
	}
	.gate em {
		align-self: flex-start;
		margin-top: 8px;
		padding: 3px 8px;
		border: 2px solid var(--ink-primary);
		border-radius: 6px;
		font-style: normal;
		font-family: var(--font-mark);
		font-size: 11px;
		color: var(--ink-primary);
		transform: rotate(-8deg);
	}
	.drop {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-top: 14px;
		padding: 14px 16px;
		border-radius: 16px;
		background: #111;
		color: #f5f5f6;
	}
	.drop b {
		display: block;
	}
	.drop span:not(.box) {
		font-size: 13px;
		color: #8a8f98;
	}
	.box {
		width: 34px;
		height: 30px;
		border-radius: 4px;
		background: linear-gradient(135deg, #dcdce0, #8a8f98);
		flex-shrink: 0;
	}
	.panel.on .box {
		animation: drop 1100ms cubic-bezier(0.5, 0, 0.6, 1.4) 600ms both;
	}
	@keyframes drop {
		0% {
			transform: translateY(-40px);
		}
		60% {
			transform: translateY(0) scaleY(0.8);
		}
		80% {
			transform: translateY(-6px);
		}
		100% {
			transform: none;
		}
	}

	/* 04 compliance */
	.m-vault {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 12px;
	}
	.cert {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 18px;
		border-radius: 18px;
		background: #111;
		color: #8a8f98;
		font-size: 12.5px;
	}
	.cert b {
		margin-top: 18px;
		font-size: 17px;
		color: #f5f5f6;
	}
	.cert svg {
		width: 44px;
		height: 44px;
		transform: rotate(-90deg);
	}
	.cert .bg {
		fill: none;
		stroke: #2e3035;
		stroke-width: 4;
	}
	.cert .fg {
		fill: none;
		stroke: var(--zr-sky);
		stroke-width: 4;
		stroke-linecap: round;
		stroke-dasharray: 0 100;
		transition: stroke-dasharray 1400ms var(--ease-expo) 500ms;
	}
	.panel.on .cert .fg {
		stroke-dasharray: var(--v) 100;
	}
	.cert.hot {
		background: var(--zr-lilac-soft);
		color: #3a2d52;
	}
	.cert.hot b {
		color: #111;
	}
	.cert.hot .bg {
		stroke: rgba(17, 17, 17, 0.15);
	}
	.cert.hot .fg {
		stroke: var(--zr-lilac);
	}

	/* 05 shipping */
	.docs {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
	}
	.doc {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 14px;
		border-radius: 14px;
		border: 1px solid var(--border-strong);
		font-size: 13.5px;
		font-weight: 700;
		color: var(--ink-primary);
	}
	.doc svg circle {
		fill: var(--ink-primary);
	}
	.doc svg path {
		fill: none;
		stroke: #fff;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.route {
		position: relative;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		margin-top: 30px;
		padding-top: 6px;
	}
	.route .line {
		position: absolute;
		left: 12.5%;
		right: 12.5%;
		top: 13px;
		height: 2px;
		background: var(--surface-subtle);
	}
	.route .line b {
		display: block;
		height: 100%;
		background: var(--ink-primary);
		transform: scaleX(0);
		transform-origin: left;
		transition: transform 1800ms var(--ease-in-out) 800ms;
	}
	.panel.on .route .line b {
		transform: none;
	}
	.stop {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		text-align: center;
	}
	.stop .dot {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--surface-card);
		border: 2.5px solid var(--ink-primary);
		margin-bottom: 8px;
	}
	.stop b {
		font-size: 14px;
		color: var(--ink-primary);
	}
	.stop small {
		letter-spacing: 0.04em;
	}

	/* 06 payment */
	.pay-top {
		display: grid;
		grid-template-columns: 1fr 1.2fr;
		gap: 12px;
	}
	.bl,
	.funds {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-height: 150px;
		padding: 18px;
		border-radius: 18px;
	}
	.bl {
		border: 1.5px solid var(--ink-primary);
	}
	.bl b {
		font-size: 20px;
		color: var(--ink-primary);
	}
	.lock {
		position: absolute;
		left: 18px;
		bottom: 18px;
		width: 30px;
		height: 24px;
		border-radius: 5px;
		background: var(--ink-primary);
	}
	.lock::before {
		content: '';
		position: absolute;
		left: 6px;
		bottom: 20px;
		width: 18px;
		height: 16px;
		border: 4px solid var(--ink-primary);
		border-bottom: 0;
		border-radius: 10px 10px 0 0;
		transform-origin: right bottom;
		transition: transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1) 1400ms;
	}
	.panel.on .lock::before {
		transform: translateY(-6px) rotate(20deg);
	}
	.funds {
		background: linear-gradient(140deg, #202b3d, #436c9b);
		color: #9fb6d3;
	}
	.funds small {
		color: #99c7f2;
	}
	.funds strong {
		margin-top: auto;
		font-size: clamp(34px, 3.6vw, 48px);
		letter-spacing: -0.04em;
		color: #f5f5f6;
	}
	.pay-tiles {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 10px;
		margin-top: 12px;
	}
	.tile {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		gap: 4px;
		min-height: 120px;
		padding: 16px;
		border-radius: 16px;
		border: 1px solid var(--border-strong);
		font-size: 12.5px;
	}
	.tile b {
		font-size: 17px;
		color: var(--ink-primary);
	}
	.tile.dark {
		background: #111;
		border-color: #111;
		color: #8a8f98;
	}
	.tile.dark b {
		color: #f5f5f6;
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
		.mq-total {
			gap: 12px;
			align-items: flex-end;
		}
		.mq-total strong {
			font-size: 38px;
		}
		.mq-total em {
			font-size: 22px;
		}
	}
	@media (max-width: 640px) {
		.m-prod,
		.pay-top {
			grid-template-columns: 1fr;
		}
		.qc-gates,
		.docs,
		.m-vault {
			grid-template-columns: repeat(2, 1fr);
		}
		.pay-tiles {
			grid-template-columns: repeat(2, 1fr);
		}
	}
</style>
