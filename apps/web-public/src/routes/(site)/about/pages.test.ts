import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

const { mockUrl } = vi.hoisted(() => ({ mockUrl: new URL('https://www.zenres.in/about') }));
vi.mock('$app/state', () => ({ page: { url: mockUrl, data: {} } }));
vi.mock('$lib/server/legal', () => ({ legalConfig: () => ({ published: false, visible: false }) }));

import AboutPage from './+page.svelte';
import ContactPage from '../contact/+page.svelte';
import SecurityPage from '../security/+page.svelte';
import PrivacyPage from '../privacy/+page.svelte';
import TermsPage from '../terms/+page.svelte';
import StatusPage from '../status/+page.svelte';
import SiteFooter from '$lib/components/SiteFooter.svelte';
import { GET as getSitemap } from '../../sitemap.xml/+server';

function assertSeo(head: string, expectedPath: string, expectedNoindex = false) {
	const title = head.match(/<title>([^<]+)<\/title>/)?.[1] ?? '';
	const desc = head.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? '';
	expect(title.startsWith('ZENRES')).toBe(true);
	expect(title.length).toBeLessThan(60);
	expect(desc.length).toBeGreaterThanOrEqual(135);
	expect(desc.length).toBeLessThanOrEqual(165);
	expect(head).toContain(`<link rel="canonical" href="https://www.zenres.in${expectedPath}"`);
	if (expectedNoindex) expect(head).toContain('noindex');
}

describe('trust, contact, status, footer and sitemap pages', () => {
	it('renders /about with stage statement, business identity and pilot CTA', () => {
		mockUrl.pathname = '/about';
		const { head, body } = render(AboutPage);
		assertSeo(head, '/about');
		expect(body).toContain('critical cooling equipment OEMs');
		expect(body).toContain('export operations');
		expect(body).toContain('ZENRES Technologies LLC');
		expect(body).toContain('support@zenres.in');
		expect(body).toContain('/request-pilot?from=about');
		expect(body).toContain('fictional');
	});

	it('renders /contact with email SLA, postal address, support link and pilot CTA without phone or chat claims', () => {
		mockUrl.pathname = '/contact';
		const { head, body } = render(ContactPage);
		assertSeo(head, '/contact');
		expect(body).toContain('support@zenres.in');
		expect(body).toContain('15442 Ventura Blvd.');
		expect(body).toContain('/request-pilot?from=contact');
		expect(body).toContain('/support');
		expect(body).toContain('2 business days');
		expect(body.toLowerCase()).not.toContain('live chat');
	});

	it('renders /security with code-verified controls and explicit pre-pilot gaps', () => {
		mockUrl.pathname = '/security';
		const { head, body } = render(SecurityPage);
		assertSeo(head, '/security');
		expect(body).toContain('Argon2id');
		expect(body).toContain('TOTP');
		expect(body).toContain('Google sign-in (OIDC with PKCE, nonce and JWKS verification)');
		expect(body).toContain('Apple sign-in is not enabled');
		expect(body).toContain('zv_csrf');
		expect(body).toContain('OpenPGP');
		expect(body).toContain('PostgreSQL');
		expect(body).toContain('No independent audit or certification');
		expect(body).toContain('Backup and restore testing pending');
		expect(body).toContain('No enterprise SSO');
		expect(body).toContain('Tenant isolation review pending');
		expect(body).toContain('Incident response process pending');
		expect(body).toContain('support@zenres.in');
	});

	it('renders /privacy and /terms review summaries with noindex', () => {
		mockUrl.pathname = '/privacy';
		const priv = render(PrivacyPage, { props: { data: { legalAvailable: false, privacyEmail: 'support@zenres.in' } } });
		assertSeo(priv.head, '/privacy', true);
		expect(priv.body).toContain('under legal review');
		expect(priv.body).toContain('support@zenres.in');

		mockUrl.pathname = '/terms';
		const terms = render(TermsPage, { props: { data: { legalAvailable: false, privacyEmail: 'support@zenres.in' } } });
		assertSeo(terms.head, '/terms', true);
		expect(terms.body).toContain('under legal review');
		expect(terms.body).toContain('support@zenres.in');
	});

	it('renders /status as basic service reachability for website and sign-in API only', () => {
		mockUrl.pathname = '/status';
		const { head, body } = render(StatusPage, {
			props: {
				data: {
					legalAvailable: false,
					auth: 'operational',
					checkedAt: '2026-12-08T15:00:00.000Z',
					announcements: [],
					noticesAvailable: true
				}
			}
		});
		assertSeo(head, '/status');
		expect(body).toContain('Basic service');
		expect(body).toContain('website and the sign-in API only');
	});

	it('updates SiteFooter links, Solutions column and CTA targets', () => {
		const { body } = render(SiteFooter, { props: { legalAvailable: false } });
		expect(body).toContain('href="/request-pilot?from=footer"');
		expect(body).toContain('Request a pilot conversation');
		expect(body).toContain('Explore the sample workspace');
		expect(body).toContain('FreightLink (concept)');
		expect(body).toContain('Product');
		expect(body).toContain('Solutions');
		expect(body).toContain('Critical cooling OEMs');
		expect(body).toContain('href="/solutions/export-operations#lifecycle"');
		expect(body).toContain('href="/solutions/export-operations#platform"');
		expect(body).toContain('href="/solutions/export-operations#traceability"');
		for (const href of ['/about', '/contact', '/security', '/privacy', '/terms', '/support', '/status', '/pricing', '/features', '/solutions/critical-cooling', '/solutions/export-operations']) {
			expect(body).toContain(`href="${href}"`);
		}
	});

	it('includes new public routes in sitemap.xml without leaking stealth or auth paths', async () => {
		const res = await getSitemap({} as Parameters<typeof getSitemap>[0]);
		const xml = await res.text();
		for (const path of ['/about', '/contact', '/security', '/request-pilot', '/solutions/critical-cooling', '/solutions/export-operations']) {
			expect(xml).toContain(`<loc>https://www.zenres.in${path}</loc>`);
		}
		expect(xml).not.toContain('/login');
		expect(xml.toLowerCase()).not.toContain('vault');
		expect(xml.toLowerCase()).not.toContain('admin');
	});
});
