<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import { reveal } from '$design/motion';
	import { BUSINESS_ADDRESS, SUPPORT_EMAIL } from '$lib/support/contact';
</script>

<Seo
	title="ZENRES Contact — Email, Address and Pilot Enquiries"
	description="Contact ZENRES by email at support@zenres.in or postal mail, request a pilot conversation, or visit the support centre. Email replies target 2 business days."
	path="/contact"
/>

<div class="container-wide contact-page">
	<header class="intro" use:reveal>
		<span class="eyebrow">Contact</span>
		<h1>Write to the <span>ZENRES team.</span></h1>
		<p class="lede">
			Support and general enquiries are handled by email, with a reply target of 2 business days. For plant pilot scoping, use the pilot request form.
		</p>
		<div class="actions">
			<a class="btn btn-primary btn-lg" href="/request-pilot?from=contact">Request a pilot <span class="arrow">→</span></a>
			<a class="btn btn-outline btn-lg" href="/support">Go to product support</a>
		</div>
	</header>

	<section class="grid" aria-label="Contact details">
		<article class="card item" use:reveal={{ delay: 60 }}>
			<span class="eyebrow">Email support</span>
			<h2><a class="link-u" href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a></h2>
			<p>
				All product, security, legal, and commercial enquiries go through this address. Support is provided by email only, and our target response time is 2 business days.
			</p>
		</article>

		<article class="card item" use:reveal={{ delay: 120 }}>
			<span class="eyebrow">Postal address</span>
			<h2>{BUSINESS_ADDRESS.name}</h2>
			<address class="address">
				{#each BUSINESS_ADDRESS.lines as line (line)}
					<span>{line}</span>
				{/each}
			</address>
			<p class="reg">{BUSINESS_ADDRESS.registration}</p>
		</article>

		<article class="card item" use:reveal={{ delay: 180 }}>
			<span class="eyebrow">Product help</span>
			<h2>Help centre &amp; tickets</h2>
			<p>
				Looking for setup guides or want to track an open issue? Visit <a class="inline" href="/support">/support</a> for reviewed guides and account-based support tickets.
			</p>
			<a class="link-u cta-link" href="/support">Open support centre →</a>
		</article>
	</section>
</div>

<style>
	.contact-page {
		padding-top: clamp(128px, 15vw, 190px);
		padding-bottom: 64px;
	}
	.intro {
		max-width: 860px;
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
		max-width: 60ch;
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
	.item {
		padding: 26px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.item h2 {
		font-size: 1.25rem;
		letter-spacing: -0.02em;
		word-break: break-word;
	}
	.item p {
		font-size: var(--fs-sm);
		line-height: 1.65;
		color: var(--ink-secondary);
	}
	.address {
		font-style: normal;
		font-size: var(--fs-sm);
		line-height: 1.6;
		color: var(--ink-primary);
		display: flex;
		flex-direction: column;
	}
	.reg {
		font-size: var(--fs-xs);
		color: var(--ink-muted);
	}
	.inline {
		color: var(--ink-primary);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.cta-link {
		margin-top: auto;
		width: fit-content;
		font-size: var(--fs-sm);
		font-weight: 600;
		color: var(--ink-primary);
	}
	@media (max-width: 960px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
