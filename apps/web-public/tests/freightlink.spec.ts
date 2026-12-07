import { test, expect } from '@playwright/test';

test('explore the journey, compare outcomes and reset when changing corridors', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto('/freightlink');
	const preview = page.getByRole('region', { name: 'FreightLink interactive preview' });
	await expect(preview.getByText('Step 1 of 8', { exact: true })).toBeVisible();
	await expect(preview.getByRole('button', { name: 'Previous step' })).toBeDisabled();
	await preview.getByRole('button', { name: 'Next step', exact: true }).click();
	await expect(preview.getByText('Step 2 of 8', { exact: true })).toBeVisible();
	await preview.getByRole('button', { name: /Network match/ }).click();
	await expect(preview.getByText('Step 5 of 8', { exact: true })).toBeVisible();
	await preview.getByRole('button', { name: 'Empty return', exact: true }).click();
	await expect(preview.getByText('The truck heads back empty.', { exact: true })).toBeVisible();
	await preview.getByRole('button', { name: 'With FreightLink', exact: true }).click();
	await expect(preview.getByText('A nearby load keeps the truck working.', { exact: true })).toBeVisible();
	await preview.getByRole('button', { name: 'Ludhiana → Delhi' }).click();
	await expect(preview.getByText('Step 1 of 8', { exact: true })).toBeVisible();
	await expect(preview.getByText('13 L', { exact: true })).toBeVisible();
	await preview.getByRole('button', { name: /Digital POD/ }).click();
	await expect(preview.getByRole('button', { name: 'Next step', exact: true })).toBeDisabled();
	await preview.getByRole('button', { name: 'Replay journey' }).click();
	await expect(preview.getByRole('button', { name: 'Pause journey' })).toBeVisible();
	await preview.getByRole('button', { name: 'Pause journey' }).click();
	await expect(preview.getByRole('button', { name: 'Play journey' })).toBeVisible();
	expect(errors).toEqual([]);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('manual navigation pauses playback and reduced motion keeps the preview usable', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/freightlink');
	const preview = page.getByRole('region', { name: 'FreightLink interactive preview' });
	await preview.getByRole('button', { name: 'Play journey' }).click();
	await expect(preview.getByText('Step 2 of 8', { exact: true })).toBeVisible({ timeout: 7000 });
	await preview.getByRole('button', { name: 'Previous step' }).click();
	await expect(preview.getByRole('button', { name: 'Play journey' })).toBeVisible();
	await expect(preview.getByText('Step 1 of 8', { exact: true })).toBeVisible();
});
