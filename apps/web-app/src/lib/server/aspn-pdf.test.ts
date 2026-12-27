import { readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { buildAnalysisPdf } from '$lib/aspn/reports';
import { analyzeProductPricing } from '$lib/aspn/pricing';
import {
	extractPdfContent,
	isPdfBytes,
	PDF_MAX_BYTES,
	PdfExtractError,
	type ExecFn
} from './aspn-pdf';

const SAMPLE_PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF');
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

it('rejects empty, oversized, and non-PDF payloads before spawning tools', async () => {
	const run = vi.fn<ExecFn>();
	await expect(extractPdfContent(new Uint8Array(), { run })).rejects.toMatchObject({ status: 400 });
	await expect(extractPdfContent(new Uint8Array(PDF_MAX_BYTES + 1), { run })).rejects.toMatchObject({
		status: 413
	});
	await expect(
		extractPdfContent(new TextEncoder().encode('not-a-pdf'), { run })
	).rejects.toMatchObject({ status: 400 });
	expect(run).not.toHaveBeenCalled();
	expect(isPdfBytes(SAMPLE_PDF)).toBe(true);
});

it('extracts text PDFs and embedded JPEGs in page order and cleans up temp dir', async () => {
	let capturedDir = '';
	const run: ExecFn = async (file, args) => {
		if (file === 'pdftotext') {
			return {
				stdout: 'Product: Brass Valve\nManufacturing Price: 450\nProfit Margin: 25%\n',
				stderr: ''
			};
		}
		if (file === 'pdfimages') {
			const prefix = args[args.length - 1];
			capturedDir = prefix.slice(0, prefix.lastIndexOf('/'));
			await writeFile(`${prefix}-002-000.jpg`, JPEG_MAGIC);
			await writeFile(`${prefix}-001-000.jpg`, JPEG_MAGIC);
			return { stdout: '', stderr: '' };
		}
		return { stdout: '', stderr: '' };
	};

	const result = await extractPdfContent(SAMPLE_PDF, { run });
	expect(result.text).toContain('Product: Brass Valve');
	expect(result.images).toHaveLength(2);
	expect(result.images[0]).toMatch(/^data:image\/jpeg;base64,/);

	// Temp directory must be removed after completion
	const remaining = await readdir(tmpdir());
	expect(remaining.some((name) => join(tmpdir(), name) === capturedDir)).toBe(false);
});

it('falls back to pdftoppm + tesseract OCR on scanned PDFs and cleans up on error', async () => {
	let capturedDir = '';
	const run: ExecFn = async (file, args) => {
		if (file === 'pdftotext') {
			return { stdout: '', stderr: '' };
		}
		if (file === 'pdftoppm') {
			const prefix = args[args.length - 1];
			capturedDir = prefix.slice(0, prefix.lastIndexOf('/'));
			await writeFile(`${prefix}-02.png`, 'png2');
			await writeFile(`${prefix}-01.png`, 'png1');
			return { stdout: '', stderr: '' };
		}
		if (file === 'tesseract') {
			const pngPath = args[0];
			return {
				stdout: pngPath.endsWith('-01.png') ? 'Page 1 Valve' : 'Page 2 Fan',
				stderr: ''
			};
		}
		if (file === 'magick') {
			const outPath = args[args.length - 1];
			await writeFile(outPath, JPEG_MAGIC);
			return { stdout: '', stderr: '' };
		}
		return { stdout: '', stderr: '' };
	};

	const result = await extractPdfContent(SAMPLE_PDF, { run });
	expect(result.text).toBe('Page 1 Valve\n\nPage 2 Fan');
	expect(result.images).toHaveLength(2);

	const failingRun: ExecFn = async (file, args) => {
		if (file === 'pdftotext') {
			const pdfPath = args[args.length - 2];
			capturedDir = pdfPath.slice(0, pdfPath.lastIndexOf('/'));
			throw new PdfExtractError(503, 'missing pdftotext');
		}
		return { stdout: '', stderr: '' };
	};
	await expect(extractPdfContent(SAMPLE_PDF, { run: failingRun })).rejects.toMatchObject({
		status: 503
	});
	const remaining = await readdir(tmpdir());
	expect(remaining.some((name) => join(tmpdir(), name) === capturedDir)).toBe(false);
});

it('extracts text from a real generated PDF via local Poppler pdftotext', async () => {
	const analysis = analyzeProductPricing({
		name: 'Copper Coil',
		manufacturingPrice: 500,
		targetMarginPct: 25,
		offers: []
	});
	const pdfBytes = buildAnalysisPdf([analysis], '2026-12-26T23:05:00Z');
	const out = await extractPdfContent(pdfBytes);
	expect(out.text).toContain('ZENRES ASPN - Product Analysis Report');
	expect(out.text).toContain('Copper Coil');
	expect(Array.isArray(out.images)).toBe(true);
});
