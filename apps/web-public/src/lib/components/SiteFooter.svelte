<script lang="ts">
	import Brand from '$lib/components/Brand.svelte';
	import { magnetic } from '$design/motion';
	import { APP_URL } from '$lib/auth';
	import { ui } from '$lib/stores/ui.svelte';
	import { DISCLAIMERS } from '$lib/content';
	import { LEGAL_LINKS } from '$lib/legal/policies';
	import { SUPPORT_EMAIL, BUSINESS_ADDRESS } from '$lib/support/contact';
	let { legalAvailable = false }: { legalAvailable?: boolean } = $props();

	const domestic = $derived(ui.mode === 'domestic');
	const columns = $derived([
		{ title: 'Product', links: [[domestic ? 'The dispatch lifecycle' : 'The export lifecycle', '/solutions/export-operations#lifecycle'], ['Features & availability', '/features'], ['ZENRES Business', '/solutions/export-operations#platform'], ['ZENRES Carbon', '/solutions/export-operations#platform'], ['Batch passports', '/solutions/export-operations#traceability'], ['ZENRES Connect', '/solutions/export-operations#platform'], ['FreightLink (concept)', '/freightlink'], ['Delhi → Mumbai', '/freightlink#corridors'], ['Ludhiana → Delhi', '/freightlink#corridors'], ['Carrier onboarding (preview)', '/signup?role=transporter']] },
		{ title: 'Solutions', links: [['Critical cooling OEMs', '/solutions/critical-cooling'], ['Export operations', '/solutions/export-operations']] },
		{ title: 'Commercial', links: [['Request a pilot', '/request-pilot?from=footer'], ['Pricing', '/pricing'], ['Plan comparison', '/pricing#compare'], ['Export Enterprise', '/pricing#importer_hub'], ['Verify a QR passport', '/verify/c/01JD8ZV001CNTR7Q4M2X9KPWBA']] },
		{ title: 'Company', links: [['About', '/about'], ['Contact', '/contact'], ['Security', '/security'], ['Privacy', '/privacy'], ['Terms', '/terms']] },
		{ title: 'Account', links: [['Sign in', '/login'], ['Create an account', `/signup?mode=${ui.mode}`], ['Continue with Proton', '/login?method=proton'], ['Support centre', '/support'], ['Service status', '/status']] }
	]);

	let clicks: number[] = [];
	function buildClick(e: MouseEvent) {
		if (!e.shiftKey) {
			clicks = [];
			return;
		}
		const now = performance.now();
		clicks = [...clicks.filter((t) => now - t < 2000), now];
		if (clicks.length >= 5) {
			clicks = [];
			window.dispatchEvent(new CustomEvent('zv:diag'));
		}
	}
</script>

<footer class="footer">
	<section class="cta container-wide">
		<div class="cta-inner">
			<span><svg class="cta-mark" viewBox="-2 -2 104 104" aria-hidden="true">
				<polygon points="2.5,2.5 76,2.5 2.5,76" fill="#f5f5f6" stroke="#f5f5f6" stroke-width="5" stroke-linejoin="round" />
				<polygon points="97.5,24 97.5,97.5 24,97.5" fill="#8a8f98" stroke="#8a8f98" stroke-width="5" stroke-linejoin="round" />
			</svg></span>
			<h2 class="cta-title">{domestic ? 'From order to dispatch.' : 'From CAD to cash.'}<br /><span class="accent">In one flow.</span></h2>
			<div class="cta-actions on-dark">
				<span use:magnetic><a href="/request-pilot?from=footer" class="btn btn-primary btn-lg" data-cursor="Pilot">Request a pilot conversation <span class="arrow">→</span></a></span>
				<a href="{APP_URL}/dashboard" class="btn btn-outline btn-lg">Explore the sample workspace</a>
			</div>
		</div>
	</section>

	<div class="container-wide">
		<div class="cols">
			<div class="brandcol">
				<Brand size={26} inverse />
				<p>{domestic ? 'Plant execution and manufacturing evidence software for Indian factories — built for critical cooling OEMs first, with interactive Tally, 3D plant twin and QR previews today.' : 'Export and manufacturing software for Indian factories — plant execution for critical cooling OEMs and export operations workflows, alongside interactive sample previews.'}</p>
			</div>
			{#each columns as col (col.title)}
				<div class="col">
					<span class="eyebrow">{col.title}</span>
					<ul role="list">
						{#each col.links as [label, href] (label)}
							<li><a {href} class="link-u">{label}</a></li>
						{/each}
					</ul>
				</div>
			{/each}
		</div>

		<div class="contact-block">
			<div class="contact-item">
				<span class="eyebrow">Operating entity</span>
				<p class="contact-name">{BUSINESS_ADDRESS.name}</p>
				<p class="contact-reg">{BUSINESS_ADDRESS.registration}</p>
			</div>
			<div class="contact-item">
				<span class="eyebrow">Business address</span>
				<address class="contact-address">
					{#each BUSINESS_ADDRESS.lines as line (line)}
						<span class="contact-line">{line}</span>
					{/each}
				</address>
			</div>
			<div class="contact-item">
				<span class="eyebrow">Support</span>
				<a href="mailto:{SUPPORT_EMAIL}" class="contact-email link-u">{SUPPORT_EMAIL}</a>
			</div>
		</div>

		<div class="notes">
			<p><span class="mono">[1]</span> {DISCLAIMERS.reporting}</p>
			<p><span class="mono">[2]</span> {DISCLAIMERS.buyers}</p>
			<p><span class="mono">[3]</span> {DISCLAIMERS.anchoring}</p>
			<p><span class="mono">[4]</span> {DISCLAIMERS.commercial}</p>
		</div>

		<div class="giant" aria-hidden="true">
			{#each 'ZENRES'.split('') as ch, i (i)}<span style="--i:{i}">{ch}</span>{/each}
		</div>

		<div class="footer-bar">
			<span>© 2026 ZENRES. All rights reserved.</span>
			<span class="build" onclick={buildClick} role="presentation">BUILD 2026.11 // ZV-CORE</span>
		</div>
		{#if legalAvailable}<nav class="legal-links" aria-label="Legal information">{#each LEGAL_LINKS as link (link.slug)}<a href="/legal/{link.slug}">{link.label}</a>{/each}</nav>{/if}
	</div>
</footer>

<style>
	.footer {
		background: #0e0e0f;
		color: #8a8f98;
		margin-top: 0;
		overflow: hidden;
	}
	.cta {
		padding-block: clamp(96px, 14vw, 180px) clamp(72px, 9vw, 120px);
		border-bottom: 1px solid var(--obsidian-line);
	}
	.cta-inner {
		display: flex;
		flex-direction: column;
		gap: 28px;
	}
	.cta-title {
		color: var(--ink-inverse) !important;
		font-size: var(--fs-display);
		font-weight: 700;
		letter-spacing: -0.06em;
		line-height: 0.95;
	}
	.cta-title .accent {
		color: #8a8f98 !important;
	}
	.cta-mark {
		width: 56px;
		height: 56px;
	}
	.cta-actions {
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
		margin-top: 12px;
	}
	.cta-actions .btn:not(.btn-primary) {
		--btn-bg: transparent;
		--btn-fg: var(--ink-inverse);
		--btn-bd: var(--obsidian-line);
	}
	.cta-actions .btn:not(.btn-primary):hover {
		--btn-bd: var(--vault-dim);
	}
	.cols {
		display: grid;
		grid-template-columns: 1.4fr repeat(5, 1fr);
		gap: 32px;
		padding-block: 72px 56px;
	}
	.brandcol p {
		margin-top: 20px;
		max-width: 34ch;
		font-size: var(--fs-sm);
		line-height: 1.6;
	}
	.col .eyebrow {
		color: var(--vault-dim);
	}
	.col ul {
		margin-top: 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.col a {
		font-size: var(--fs-sm);
		color: #dcdce0;
	}
	.contact-block {
		display: grid;
		grid-template-columns: 1.6fr 2fr 2fr;
		gap: 24px 40px;
		padding-block: 28px;
		border-top: 1px solid var(--obsidian-line);
		align-items: start;
	}
	.contact-item {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}
	.contact-block .eyebrow {
		color: var(--vault-dim);
	}
	.contact-name {
		margin-top: 10px;
		font-size: var(--fs-sm);
		font-weight: 600;
		color: #dcdce0;
	}
	.contact-reg {
		margin-top: 4px;
		font-size: var(--fs-xs);
		color: #8a8f98;
	}
	.contact-address {
		margin-top: 10px;
		font-style: normal;
		font-size: var(--fs-sm);
		line-height: 1.55;
		color: #dcdce0;
	}
	.contact-line {
		display: block;
	}
	.contact-email {
		display: inline-block;
		margin-top: 10px;
		font-size: var(--fs-sm);
		color: #dcdce0;
	}
	.contact-email:hover {
		color: #ffffff;
	}
	.contact-email:focus-visible {
		outline: 2px solid var(--zr-sky);
		outline-offset: 3px;
	}
	.notes {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 12px 40px;
		padding-block: 28px;
		border-top: 1px solid var(--obsidian-line);
		font-size: var(--fs-xs);
		line-height: 1.6;
		color: #6b6f77;
	}
	.notes .mono {
		color: var(--vault-phosphor);
		margin-right: 6px;
	}
	.giant {
		display: flex;
		justify-content: space-between;
		font-weight: 600;
		font-size: clamp(6rem, 25vw, 26rem);
		letter-spacing: -0.05em;
		line-height: 0.78;
		/* No -webkit-text-stroke: on a variable font it outlines the overlapping internal contours
		   of N, R, E and S. A vertical gradient fill gives the same engraved look cleanly. */
		padding-top: 40px;
		user-select: none;
	}
	.giant span {
		display: inline-block;
		background: linear-gradient(180deg, #2c2d31 0%, #17171a 100%);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
	}
	.footer-bar {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding-block: 22px 28px;
		border-top: 1px solid var(--obsidian-line);
		font-size: var(--fs-xs);
		color: #6b6f77;
	}
	.build {
		font-family: var(--font-mono);
		letter-spacing: 0.06em;
		user-select: none;
	}
	.legal-links { display: flex; flex-wrap: wrap; gap: 10px 20px; padding-bottom: 26px; font-size: 12px; }
	.legal-links a { color: #b9bcc2; }
	.legal-links a:hover { color: #fff; }
	@media (max-width: 1100px) {
		.cols {
			grid-template-columns: repeat(3, 1fr);
		}
		.brandcol {
			grid-column: 1 / -1;
		}
		.notes {
			grid-template-columns: 1fr;
		}
		.contact-block {
			grid-template-columns: repeat(2, 1fr);
		}
	}
	@media (max-width: 720px) {
		.cols {
			grid-template-columns: repeat(2, 1fr);
		}
	}
	@media (max-width: 560px) {
		.contact-block {
			grid-template-columns: 1fr;
			gap: 20px;
		}
		.footer-bar {
			flex-direction: column;
		}
	}
</style>
