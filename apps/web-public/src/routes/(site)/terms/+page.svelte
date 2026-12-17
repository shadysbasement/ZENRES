<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import { reveal } from '$design/motion';
	import { BUSINESS_ADDRESS } from '$lib/support/contact';

	let { data } = $props();
</script>

<Seo
	title="ZENRES Terms — Under Legal Review Before Launch"
	description="ZENRES Terms and Conditions are under legal review prior to customer launch. Read how pre-launch site data is handled and contact us with any questions."
	path="/terms"
	noindex
/>

<div class="container-wide legal-summary">
	<header class="intro" use:reveal>
		<span class="eyebrow">Terms</span>
		<h1>Terms and Conditions <span>under legal review.</span></h1>
		<p class="status-note" role="status">
			These terms are under legal review and are not yet an effective agreement.
		</p>
	</header>

	<section class="card summary" use:reveal={{ delay: 80 }}>
		<h2>Pre-launch evaluation and data handled</h2>
		<p>
			The full ZENRES Terms and Conditions — covering legal entity details, liability terms, and governing law — are under legal review prior to commercial launch. While the site is in pre-launch evaluation, it handles only account sign-in details (name, work email, credentials, and optional organisation details), support messages you submit, and essential session and CSRF cookies; workspace screens run on fictional sample data with no live billing or binding transactions. Any carbon estimates or preview records are illustrative only and are not regulatory verification.
		</p>

		<div class="contact">
			<div>
				<span class="eyebrow">Privacy &amp; legal contact</span>
				<p><a class="link-u" href="mailto:{data.privacyEmail}">{data.privacyEmail}</a></p>
			</div>
			<div>
				<span class="eyebrow">Operating entity</span>
				<p>{BUSINESS_ADDRESS.name} · {BUSINESS_ADDRESS.lines.join(', ')}</p>
			</div>
		</div>
	</section>
</div>

<style>
	.legal-summary {
		padding-top: clamp(128px, 15vw, 190px);
		padding-bottom: 64px;
	}
	.intro {
		max-width: 820px;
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
	.status-note {
		margin-top: 24px;
		display: inline-block;
		padding: 12px 16px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-strong);
		background: var(--surface-card);
		color: var(--ink-primary);
		font-size: var(--fs-sm);
	}
	.summary {
		margin-top: 40px;
		max-width: 820px;
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.summary h2 {
		font-size: 1.25rem;
	}
	.summary > p {
		font-size: var(--fs-body);
		line-height: 1.7;
		color: var(--ink-secondary);
	}
	.contact {
		margin-top: 12px;
		padding-top: 18px;
		border-top: var(--hairline);
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 20px;
	}
	.contact p {
		margin-top: 6px;
		font-size: var(--fs-sm);
		color: var(--ink-primary);
	}
	.contact a {
		color: var(--ink-primary);
	}
	@media (max-width: 640px) {
		.contact {
			grid-template-columns: 1fr;
		}
	}
</style>
