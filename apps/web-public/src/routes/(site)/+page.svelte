<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import { softwareJsonLd } from '$lib/seo/site';
	import { pilotHref } from '$lib/content';
	import { APP_URL } from '$lib/auth';
	import ConveyorPreloader from '$lib/components/ConveyorPreloader.svelte';
	import SplitText from '$design/components/SplitText.svelte';
	import Marquee from '$design/components/Marquee.svelte';
	import { magnetic, reveal, scrollToTarget } from '$design/motion';
	import HeroStage from '$lib/three/HeroStage.svelte';
	import SectionHead from '$lib/components/SectionHead.svelte';
	import ScrollText from '$lib/components/ScrollText.svelte';
	import { ui } from '$lib/stores/ui.svelte';

	const equipment = ['Air handling units', 'Fan wall units', 'CRAH / CRAC units', 'Coolant distribution units', 'Chilled-water coils', 'Close-control units', 'Export manufacturers'];

	const paths = [
		{
			id: 'cooling',
			eyebrow: 'Critical cooling equipment',
			title: 'Engineering release to tested, serialised unit.',
			text: 'For OEMs building AHUs, fan walls, CRAH/CRAC units, CDUs and coils: work orders, shop-floor stages, factory test records, rework and a handover pack per serial.',
			href: '/solutions/critical-cooling',
			cta: 'See the cooling workflow'
		},
		{
			id: 'export',
			eyebrow: 'Export operations',
			title: 'Orders that cross a border.',
			text: 'A document checklist and handoff view for export orders, with carbon and QR passport previews. Most export automation is still on the roadmap, and the page says which parts.',
			href: '/solutions/export-operations',
			cta: 'See export operations'
		}
	];

	const flow = [
		['Engineering release', 'Approved drawing and BOM revision tied to the work order.'],
		['Materials', 'Material and lot references against the BOM.'],
		['Build', 'Fabrication and assembly stages, with who moved each unit and when.'],
		['Factory test', 'Results against agreed limits, instrument reference and sign-off.'],
		['Exceptions', 'Failed tests, rework and disposition, closed with a retest.'],
		['Unit record', 'One serial linked to revision, materials, tests and deviations.'],
		['Dispatch', 'Packing, shipment and proof of delivery.'],
		['Site handover', 'Installation and customer acceptance evidence in one pack.']
	];

	const pilot = [
		['One plant', 'and one product family.'],
		['One or two workflows', 'such as order-to-test or test-to-handover.'],
		['A fixed set of work orders', 'historical or live, agreed up front.'],
		['Named success measures', 'and a decision date, set with your sponsor.']
	];
</script>

<Seo
	title="ZENRES | Plant execution and evidence for manufacturers"
	description="ZENRES helps manufacturers run work orders, quality tests, serial records and handover packs. Explore a labelled sample workspace, then scope a pilot."
	path="/"
	jsonLd={[softwareJsonLd()]}
/>

<ConveyorPreloader ondone={() => (ui.ready = true)} />

<!-- ───────────────────────── HERO ───────────────────────── -->
<section class="hero" class:ready={ui.ready}>
	<div class="hero-grid" aria-hidden="true">
		{#each Array(12) as _, i (i)}<span style="--i:{i}"></span>{/each}
	</div>
	<div class="container-wide hero-inner">
		<div class="hero-copy">
			<div class="hero-meta">
				<span class="dot-live"></span>
				Pre-launch · pilots being scoped · sample workspace uses fictional data
			</div>
			<SplitText
				tag="h1"
				class="hero-title"
				manual
				play={ui.ready}
				delay={120}
				lines={[[{ text: 'From engineering' }], [{ text: 'release to' }], [{ text: 'tested unit.', accent: true }]]}
			/>
			<p class="hero-lede">
				ZENRES helps manufacturers coordinate work orders, quality tests, serial-level records and site handover. Explore a clearly
				labelled sample workspace, then scope a pilot with your plant team.
			</p>
			<div class="hero-ctas">
				<span use:magnetic><a href={pilotHref('home-hero')} class="btn btn-primary btn-lg" data-cursor="Pilot">Request a pilot conversation <span class="arrow">→</span></a></span>
				<a class="btn btn-lg btn-outline" href="{APP_URL}/dashboard">Explore the sample workflow <span aria-hidden="true">↗</span></a>
			</div>
			<dl class="hero-stats">
				<div><dt>Pilot scope</dt><dd>1 plant</dd></div>
				<div><dt>Product family</dt><dd>1</dd></div>
				<div><dt>Workflows</dt><dd>1–2</dd></div>
			</dl>
		</div>
		<div class="hero-stage">
			<HeroStage play={ui.ready} />
		</div>
	</div>
	<button class="scroll-cue" onclick={() => scrollToTarget('#paths', -100)} aria-label="Scroll to the next section">
		<span>Scroll</span><i aria-hidden="true"></i>
	</button>
</section>

<!-- ───────────────────────── EQUIPMENT BAND ───────────────────────── -->
<section class="band" aria-label="Who ZENRES is built for">
	<Marquee speed={42}>
		{#each equipment as s (s)}
			<span class="band-item">{s}</span><span class="band-sep" aria-hidden="true"></span>
		{/each}
	</Marquee>
</section>

<!-- ───────────────────────── AUDIENCE PATHS ───────────────────────── -->
<section class="section container-wide" id="paths">
	<SectionHead index="01" label="Start here" title="What do you" serif="make and ship?">
		Pick the path that matches your work. Shipping in India or abroad is a detail of each order, not a separate product.
	</SectionHead>
	<div class="paths">
		{#each paths as p, i (p.id)}
			<a class="card path" href={p.href} use:reveal={{ delay: i * 80 }}>
				<span class="eyebrow">{p.eyebrow}</span>
				<h3>{p.title}</h3>
				<p>{p.text}</p>
				<span class="path-cta">{p.cta} <span aria-hidden="true">→</span></span>
			</a>
		{/each}
	</div>
</section>

<!-- ───────────────────────── MANIFESTO ───────────────────────── -->
<section class="manifesto container">
	<ScrollText
		text="Build milestones slip in spreadsheets. Test results sit in folders. Customers wait for a handover pack someone assembles by hand. ZENRES keeps the *order*, the *unit* and its *evidence* in one record."
	/>
</section>

<!-- ───────────────────────── ORDER TO HANDOVER ───────────────────────── -->
<section class="section container-wide" id="flow">
	<SectionHead index="02" label="Order to handover" title="One work order," serif="one traceable unit.">
		The sample workspace walks a fictional cooling order through these steps. In a pilot, the fields, test limits and sign-offs come from
		your own templates.
	</SectionHead>
	<ol class="flow">
		{#each flow as [title, text], i (title)}
			<li use:reveal={{ delay: i * 45 }}>
				<span class="mono">{String(i + 1).padStart(2, '0')}</span>
				<h3>{title}</h3>
				<p>{text}</p>
			</li>
		{/each}
	</ol>
	<p class="section-note">
		Sample workspace: simulated data for a fictional manufacturer. Live connectors, imports and evidence storage are not launched yet;
		<a class="link-u" href="/features">see the feature status page</a>.
	</p>
</section>

<!-- ───────────────────────── PILOT ───────────────────────── -->
<section class="section container-wide" id="pilot">
	<SectionHead index="03" label="How a pilot works" title="Small, bounded" serif="and measured.">
		We don't sell the whole roadmap. A pilot covers one workflow you care about, with success measures and a decision date agreed before
		any data is loaded. Fees are agreed per pilot after a discovery call.
	</SectionHead>
	<div class="pilot">
		{#each pilot as [lead, rest], i (lead)}
			<div class="card pilot-item" use:reveal={{ delay: i * 60 }}><strong>{lead}</strong> <span>{rest}</span></div>
		{/each}
	</div>
	<div class="pilot-ctas">
		<a href={pilotHref('home-pilot')} class="btn btn-primary btn-lg">Request a pilot conversation <span class="arrow">→</span></a>
		<a href="/pricing" class="btn btn-lg">How pilots are priced</a>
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
	@media (max-width: 600px) {
		.hero {
			padding-top: 104px;
		}
		.hero-stats > div {
			padding-right: 18px;
			margin-right: 18px;
		}
	}
	/* AUDIENCE PATHS */
	.paths {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--gap);
	}
	.path {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 14px;
		padding: clamp(24px, 3vw, 40px);
		min-height: 300px;
		color: inherit;
		transition: transform 400ms var(--ease-expo), box-shadow 400ms var(--ease-out);
	}
	.path:hover {
		transform: translateY(-5px);
		box-shadow: 0 14px 38px #53668a12;
	}
	.path h3 {
		font-size: var(--fs-h2, 1.8rem);
		letter-spacing: var(--tracking-display);
		color: var(--ink-primary);
		max-width: 18ch;
	}
	.path p {
		max-width: 52ch;
		line-height: 1.6;
	}
	.path-cta {
		margin-top: auto;
		font-weight: 600;
		color: var(--ink-primary);
	}
	/* ORDER TO HANDOVER */
	.flow {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		border-top: var(--hairline);
	}
	.flow li {
		padding: 22px 20px 26px 0;
		border-bottom: var(--hairline);
	}
	.flow .mono {
		font: 12px var(--font-mono);
		color: var(--brand-emerald);
	}
	.flow h3 {
		margin-top: 14px;
		font-size: 1.15rem;
		color: var(--ink-primary);
	}
	.flow p {
		margin-top: 6px;
		font-size: var(--fs-sm);
		line-height: 1.55;
		max-width: 30ch;
	}
	/* PILOT */
	.pilot {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--gap);
	}
	.pilot-item {
		padding: 22px;
		line-height: 1.5;
	}
	.pilot-item strong {
		display: block;
		color: var(--ink-primary);
		font-size: 1.1rem;
		margin-bottom: 6px;
	}
	.pilot-ctas {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 32px;
	}
	@media (max-width: 1000px) {
		.flow,
		.pilot {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 650px) {
		.paths,
		.flow,
		.pilot {
			grid-template-columns: 1fr;
		}
	}
</style>
