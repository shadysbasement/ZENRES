<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import { reveal } from '$design/motion';
	import { BUSINESS_ADDRESS } from '$lib/support/contact';

	let { data } = $props();
</script>

<Seo
	title="ZENRES Privacy Notice — Under Legal Review"
	description="ZENRES Privacy Notice is under legal review prior to launch. Read a brief summary of pre-launch account, cookie and support data handling and privacy contact."
	path="/privacy"
	noindex
/>

<div class="container-wide legal-summary">
	<header class="intro" use:reveal>
		<span class="eyebrow">Privacy</span>
		<h1>Privacy Notice <span>under legal review.</span></h1>
		<p class="status-note" role="status">
			This notice is under legal review and is not yet the published policy.
		</p>
	</header>

	<section class="card summary" use:reveal={{ delay: 80 }}>
		<h2>What the site currently handles</h2>
		<p>
			Account registration and sign-in handle your name, work email address, authentication credentials, and optional organisation details; the support centre also handles any support tickets, messages, or issue reports you submit. Essential session and CSRF cookies keep signed-in sessions secure, and the workspace saves display preferences locally in your browser without analytics or marketing trackers. Workspace screens currently run on sample factory data, and optional AI support drafting requires explicit consent and should not receive passwords or financial records.
		</p>

		<div class="contact">
			<div>
				<span class="eyebrow">Privacy contact</span>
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
