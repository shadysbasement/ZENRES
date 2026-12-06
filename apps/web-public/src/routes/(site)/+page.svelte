<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import { softwareJsonLd } from '$lib/seo/site';
	import { TIERS } from '$lib/content';
	import { onMount } from 'svelte';
	import ConveyorPreloader from '$lib/components/ConveyorPreloader.svelte';
	import ModeGateway from '$lib/components/ModeGateway.svelte';
	import DomesticFlow from '$lib/components/DomesticFlow.svelte';
	import SplitText from '$design/components/SplitText.svelte';
	import Marquee from '$design/components/Marquee.svelte';
	import { reveal, magnetic, parallax, scrollToTarget } from '$design/motion';
	import HeroStage from '$lib/three/HeroStage.svelte';
	import DocChaos from '$lib/components/DocChaos.svelte';
	import Journey3D from '$lib/components/Journey3D.svelte';
	import ExportFlow from '$lib/components/ExportFlow.svelte';
	import PillarTabs from '$lib/components/PillarTabs.svelte';
	import FreightCorridor from '$lib/components/FreightCorridor.svelte';
	import PricingMatrix from '$lib/components/PricingMatrix.svelte';
	import QrPassportDemo from '$lib/components/QrPassportDemo.svelte';
	import SectionHead from '$lib/components/SectionHead.svelte';
	import ScrollText from '$lib/components/ScrollText.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { DISCLAIMERS } from '$lib/content';

	let showGateway = $state(false);
	const domestic = $derived(ui.mode === 'domestic');

	onMount(() => {
		ui.initMode(new URLSearchParams(location.search));
	});

	const sectors = ['Home décor', 'Metalware', 'Handicrafts', 'Lighting', 'Furniture', 'Textiles', 'Industrial components'];

	const trust = [
		['Tenant isolation', 'PostgreSQL row-level security on every tenant-scoped table. Suppliers and job-workers never see each other.'],
		['Argon2id credentials', 'Memory-hard password hashing, mandatory email verification and optional TOTP.'],
		['Passkeys & Proton', 'WebAuthn passkeys tuned for Proton Pass, with PGP-encrypted login links via WKD.'],
		['Tamper-evident audit', 'SHA-256 hash-chained evidence trail with selective off-chain anchoring.']
	];
</script>

<Seo
	title="ZENRES — Export & manufacturing operating system for Indian manufacturers"
	description={domestic
		? 'ZENRES runs domestic manufacturing for Indian factories: Tally-connected production, a live 3D factory twin, GST e-invoice and e-way bill dispatch, and FreightLink backhaul.'
		: 'ZENRES automates the export lifecycle for Indian manufacturers — costing, T&A, inspections, compliance, shipping documents and payment — on top of the Tally books you already keep.'}
	path="/"
	jsonLd={[softwareJsonLd(TIERS)]}
/>

<ConveyorPreloader
	ondone={() => {
		if (!ui.modeChosen) showGateway = true;
		else ui.ready = true;
	}}
/>

<ModeGateway
	open={showGateway}
	onselect={(mode) => {
		ui.setMode(mode);
		showGateway = false;
		ui.ready = true;
	}}
/>

<!-- ───────────────────────── HERO ───────────────────────── -->
<section class="hero" class:ready={ui.ready}>
	<div class="hero-grid" aria-hidden="true">
		{#each Array(12) as _, i (i)}<span style="--i:{i}"></span>{/each}
	</div>
	<div class="container-wide hero-inner">
		<div class="hero-copy">
			<div class="hero-meta">
				<span class="dot-live"></span>
				{domestic ? 'Tally · 3D factory twin · FreightLink India' : 'The export operating system for Indian manufacturers'}
			</div>
			{#key ui.mode}
				<SplitText
					tag="h1"
					class="hero-title"
					manual
					play={ui.ready}
					delay={120}
					lines={domestic
						? [[{ text: 'From plant' }], [{ text: 'to dispatch.' }], [{ text: 'Automated.', accent: true }]]
						: [[{ text: 'From CAD' }], [{ text: 'to cash.' }], [{ text: 'Automated.', accent: true }]]}
				/>
			{/key}
			<p class="hero-lede">
				{#if domestic}
					Live Tally.ERP 9 sync, 3D factory twin, floor QC, GST e-Way bills and FreightLink return-load dispatch — built for Indian
					manufacturing plants.
				{:else}
					Costing, production, inspections, compliance, shipping documents and payment — run as one flow on top of the Tally books
					you already keep.
				{/if}
			</p>
			<div class="hero-ctas">
				<span use:magnetic><a href="/signup?mode={ui.mode}" class="btn btn-primary btn-lg" data-cursor="Start">Start free workspace <span class="arrow">→</span></a></span>
				<button class="btn btn-lg btn-outline" onclick={() => scrollToTarget('#lifecycle', 0)}>See the {domestic ? 'dispatch flow' : 'lifecycle'}</button>
			</div>
			<dl class="hero-stats">
				{#if domestic}
					<div><dt>Dispatch stages, one flow</dt><dd>05</dd></div>
					<div><dt>Tally voucher dedupe</dt><dd>100%</dd></div>
					<div><dt>FreightLink pilot lanes</dt><dd>02</dd></div>
				{:else}
					<div><dt>Stages, one flow</dt><dd>08</dd></div>
					<div><dt>Documents per shipment</dt><dd>28</dd></div>
					<div><dt>Inspections per order</dt><dd>03</dd></div>
				{/if}
			</dl>
		</div>
		<div class="hero-stage">
			<HeroStage play={ui.ready} />
		</div>
	</div>
	<button class="scroll-cue" onclick={() => scrollToTarget(domestic ? '#lifecycle' : '#chaos-title', -140)} aria-label="Scroll to the next section">
		<span>Scroll</span><i aria-hidden="true"></i>
	</button>
</section>

<!-- ───────────────────────── SECTOR BAND ───────────────────────── -->
<section class="band" aria-label="Who ZENRES is built for">
	<Marquee speed={42}>
		{#each sectors as s (s)}
			<span class="band-item">{s}</span><span class="band-sep" aria-hidden="true"></span>
		{/each}
	</Marquee>
</section>

{#if !domestic}
	<!-- ───────────────────────── THE PROBLEM ───────────────────────── -->
	<DocChaos />
{/if}

<!-- ───────────────────────── MANIFESTO ───────────────────────── -->
<section class="manifesto container">
	<ScrollText
		text={domestic
			? 'Indian factories already trust Tally. Running the plant asks for live zone visibility, GST dispatch docs and return freight that never drives home *empty.* ZENRES connects Tally, your *3D twin* and FreightLink in one flow.'
			: 'Indian factories already keep meticulous records. Exporting asks for *twenty-eight* more documents, three inspections and a dozen sign-offs. ZENRES turns the records you trust into everything an export needs — and keeps every container *moving.*'}
	/>
</section>

{#if domestic}
	<!-- ───────────────────────── DOMESTIC 5-STAGE FLOW ───────────────────────── -->
	<DomesticFlow />
{:else}
	<!-- ───────────────────────── LIFECYCLE (3D) ───────────────────────── -->
	<Journey3D />

	<!-- ───────────────────────── STAGE BY STAGE ───────────────────────── -->
	<ExportFlow />
{/if}

<!-- ───────────────────────── PLATFORM ───────────────────────── -->
<section class="section container-wide" id="platform">
	<SectionHead
		index={domestic ? '03' : '04'}
		label="The platform"
		title={domestic ? 'Tally, 3D twin' : 'Plus everything'}
		serif={domestic ? 'and FreightLink.' : 'you already run on.'}
	>
		{#if domestic}
			Your accounting stays in Tally.ERP 9 while ZENRES layers live 3D plant telemetry, GST dispatch workflows and FreightLink
			backhaul matching on top.
		{:else}
			Business records and a live 3D twin of the plant, measured carbon, batch passports, the FreightLink network and buyer discovery
			— one tenant-isolated data model under every stage.
		{/if}
	</SectionHead>
	<PillarTabs mode={ui.mode} />
</section>

<!-- ───────────────────────── FREIGHTLINK ───────────────────────── -->
<section class="section container-wide" id="freightlink">
	<SectionHead index={domestic ? '04' : '05'} label="FreightLink network" title="No empty" serif="kilometres.">
		Once your consignment is delivered, the container doesn’t drive home empty. Its freed capacity goes to the ZENRES network and is
		re-dispatched to the next shipper’s load — wherever that load is going.
	</SectionHead>
	<FreightCorridor />
</section>

<!-- ───────────────────────── TRACEABILITY ───────────────────────── -->
<section class="section container-wide" id="traceability">
	<SectionHead index={domestic ? '05' : '06'} label="Batch passports" title="One container." serif="Every batch inside it.">
		Container ZV-001 links to production batches A-101, A-102 and A-103. Each scanner sees only what their role permits.
	</SectionHead>
	<QrPassportDemo />
</section>

<!-- ───────────────────────── PRICING ───────────────────────── -->
<section class="section container-wide" id="pricing">
	<SectionHead index={domestic ? '06' : '07'} label="Pricing" title="From first order" serif="to full scale.">
		Each workspace is complete for its tier. Higher-tier capabilities never appear as padlocks — only as a quiet suggestion when your own
		work calls for them.
	</SectionHead>
	<PricingMatrix defaultCurrency={domestic ? 'INR' : 'USD'} />
	<p class="section-note">{DISCLAIMERS.reporting}</p>
</section>

<!-- ───────────────────────── TRUST ───────────────────────── -->
<section class="trust-wrap on-dark">
	<div class="section container-wide trust">
		<div>
			<span class="eyebrow" use:reveal><span class="idx">08</span> — Security</span>
			<h2 class="trust-title" use:reveal={{ delay: 80 }}>Secure <span>by design.</span></h2>
			<div class="trust-grid">
				{#each trust as [title, body], i (title)}
					<div class="trust-item" use:reveal={{ delay: i * 90 }}>
						<span class="ti">0{i + 1}</span>
						<h3>{title}</h3>
						<p>{body}</p>
					</div>
				{/each}
			</div>
		</div>
		<div class="trust-visual" aria-hidden="true">
			<div class="tv-inner" use:parallax={0.06}>
				<span>sha256 · 9f2c…e41a</span>
				<span>rls · org_id = current_setting('app.current_org_id')</span>
				<span>argon2id · t=3 m=64MiB p=4</span>
				<span>webauthn · proton pass</span>
			</div>
		</div>
	</div>
</section>

<style>
	/* HERO */
	.hero {
		position: relative;
		min-height: max(760px, 100svh);
		padding-top: 96px;
		padding-bottom: 40px;
		display: flex;
		align-items: center;
		overflow: hidden;
	}
	.hero::before {
		content: '';
		position: absolute;
		inset: 0;
		background:
			radial-gradient(900px 640px at 76% 46%, rgba(255, 255, 255, 0.95), transparent 70%),
			radial-gradient(700px 520px at 92% 84%, rgba(220, 220, 224, 0.5), transparent 70%);
		pointer-events: none;
	}
	.hero-grid {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-columns: repeat(12, 1fr);
		max-width: calc(var(--max-w-wide) + var(--gutter) * 2);
		margin: 0 auto;
		padding-inline: var(--gutter);
		pointer-events: none;
		mask-image: linear-gradient(180deg, transparent, #000 20%, #000 70%, transparent);
	}
	.hero-grid span {
		border-left: 1px solid rgba(17, 17, 17, 0.06);
		transform: scaleY(0);
		transform-origin: top;
		transition: transform 1.6s var(--ease-expo);
		transition-delay: calc(var(--i) * 45ms);
	}
	.hero-grid span:last-child {
		border-right: 1px solid rgba(17, 17, 17, 0.06);
	}
	.ready .hero-grid span {
		transform: scaleY(1);
	}
	.hero-inner {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 6fr) minmax(0, 6fr);
		gap: clamp(16px, 3vw, 48px);
		align-items: center;
	}
	.hero-copy {
		position: relative;
		z-index: 2;
		display: flex;
		flex-direction: column;
		gap: 28px;
	}
	.hero-meta {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: var(--ink-faint);
		opacity: 0;
		transform: translateY(12px);
		transition: opacity 1s var(--ease-expo) 0.1s, transform 1s var(--ease-expo) 0.1s;
	}
	.dot-live {
		width: 7px;
		height: 7px;
		background: var(--ink-primary);
		transform: rotate(45deg);
	}
	.ready .hero-meta {
		opacity: 1;
		transform: none;
	}
	:global(.hero-title) {
		font-size: clamp(3.4rem, 7.2vw, 8rem);
		font-weight: 700;
		letter-spacing: -0.06em;
		line-height: 0.92;
		color: var(--ink-primary);
	}
	.hero-lede {
		max-width: 44ch;
		font-size: 1.12rem;
		line-height: 1.6;
	}
	.hero-lede,
	.hero-ctas,
	.hero-stats {
		opacity: 0;
		transform: translateY(20px);
		transition: opacity 1.2s var(--ease-expo), transform 1.2s var(--ease-expo);
	}
	.hero-lede {
		transition-delay: 0.55s;
	}
	.hero-ctas {
		transition-delay: 0.68s;
	}
	.hero-stats {
		transition-delay: 0.8s;
	}
	.ready .hero-lede,
	.ready .hero-ctas,
	.ready .hero-stats {
		opacity: 1;
		transform: none;
	}
	.hero-ctas {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}
	.hero-stats {
		display: flex;
		gap: 0;
		margin-top: 8px;
		border-top: 1px solid var(--border-hairline);
	}
	.hero-stats > div {
		display: flex;
		flex-direction: column-reverse;
		gap: 6px;
		padding: 18px 32px 0 0;
		margin-right: 32px;
		border-right: 1px solid var(--border-hairline);
	}
	.hero-stats > div:last-child {
		border-right: 0;
	}
	.hero-stats dt {
		font-size: 12.5px;
		color: var(--ink-faint);
	}
	.hero-stats dd {
		font-family: var(--font-mark);
		font-size: 1.6rem;
		color: var(--ink-primary);
	}
	.hero-stage {
		position: relative;
		height: clamp(520px, 74vh, 780px);
		margin-right: calc(var(--gutter) * -1);
	}
	.scroll-cue {
		position: absolute;
		left: 50%;
		bottom: 18px;
		transform: translateX(-50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: var(--ink-faint);
		opacity: 0;
		transition: opacity 1s var(--ease-out) 1.4s;
	}
	.ready .scroll-cue {
		opacity: 1;
	}
	.scroll-cue i {
		position: relative;
		width: 1px;
		height: 34px;
		background: rgba(17, 17, 17, 0.12);
		overflow: hidden;
	}
	.scroll-cue i::after {
		content: '';
		position: absolute;
		left: 0;
		top: -40%;
		width: 1px;
		height: 40%;
		background: var(--ink-primary);
		animation: cue 1.8s var(--ease-in-out) infinite;
	}
	@keyframes cue {
		to {
			top: 100%;
		}
	}

	/* BAND */
	.band {
		border-block: 1px solid var(--border-hairline);
		padding-block: 30px;
		background: var(--surface-card);
	}
	.band-item {
		font-size: clamp(1.75rem, 3.4vw, 3rem);
		font-weight: 700;
		letter-spacing: -0.045em;
		color: var(--ink-primary);
		padding-inline: 34px;
		white-space: nowrap;
	}
	.band-item:nth-child(4n + 1) {
		color: var(--zr-steel);
	}
	.band-sep {
		display: inline-block;
		width: 12px;
		height: 12px;
		background: var(--ink-primary);
		clip-path: polygon(0 0, 100% 0, 0 100%);
	}

	/* MANIFESTO */
	.manifesto {
		padding-block: clamp(60px, 10vw, 160px);
		max-width: 1180px;
	}

	/* SECTIONS */
	.section {
		padding-block: clamp(80px, 10vw, 140px);
		scroll-margin-top: 40px;
	}
	.section-note {
		margin-top: 24px;
		font-size: 11.5px;
		color: var(--ink-faint);
	}

	/* TRUST */
	.trust-wrap {
		background: #0e0e0f;
	}
	.trust {
		display: grid;
		grid-template-columns: 8fr 4fr;
		gap: clamp(24px, 4vw, 64px);
		align-items: stretch;
	}
	.trust-title {
		margin: 18px 0 40px;
		font-size: clamp(2.4rem, 4.4vw, 4.4rem);
		letter-spacing: -0.05em;
		line-height: 1;
	}
	.trust-title span {
		color: var(--zr-steel);
	}
	.trust-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		border-top: 1px solid #2e3035;
	}
	.trust-item {
		padding: 28px 28px 28px 0;
		border-bottom: 1px solid #2e3035;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.trust-item:nth-child(odd) {
		border-right: 1px solid #2e3035;
	}
	.trust-item:nth-child(even) {
		padding-left: 28px;
	}
	.ti {
		font-family: var(--font-mark);
		font-size: 11px;
		color: #8a8f98;
	}
	.trust-item h3 {
		font-size: 1.35rem;
	}
	.trust-item p {
		font-size: var(--fs-sm);
		color: #8a8f98;
	}
	.trust-visual {
		position: relative;
		border-radius: var(--radius-lg);
		overflow: hidden;
		min-height: 280px;
		background-color: #151618;
		background-image: linear-gradient(#222428 1px, transparent 1px), linear-gradient(90deg, #222428 1px, transparent 1px);
		background-size: 28px 28px;
	}
	.tv-inner {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 14px;
		padding: 28px;
	}
	.tv-inner span {
		font-family: var(--font-mono);
		font-size: 12px;
		color: #dcdce0;
		background: #0e0e0f;
		border: 1px solid #2e3035;
		padding: 8px 10px;
		border-radius: 6px;
		width: fit-content;
	}
	.tv-inner span:nth-child(2) {
		margin-left: 18px;
		color: var(--zr-sky);
	}
	.tv-inner span:nth-child(3) {
		margin-left: 8px;
	}

	@media (max-width: 1100px) {
		.hero-inner {
			grid-template-columns: 1fr;
		}
		.hero {
			min-height: 0;
			padding-top: 112px;
		}
		.hero-stage {
			height: clamp(420px, 62vh, 600px);
			margin: 0 calc(var(--gutter) * -1);
		}
		.scroll-cue {
			display: none;
		}
	}
	@media (max-width: 900px) {
		.trust {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 600px) {
		.trust-grid {
			grid-template-columns: 1fr;
		}
		.trust-item:nth-child(odd) {
			border-right: 0;
		}
		.trust-item:nth-child(even) {
			padding-left: 0;
		}
		.hero {
			padding-top: 104px;
		}
		.hero-stats > div {
			padding-right: 18px;
			margin-right: 18px;
		}
	}
</style>
