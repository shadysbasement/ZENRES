<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import { reveal } from '$design/motion';
	import { SUPPORT_EMAIL } from '$lib/support/contact';

	const implemented = [
		{
			area: 'Passwords & hashing',
			detail: 'Passwords require at least 12 characters (with 5 distinct characters) and are hashed with Argon2id (64 MiB memory, 3 iterations, 4 threads, 16-byte random salt). Login runs constant-time dummy verification when an account is not found.'
		},
		{
			area: 'Email OTP & TOTP 2FA',
			detail: 'Email verification and password sign-in issue 6-digit one-time codes stored as bound SHA-256 hashes (10-minute expiry, 5-attempt cap). When MFA_ENCRYPTION_KEY is configured, users can enable RFC 6238 authenticator-app TOTP (secrets sealed with AES-256-GCM, step replay blocked) with 10 single-use hashed backup codes.'
		},
		{
			area: 'Passkeys & OIDC',
			detail: 'Discoverable WebAuthn/FIDO2 passkeys and Google sign-in (OIDC with PKCE, nonce and JWKS verification) are implemented in the auth service; Apple sign-in is not enabled. OAuth logins never silently merge into an existing password account without password confirmation.'
		},
		{
			area: 'Session & CSRF cookies',
			detail: 'Same-origin API proxying keeps auth cookies first-party. Sessions store SHA-256 token hashes with a 14-day default TTL in an HttpOnly, SameSite=Lax cookie rotated on sign-in and onboarding, paired with a double-submit CSRF cookie (zv_csrf) checked against X-CSRF-Token in constant time.'
		},
		{
			area: 'PGP-signed admin access',
			detail: 'Administrative access is separated into dedicated admin tables and uses OpenPGP (RFC 9580) encrypted challenge-response verification against pinned active public keys, with /24 IPv4 (/56 IPv6) subnet binding, 120-second single-use challenges, and idle/absolute session expiry.'
		},
		{
			area: 'Postgres storage & headers',
			detail: 'User accounts, sessions, MFA challenges, short-lived OAuth/WebAuthn ceremony state, support tickets, and billing records are stored in PostgreSQL using parameterised pgx queries. Public responses set X-Frame-Options: DENY, X-Content-Type-Options: nosniff, Referrer-Policy, Permissions-Policy, and HSTS on HTTPS.'
		}
	];

	const gaps = [
		{
			title: 'No independent audit or certification',
			detail: 'ZENRES has not undergone an external penetration test or third-party audit and holds no security or compliance certifications (such as SOC 2 or ISO 27001).'
		},
		{
			title: 'Backup and restore testing pending',
			detail: 'Automated backup schedules and verified database restore drills are not yet documented or tested against a recovery SLA.'
		},
		{
			title: 'No enterprise SSO or SCIM',
			detail: 'SAML 2.0 enterprise SSO and SCIM user provisioning are not implemented.'
		},
		{
			title: 'Tenant isolation review pending',
			detail: 'Row-level security helpers exist in core-api code, but an independent multi-tenant isolation review has not yet been completed for live customer deployments.'
		},
		{
			title: 'Incident response process pending',
			detail: 'A formal incident response, escalation, and customer notification procedure is still being finalised before paid customer pilots begin.'
		}
	];
</script>

<Seo
	title="ZENRES Security — Controls, Storage and Open Gaps"
	description="Factual overview of ZENRES security controls: Argon2id, email OTP, TOTP 2FA, passkeys, CSRF protection, PGP admin sign-in, Postgres storage and open gaps."
	path="/security"
/>

<div class="container-wide security-page">
	<header class="intro" use:reveal>
		<span class="eyebrow">Security overview</span>
		<h1>What is built today, <span>and what is not.</span></h1>
		<p class="lede">
			This page describes only the controls implemented in the ZENRES codebase today and lists the operational and assurance items still required before paid customer pilots.
		</p>
	</header>

	<section class="section-block" aria-labelledby="implemented-heading">
		<div class="section-head" use:reveal>
			<span class="eyebrow">01 / Implemented in code</span>
			<h2 id="implemented-heading">Controls currently in place</h2>
		</div>
		<div class="cards">
			{#each implemented as item, i (item.area)}
				<article class="card box" use:reveal={{ delay: i * 45 }}>
					<span class="pill pill-cobalt">Verified in code</span>
					<h3>{item.area}</h3>
					<p>{item.detail}</p>
				</article>
			{/each}
		</div>
	</section>

	<section class="section-block" aria-labelledby="gaps-heading">
		<div class="section-head" use:reveal>
			<span class="eyebrow">02 / Not yet in place</span>
			<h2 id="gaps-heading">Pre-pilot gaps &amp; exclusions</h2>
		</div>
		<div class="gaps">
			{#each gaps as gap, i (gap.title)}
				<article class="card gap-card" use:reveal={{ delay: i * 45 }}>
					<span class="pill pill-terracotta">Not yet in place</span>
					<h3>{gap.title}</h3>
					<p>{gap.detail}</p>
				</article>
			{/each}
		</div>
	</section>

	<section class="card contact-card" aria-labelledby="sec-contact" use:reveal>
		<div>
			<span class="eyebrow">03 / Security contact</span>
			<h2 id="sec-contact">Report a security issue or request details</h2>
			<p>
				Email <a class="inline" href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a> for security disclosures, technical questions during pilot scoping, or architecture review. We target a reply within 2 business days.
			</p>
		</div>
		<a class="btn btn-primary" href="/request-pilot?from=security">Discuss a pilot <span class="arrow">→</span></a>
	</section>
</div>

<style>
	.security-page {
		padding-top: clamp(128px, 15vw, 190px);
		padding-bottom: 64px;
	}
	.intro {
		max-width: 880px;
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
		max-width: 64ch;
	}
	.section-block {
		margin-top: clamp(56px, 7vw, 88px);
		padding-top: 40px;
		border-top: var(--hairline);
	}
	.section-head h2 {
		margin-top: 10px;
		font-size: var(--fs-h2);
		letter-spacing: var(--tracking-tight);
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--gap);
		margin-top: 28px;
	}
	.gaps {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--gap);
		margin-top: 28px;
	}
	.box,
	.gap-card {
		padding: 24px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
	}
	.box h3,
	.gap-card h3 {
		font-size: 1.15rem;
		letter-spacing: -0.015em;
	}
	.box p,
	.gap-card p {
		font-size: var(--fs-sm);
		line-height: 1.6;
		color: var(--ink-secondary);
	}
	.contact-card {
		margin-top: 56px;
		padding: 28px;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 24px;
		flex-wrap: wrap;
	}
	.contact-card h2 {
		margin-top: 8px;
		font-size: 1.35rem;
	}
	.contact-card p {
		margin-top: 8px;
		max-width: 62ch;
		font-size: var(--fs-sm);
		line-height: 1.6;
		color: var(--ink-secondary);
	}
	.inline {
		color: var(--ink-primary);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	@media (max-width: 960px) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 640px) {
		.cards,
		.gaps {
			grid-template-columns: 1fr;
		}
	}
</style>
