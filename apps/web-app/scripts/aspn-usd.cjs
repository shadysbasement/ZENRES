const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');

const ASPN_URL = (process.env.ASPN_URL || 'http://127.0.0.1:5174').replace(/\/$/, '');
const PDF_PATH =
	process.env.ASPN_TEST_PDF || path.join(os.homedir(), 'Downloads', 'styled_wooden_table.pdf');

const US_OFFERS = [
	{
		name: 'Curved White Office Table — Amazon',
		price: 249.0,
		currency: 'USD',
		amount: '$249.00',
		approx: null
	},
	{
		name: 'Modern Executive Office Table — Wayfair',
		price: 279.0,
		currency: 'USD',
		amount: '$279.00',
		approx: null
	},
	{
		name: 'Sculpted Office Table — Walmart',
		price: 229.0,
		currency: 'USD',
		amount: '$229.00',
		approx: null
	}
];

const IN_OFFERS = [
	{
		name: 'Curved White Office Table — Amazon',
		price: 14500,
		currency: 'INR',
		amount: '₹14,500',
		approx: null
	},
	{
		name: 'Modern Executive Office Table — Flipkart',
		price: 15999,
		currency: 'INR',
		amount: '₹15,999',
		approx: null
	},
	{
		name: 'Sculpted Office Table — IndiaMART',
		price: 13200,
		currency: 'INR',
		amount: '₹13,200',
		approx: null
	}
];

function isLocalUrl(rawUrl) {
	try {
		const parsed = new URL(rawUrl);
		if (parsed.protocol === 'data:' || parsed.protocol === 'blob:' || parsed.protocol === 'about:') {
			return true;
		}
		return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
	} catch {
		return false;
	}
}

(async () => {
	const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
	try {
		const context = await browser.newContext({ acceptDownloads: true });
		const page = await context.newPage();
		page.setDefaultTimeout(15000);
		async function checkLayout(selector) {
			const elements = page.locator(selector);
			await elements.first().waitFor();
			for (const width of [390, 1280]) {
				await page.setViewportSize({ width, height: 844 });
				await page.evaluate(() => document.fonts.ready);
				assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow at ' + width);
				for (const el of await elements.all()) {
					await el.evaluate(node => node.scrollIntoView({block:'center', behavior:'instant'}));
					const usable = await el.evaluate(node => {
						const r = node.getBoundingClientRect();
						const hit = document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
						return r.left >= 0 && r.right <= innerWidth+1 && r.height >= (node.matches('tr') ? 24 : 32)
							&& node.contains(hit) && node.scrollHeight <= node.clientHeight+1;
					});
					assert.ok(usable, 'Clipped or obscured at ' + width + ': ' + await el.evaluate(n => n.outerHTML.slice(0,120)));
				}
			}
		}

		const pageErrors = [];
		const searchMarkets = [];
		page.on('pageerror', (err) => pageErrors.push(err.message));

		// Mock local 127.0.0.1:5186/search and block all external traffic
		await page.route('**/*', async (route) => {
			const req = route.request();
			const url = req.url();
			if (url === 'http://127.0.0.1:5186/search' && req.method() === 'POST') {
				let body = {};
				try {
					body = req.postDataJSON() || {};
				} catch {
					body = {};
				}
				const market = String(body.market || 'IN').toUpperCase();
				searchMarkets.push(market);
				const isUs = market === 'US' || market === 'USD' || market === 'UNITED STATES';
				return route.fulfill({
					status: 200,
					contentType: 'application/json',
					body: JSON.stringify({
						rows: isUs ? US_OFFERS : IN_OFFERS,
						time: Date.now()
					})
				});
			}
			if (isLocalUrl(url)) return route.continue();
			return route.abort('blockedbyclient');
		});

		await page.goto(`${ASPN_URL}/aspn`,{waitUntil:'networkidle'});
		await page.getByText('Upload your product PDF to compare').waitFor();

		// Upload PDF -> should trigger automatic extraction + search without clicking Search
		await page.locator('input[accept*=".pdf"]').setInputFiles(PDF_PATH);

		await page.getByText(/Office Table/).first().waitFor();
		await page.getByText(/35%/).first().waitFor();
		await page.getByText(/\$120\.00/).first().waitFor();

		const photo = page.locator('img[alt="Office Table"]').first();
		await photo.waitFor();
		const dims = await photo.evaluate(async (img) => {
			await img.decode();
			return [img.naturalWidth, img.naturalHeight];
		});
		assert.ok(dims[0] > 0 && dims[1] > 0, 'Extracted product photo must decode');

		// Verify automatic comparison notification & comparison PDF button
		await page.getByText(/Compared file created/i).first().waitFor();
		await page.getByRole('button', { name: 'Download comparison PDF' }).waitFor();
		assert.ok(searchMarkets.length >= 1, 'Upload must trigger automatic /search without extra clicks');

		// Verify no manual competitor source/price inputs are shown
		assert.equal(await page.getByLabel('Source').and(page.locator('input,select,textarea')).count(), 0, 'Manual Source input must not exist');
		assert.equal(await page.getByLabel('Price ₹').count(), 0, 'Manual Price input must not exist');
		assert.equal(
			await page.getByRole('button', { name: 'Add comparison' }).count(),
			0,
			'Manual Add comparison button must not exist'
		);

		// Verify default USD Target market is United States, then switch to INR (India) -> auto-reruns
		const targetMarket = page.getByLabel('Target market');
		await targetMarket.waitFor();
		const defaultLabel = await targetMarket.evaluate((el) => {
			const opt = el.options[el.selectedIndex];
			return `${el.value} ${opt ? opt.text : ''}`;
		});
		assert.match(defaultLabel, /United States/i, `Expected United States default, got: ${defaultLabel}`);

		const prevSearchCount = searchMarkets.length;
		await targetMarket.selectOption('INR').catch(async () => {
			await targetMarket.selectOption({ label: /India/i });
		});
		await page.getByText('View prices and sources').click();
		await page.getByText(/Flipkart/i).first().waitFor();
		await checkLayout('details[open] tbody tr');
		assert.ok(
			searchMarkets.length > prevSearchCount,
			'Changing Target market to INR must automatically re-run /search'
		);

		// Choose objective: Compete on price
		await page.getByRole('button', { name: /Compete on price/i }).click();
		await checkLayout('.row-bar input, .row-bar button, .notice button');

		// Adjust Final unit cost and Final margin, then Create final report
		await page.getByLabel(/Final unit cost/i).fill('90');
		await page.getByLabel(/Final margin/i).fill('28');
		await page.getByRole('button', { name: 'Create final report' }).click();
		await checkLayout('.row-bar button, .notice button');

		// Download final PDF and inspect text + embedded photograph
		const [download] = await Promise.all([
			page.waitForEvent('download'),
			page.getByRole('button', { name: 'Download PDF' }).click()
		]);
		assert.equal(await download.failure(), null, 'Final PDF download must succeed');

		const downloadedPath = await download.path();
		assert.ok(downloadedPath, 'Downloaded PDF path must exist');
		const pdfText = execFileSync('pdftotext', [downloadedPath, '-'], { encoding: 'utf8' });
		assert.match(pdfText, /Office Table/, 'PDF must contain Office Table');
		assert.match(pdfText, /USD\s*120\.00|\$120\.00/i, 'PDF must contain original USD 120.00 cost');
		assert.match(pdfText, /Margin: 28%/);
		assert.match(pdfText, /INR/, 'PDF must contain INR');

		const pdfImgs = execFileSync('pdfimages', ['-list', downloadedPath], { encoding: 'utf8' });
		assert.match(pdfImgs, /\bimage\b/i, 'Downloaded PDF must contain the embedded product photograph');

		assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
		console.log(`PASS: automated ASPN USD+INR workflow verified against ${ASPN_URL}`);
	} finally {
		await browser.close();
	}
})();
