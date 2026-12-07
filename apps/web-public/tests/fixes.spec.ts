import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	// Skip the intro animation so assertions run against the page itself.
	await page.addInitScript(() => sessionStorage.setItem('zr-preloader-seen', '1'));
});

test('home declares canonical, social and structured data for search', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveTitle(/^ZENRES/);
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.zenres.in/');
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://www.zenres.in/og-zenres.png');
	const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
	const types = ld.flatMap((t) => {
		const j = JSON.parse(t);
		return j['@graph'] ? j['@graph'].map((n: { '@type': string }) => n['@type']) : [j['@type']];
	});
	expect(types).toEqual(expect.arrayContaining(['Organization', 'WebSite', 'SoftwareApplication']));
});

test('sitemap and robots point at the canonical domain', async ({ request }) => {
	const sitemap = await (await request.get('/sitemap.xml')).text();
	expect(sitemap).toContain('<loc>https://www.zenres.in/</loc>');
	expect(sitemap).not.toContain('/login');
	const robots = await (await request.get('/robots.txt')).text();
	expect(robots).toContain('Sitemap: https://www.zenres.in/sitemap.xml');
});

test('footer call-to-action is visible without scrolling into it', async ({ page }) => {
	await page.goto('/pricing');
	const cta = page.locator('.footer .cta-title');
	await expect(cta).toHaveCSS('opacity', '1');
	await expect(page.locator('.footer .cta-actions')).toHaveCSS('opacity', '1');
});

test('domestic mode persists across pages and relabels the product', async ({ page }) => {
	await page.goto('/?mode=domestic');
	await page.waitForFunction(() => localStorage.getItem('zr-mode') === 'domestic');
	await page.goto('/pricing', { waitUntil: 'networkidle' });
	// Desktop shows it in the header; phones keep it in the burger sheet.
	await expect(page.locator('header nav a, .sheet nav a').filter({ hasText: 'Manufacturing OS' }).first()).toBeAttached();
	await expect(page.locator('.footer .cta-title')).toContainText('From order to dispatch');
	await expect(page.locator('.footer .col a', { hasText: 'Create an account' })).toHaveAttribute('href', '/signup?mode=domestic');
});

test('INR pricing converts add-ons and the comparison matrix', async ({ page }) => {
	await page.goto('/pricing', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'INR' }).click();
	await expect(page.locator('#starter .addon')).toContainText('₹30,800');
	await expect(page.locator('#starter .addon')).not.toContainText('$');
	await page.getByRole('button', { name: /14 dimensions/ }).click();
	await expect(page.locator('.matrix')).not.toContainText('$99');
	await expect(page.locator('.matrix')).toContainText('₹8,712');
});

test('Hindi switch translates the assistant interface', async ({ page }) => {
	await page.goto('/support', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'हिन्दी' }).first().click();
	await expect(page.getByRole('heading', { name: 'ZENRES असिस्ट से पूछें' })).toBeVisible();
	await expect(page.getByRole('button', { name: /उत्तर खोजें/ })).toBeAttached();
});
