<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import SplitText from '$design/components/SplitText.svelte';
	import { reveal } from '$design/motion';
	import PricingMatrix from '$lib/components/PricingMatrix.svelte';

	const faqs = [
		['Is pricing in USD?', 'Yes. Published illustrative plan figures are in USD, excluding applicable taxes. INR and EUR figures shown on this page are indicative conversions, and checkout and live billing are not active yet.'],
		['What does “2 months free” mean?', 'Proposed annual plans are priced at ten times the monthly figure: $990, $2,490 and $4,990 per year respectively.'],
		['Do I lose features when my plan has limits?', 'No. Each tier is designed as a complete workspace for its scope. When work reaches a plan limit — a second plant, a sixth product line — ZENRES shows a quiet one-line note you can dismiss.'],
		['Who is Export Enterprise for?', 'Designed for large-scale exporters running several plants, entities, buyers and job-workers. The proposed tier includes 15 supplier or job-worker seats; additional active seats are priced at $25/month, always shown for confirmation before an invite is sent.'],
		['Is FreightLink transport included in the subscription?', 'No. Freight transport is paid separately. The optional 2% FreightLink network commission is illustrative and always disclosed before booking. Live FreightLink onboarding is not open yet.'],
		['Can transporters join for free?', 'When carrier onboarding opens, basic registration and verification are planned to be free, and organic ranking will never depend on paid promotion. Live carrier onboarding is not open yet.'],
		['What is the assisted setup sprint?', 'A proposed optional $350 onboarding engagement for mapping Tally ledgers, BOMs, T&A templates and compliance workflows once live customer onboarding opens.']
	];
	let open = $state<number | null>(0);
</script>

<Seo title="ZENRES Pricing — Illustrative Plans & Feature Matrix" description="Illustrative ZENRES plans: MSME Starter $99/mo, MSME Growth $249/mo, Export Enterprise $499/mo. Indicative INR and EUR figures; billing not active yet." />

<section class="head container-wide">
	<span class="eyebrow" use:reveal>Illustrative pricing</span>
	<SplitText tag="h1" class="p-title" lines={[[{ text: 'From first order' }], [{ text: 'to full scale.', accent: true }]]} />
	<p class="lede" use:reveal={{ delay: 200 }}>Illustrative plan tiers for future customer launch — checkout and live billing are not active yet. Every tier is designed as a complete workspace without feature padlocks. <a href="/features" class="link-u">See what is live or interactive today</a>.</p>
</section>

<section class="container-wide body">
	<PricingMatrix expanded />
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
	.body {
		padding-bottom: 80px;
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
</style>
