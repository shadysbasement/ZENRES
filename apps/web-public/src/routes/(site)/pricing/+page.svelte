<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import SplitText from '$design/components/SplitText.svelte';
	import { reveal } from '$design/motion';
	import PricingMatrix from '$lib/components/PricingMatrix.svelte';
	import { pilotHref } from '$lib/content';

	const steps = [
		['Discovery call', 'About 45 minutes with your operations or quality lead. We learn the workflow, the tools you use now and what a good outcome looks like.'],
		['Scope and proposal', 'A written statement of work: plant, product family, workflows, roles, data needed, success measures, timeline, support, fee and how either side can stop.'],
		['Pilot', 'A fixed set of historical or live work orders, with a weekly review of issues and progress.'],
		['Decision', 'On the agreed date we compare results against the baseline, and you decide to continue, change scope or stop.']
	];
	const included = [
		'Workspace for one plant and one product family',
		'One or two workflows, such as order-to-test or test-to-handover',
		'Your own test templates, limits and sign-off steps set up with your QA team',
		'One agreed data import path (CSV or ERP export first)',
		'A named support owner and a weekly review',
		'Data export at the end, whatever you decide'
	];
	const excluded = [
		'Live machine, BMS or test-bench connectors, unless scoped and validated together',
		'Automated export documents, bank or customs integration',
		'Audited carbon footprints or EPD verification',
		'FreightLink freight matching (a concept, not an operating network)',
		'Multi-plant roll-out before the pilot decision'
	];
	const faqs = [
		['What does a pilot cost?', 'The fee is agreed in the written proposal after the discovery call. It depends on the workflow, the data work and the support you need. There is no self-serve checkout.'],
		['Why no fixed price list?', 'We want to price on value we have measured with real plants, not guess. The plans further down are proposals for later, and you cannot buy them yet.'],
		['What do you need from us?', 'A sponsor who can make the decision, someone from operations or quality for about two hours a week, and sample records such as work orders, BOM revisions and test sheets.'],
		['What happens to our data?', 'You can export it at any point. Retention and deletion terms go in the proposal. The legal notices are in review; see the privacy and security pages.'],
		['Can we try it first?', 'Yes. The sample workspace runs on simulated data for a fictional manufacturer, so you can explore it without uploading anything.']
	];
	let open = $state<number | null>(0);
	let showFuture = $state(false);
</script>

<Seo title="ZENRES Pilot & pricing | How pilots are scoped" description="ZENRES starts with one bounded pilot: one plant, one product family, agreed success measures and a decision date. Fees are agreed per pilot after discovery." path="/pricing" />

<section class="head container-wide">
	<span class="eyebrow" use:reveal>Pilot & pricing</span>
	<SplitText tag="h1" class="p-title" lines={[[{ text: 'Start with' }], [{ text: 'one pilot.', accent: true }]]} />
	<p class="lede" use:reveal={{ delay: 200 }}>ZENRES is pre-launch. Instead of a subscription, we run a small, bounded pilot with your plant team and agree the fee in writing first. <a href="/features" class="link-u">See what exists today</a>.</p>
	<div class="ctas" use:reveal={{ delay: 260 }}>
		<a class="btn btn-primary btn-lg" href={pilotHref('pricing-hero')}>Request a pilot conversation <span class="arrow">→</span></a>
	</div>
</section>

<section class="container-wide steps">
	<span class="eyebrow" use:reveal>How it works</span>
	<ol>
		{#each steps as [t, d], i (t)}
			<li class="card" use:reveal={{ delay: i * 60 }}><span class="mono">0{i + 1}</span><h2>{t}</h2><p>{d}</p></li>
		{/each}
	</ol>
</section>

<section class="container-wide scope">
	<div class="card" use:reveal>
		<span class="eyebrow">Usually included</span>
		<ul>{#each included as x (x)}<li>{x}</li>{/each}</ul>
	</div>
	<div class="card" use:reveal={{ delay: 80 }}>
		<span class="eyebrow">Not in a first pilot</span>
		<ul>{#each excluded as x (x)}<li>{x}</li>{/each}</ul>
	</div>
</section>

<section class="container faq">
	<span class="eyebrow" use:reveal>Questions</span>
	<div class="faq-list">
		{#each faqs as [q, a], i (q)}
			<div class="faq-item" use:reveal={{ delay: i * 40 }}>
				<button aria-expanded={open === i} onclick={() => (open = open === i ? null : i)}>
					<span>{q}</span><span class="plus" class:open={open === i}></span>
				</button>
				<div class="ans" class:open={open === i}><div><p>{a}</p></div></div>
			</div>
		{/each}
	</div>
</section>

<section class="container-wide future">
	<div class="future-head">
		<div>
			<span class="eyebrow">Proposed future plans</span>
			<p>Illustrative subscription tiers for exporters, published for discussion. They are not on sale, there is no checkout, and the figures may change after pilots.</p>
		</div>
		<button class="btn" aria-expanded={showFuture} onclick={() => (showFuture = !showFuture)}>{showFuture ? 'Hide' : 'Show'} proposed plans</button>
	</div>
	{#if showFuture}<PricingMatrix expanded />{/if}
</section>

<style>
	.head {
		padding-top: 150px;
		padding-bottom: 56px;
		display: flex;
		flex-direction: column;
		gap: 24px;
	}
	:global(.p-title) {
		font-size: var(--fs-display);
		letter-spacing: var(--tracking-display);
		line-height: 0.98;
	}
	.head .lede a {
		color: var(--ink-primary);
		text-decoration: underline;
		text-decoration-color: var(--border-strong);
		text-underline-offset: 4px;
	}
	.head .lede a:hover {
		text-decoration-color: var(--ink-primary);
	}
	.faq {
		max-width: 880px;
		padding-bottom: 40px;
	}
	.faq-list {
		margin-top: 18px;
		border-top: var(--hairline);
	}
	.faq-item {
		border-bottom: var(--hairline);
	}
	.faq-item button {
		width: 100%;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		padding: 22px 0;
		text-align: left;
		font-size: 1.15rem;
		font-weight: 500;
		color: var(--ink-primary);
		letter-spacing: -0.01em;
	}
	.plus {
		position: relative;
		width: 12px;
		height: 12px;
		flex: none;
	}
	.plus::before,
	.plus::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 1.5px;
		background: currentColor;
		transition: transform 500ms var(--ease-expo);
	}
	.plus::after {
		transform: rotate(90deg);
	}
	.plus.open::after {
		transform: rotate(0);
	}
	.ans {
		display: grid;
		grid-template-rows: 0fr;
		transition: grid-template-rows 600ms var(--ease-expo);
	}
	.ans.open {
		grid-template-rows: 1fr;
	}
	.ans > div {
		overflow: hidden;
	}
	.ans p {
		padding-bottom: 22px;
		max-width: 64ch;
	}
	.ctas { display: flex; gap: 10px; flex-wrap: wrap; }
	.steps { padding-bottom: 56px; }
	.steps ol { list-style: none; padding: 0; margin: 18px 0 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--gap); }
	.steps li { padding: 22px; }
	.steps .mono { font: 12px var(--font-mono); color: var(--brand-emerald); }
	.steps h2 { margin-top: 18px; font-size: 1.2rem; color: var(--ink-primary); }
	.steps p { margin-top: 8px; font-size: var(--fs-sm); line-height: 1.55; }
	.scope { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--gap); padding-bottom: 80px; }
	.scope .card { padding: 26px; }
	.scope ul { margin: 14px 0 0; padding-left: 1.1em; display: grid; gap: 8px; line-height: 1.5; }
	.future { padding-block: 60px 40px; border-top: var(--hairline); margin-top: 40px; }
	.future-head { display: flex; justify-content: space-between; align-items: end; gap: 24px; margin-bottom: 28px; }
	.future-head p { margin-top: 10px; max-width: 70ch; font-size: var(--fs-sm); line-height: 1.55; }
	@media (max-width: 1000px) { .steps ol { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	@media (max-width: 650px) { .steps ol, .scope { grid-template-columns: 1fr; } .future-head { display: block; } .future-head .btn { margin-top: 14px; } }
</style>
