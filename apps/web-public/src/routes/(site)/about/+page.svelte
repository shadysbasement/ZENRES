<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import { reveal } from '$design/motion';
	import { APP_URL } from '$lib/auth';
	import { BUSINESS_ADDRESS, SUPPORT_EMAIL } from '$lib/support/contact';
</script>

<Seo
	title="ZENRES — About the Company and Pre-Launch Pilot Stage"
	description="ZENRES builds plant execution and evidence software for Indian cooling equipment OEMs and exporters. Pre-launch; pilots being scoped with sample demo data."
	path="/about"
/>

<div class="container-wide about-page">
	<header class="intro" use:reveal>
		<span class="eyebrow">About ZENRES</span>
		<h1>Plant execution software <span>for Indian factories.</span></h1>
		<p class="lede">
			ZENRES builds software for Indian manufacturers: shop-floor plant execution and traceable equipment evidence for critical cooling equipment OEMs first, with export operations structured as a separate workflow alongside it.
		</p>
		<div class="actions">
			<a class="btn btn-primary btn-lg" href="/request-pilot?from=about">Request a pilot <span class="arrow">→</span></a>
			<a class="btn btn-outline btn-lg" href="{APP_URL}/dashboard">Explore sample workspace</a>
		</div>
	</header>

	<section class="grid" aria-label="Company overview and stage">
		<article class="card panel" use:reveal={{ delay: 60 }}>
			<span class="eyebrow">01 / Focus</span>
			<h2>Critical cooling OEMs first</h2>
			<p>
				We are starting with critical cooling equipment OEMs — helping plant teams track fabrication, assembly, test-bay checks, and unit-level build evidence in one operational system connected to existing accounting books.
			</p>
			<p>
				Export operations — BOM costing, compliance records, carbon reporting, shipping documents, and batch QR traceability — are maintained as a separate workflow for manufacturers that also ship overseas.
			</p>
		</article>

		<article class="card panel" use:reveal={{ delay: 120 }}>
			<span class="eyebrow">02 / Current stage</span>
			<h2>Pre-launch, scoping pilots</h2>
			<p>
				ZENRES is pre-launch. We are currently scoping initial pilots with prospective Indian manufacturing partners and do not yet operate live paid customer deployments or billing.
			</p>
			<p>
				The interactive sample workspace runs entirely on fictional factory data so buyers can inspect the screens without entering live plant records. See <a class="link-u" href="/features">feature availability</a> for what is demo vs. ready for pilot setup.
			</p>
		</article>

		<article class="card panel" use:reveal={{ delay: 180 }}>
			<span class="eyebrow">03 / Business identity</span>
			<h2>{BUSINESS_ADDRESS.name}</h2>
			<p class="reg">{BUSINESS_ADDRESS.registration}</p>
			<address class="address">
				{#each BUSINESS_ADDRESS.lines as line (line)}
					<span>{line}</span>
				{/each}
			</address>
			<div class="contact-row">
				<span class="eyebrow">Email</span>
				<a class="link-u" href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>
			</div>
		</article>
	</section>
</div>

<style>
	.about-page {
		padding-top: clamp(128px, 15vw, 190px);
		padding-bottom: 64px;
	}
	.intro {
		max-width: 900px;
	}
	h1 {
		margin-top: 18px;
		font-size: var(--fs-h1);
		letter-spacing: var(--tracking-display);
		line-height: 1.02;
		color: var(--ink-primary);
	}
	h1 span {
		color: var(--zr-steel);
	}
	.intro .lede {
		margin-top: 24px;
		max-width: 62ch;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		margin-top: 28px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--gap);
		margin-top: clamp(56px, 7vw, 88px);
	}
	.panel {
		padding: 26px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.panel h2 {
		font-size: 1.3rem;
		letter-spacing: -0.02em;
	}
	.panel p {
		font-size: var(--fs-sm);
		line-height: 1.65;
		color: var(--ink-secondary);
	}
	.panel p a {
		color: var(--ink-primary);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.reg {
		font-size: var(--fs-xs);
		color: var(--ink-muted);
	}
	.address {
		font-style: normal;
		font-size: var(--fs-sm);
		line-height: 1.6;
		color: var(--ink-primary);
		display: flex;
		flex-direction: column;
	}
	.contact-row {
		margin-top: auto;
		padding-top: 14px;
		border-top: var(--hairline);
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 12px;
	}
	.contact-row a {
		font-size: var(--fs-sm);
		color: var(--ink-primary);
	}
	@media (max-width: 960px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
