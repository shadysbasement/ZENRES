import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		if (!sessionStorage.getItem('zr-e2e')) {
			localStorage.clear();
			sessionStorage.setItem('zr-e2e', '1');
		}
	});
});

const PAGES: [string, RegExp][] = [
	['/dashboard', /^Command Center$/],
	['/twin', /Sample digital twin · Kaveri Park/],
	['/production', /^Production$/],
	['/quality', /Quality Lab/],
	['/machines', /Machines & maintenance/],
	['/stores', /Stores & materials/],
	['/dispatch', /Dispatch & site delivery/],
	['/energy', /Energy & BMS/],
	['/carbon', /Carbon & product passports/],
	['/ehs', /EHS & safety/],
	['/sites', /Fictional manufacturing network/],
	['/settings', /^Settings$/]
];

for (const [path, heading] of PAGES) {
	test(`${path} renders without errors`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 2, name: heading }).first()).toBeVisible({ timeout: 15_000 });
		expect(errors).toEqual([]);
		await expect(page.getByText('Simulated sample data — fictional company, not a live plant').first()).toBeVisible();
	});
}

test('theme toggle switches between light and dark and persists', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/dashboard');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	await page.getByRole('button', { name: 'Switch to dark theme' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('a new work order can be released and advanced', async ({ page }) => {
	await page.goto('/production?new=1');
	await page.getByLabel('Customer *').fill('E2E Hospital');
	await page.getByRole('button', { name: 'Release order' }).click();
	await expect(page).toHaveURL(/\/production\/WO-/);
	await expect(page.getByRole('heading', { name: /E2E Hospital/ })).toBeVisible();
	await page.getByRole('button', { name: /Advance stage/ }).click();
	await expect(page.locator('.step.cur')).toContainText('Sheet metal');
});

test('the 2D sample plan lists the cells', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('zr-twin-lowpower', '1'));
	await page.goto('/twin');
	await expect(page.getByRole('button', { name: 'Coil manufacturing cell' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'AHU Assembly Cell 6' })).toBeVisible();
});

test('sample passport disclosure and watermark remain in print', async ({ page }) => {
	await page.goto('/passport/KT-S1-CCU-26-1203');
	await page.emulateMedia({ media: 'print' });
	await expect(page.locator('.passport .simulation-note')).toBeVisible();
	await expect(page.locator('.passport .watermark')).toBeVisible();
	await expect(page.locator('.passport footer')).toContainText('Sample passport — demo issuer');
});

test('command palette finds a machine', async ({ page }) => {
	await page.goto('/dashboard');
	await expect(page.getByRole('button', { name: /Notifications, \d+ unread/ })).toBeVisible();
	await page.keyboard.press('ControlOrMeta+k');
	await page.getByRole('textbox', { name: 'Search', exact: true }).fill('AE 2510');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/machines\?m=m-amada/, { timeout: 15_000 });
	await expect(page.getByRole('dialog', { name: /Amada AE 2510 NT/ })).toBeVisible();
});

test.describe('twin zone deep links', () => {
	test.beforeEach(async ({ page }) => {
		await page.addInitScript(() => localStorage.setItem('zr-twin-lowpower', '1'));
	});

	test('?zone= accepts displayed codes and canonicalises the URL', async ({ page }) => {
		await page.goto('/twin?zone=UPR');
		await expect(page.locator('.insp h3')).toHaveText('Upper mezzanine enclosures');
		await expect(page).toHaveURL(/zone=upper/);
		await expect(page.locator('.plan g.sel', { hasText: 'UPR' })).toHaveCount(1);
	});

	test('in-app navigation to another zone updates the inspector', async ({ page }) => {
		await page.goto('/twin?zone=upper');
		await expect(page.locator('.insp h3')).toHaveText('Upper mezzanine enclosures');
		await page.keyboard.press('ControlOrMeta+k');
		await page.getByRole('textbox', { name: 'Search', exact: true }).fill('Coil manufacturing cell');
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/zone=coil/, { timeout: 15_000 });
		await expect(page.locator('.insp h3')).toHaveText('Coil manufacturing cell');
	});

	test('zone register clicks write ?zone= and closing clears it', async ({ page }) => {
		await page.goto('/twin');
		await page.locator('tr.clickable', { hasText: 'Panel Cell 2' }).click();
		await expect(page).toHaveURL(/zone=panel2/);
		await page.getByRole('button', { name: 'Close inspector' }).click();
		await expect(page).not.toHaveURL(/zone=/);
	});
});
