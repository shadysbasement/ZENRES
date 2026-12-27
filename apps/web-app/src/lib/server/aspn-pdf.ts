import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

export const PDF_MAX_BYTES = 5 * 1024 * 1024;
export const PDF_MAX_PAGES = 10;
export const PDF_MAX_IMAGES = 10;
export const PDF_MAX_THUMB_BYTES = 300_000;

export interface PdfExtractResult {
	text: string;
	images: string[];
}

export type ExecResult = { stdout: string; stderr: string };
export type ExecFn = (
	file: string,
	args: string[],
	options?: { timeout?: number; maxBuffer?: number }
) => Promise<ExecResult>;

export class PdfExtractError extends Error {
	readonly status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

function defaultExec(
	file: string,
	args: string[],
	options: { timeout?: number; maxBuffer?: number } = {}
): Promise<ExecResult> {
	return new Promise((resolve, reject) => {
		execFile(
			file,
			args,
			{ timeout: options.timeout ?? 20_000, maxBuffer: options.maxBuffer ?? 8 * 1024 * 1024 },
			(err, stdout, stderr) => {
				if (err) {
					const code = (err as NodeJS.ErrnoException).code;
					if (code === 'ENOENT') {
						reject(new PdfExtractError(503, `Required tool "${file}" is not installed.`));
						return;
					}
					reject(err);
					return;
				}
				resolve({ stdout: stdout ?? '', stderr: stderr ?? '' });
			}
		);
	});
}

export function isPdfBytes(bytes: Uint8Array): boolean {
	if (bytes.length < 5 || bytes.length > PDF_MAX_BYTES) return false;
	return (
		bytes[0] === 0x25 && // %
		bytes[1] === 0x50 && // P
		bytes[2] === 0x44 && // D
		bytes[3] === 0x46 && // F
		bytes[4] === 0x2d // -
	);
}

async function toJpegDataUrl(
	filePath: string,
	outPath: string,
	run: ExecFn
): Promise<string | null> {
	const ext = extname(filePath).toLowerCase();
	if (ext === '.jpg' || ext === '.jpeg') {
		const raw = await readFile(filePath);
		if (raw.length > 0 && raw.length <= PDF_MAX_THUMB_BYTES) {
			return `data:image/jpeg;base64,${raw.toString('base64')}`;
		}
	}

	// Resize/re-encode oversized JPEGs or non-JPEG Poppler exports (ppm/pbm/png) via ImageMagick.
	for (const quality of ['80', '60']) {
		try {
			await run('magick', [
				filePath,
				'-background',
				'white',
				'-alpha',
				'remove',
				'-resize',
				'720x720>',
				'-quality',
				quality,
				outPath
			]);
			const raw = await readFile(outPath);
			if (raw.length > 0 && raw.length <= PDF_MAX_THUMB_BYTES) {
				return `data:image/jpeg;base64,${raw.toString('base64')}`;
			}
		} catch (err) {
			if (err instanceof PdfExtractError && err.status === 503) break;
		}
	}
	return null;
}

/**
 * Extracts text (via pdftotext with Tesseract OCR fallback for scanned PDFs) and
 * JPEG base64 thumbnails (via pdfimages with pdftoppm page fallback) in page order.
 */
export async function extractPdfContent(
	bytes: Uint8Array,
	options: { run?: ExecFn } = {}
): Promise<PdfExtractResult> {
	if (!bytes.length) {
		throw new PdfExtractError(400, 'PDF body is empty.');
	}
	if (bytes.length > PDF_MAX_BYTES) {
		throw new PdfExtractError(413, 'PDF exceeds 5 MB limit.');
	}
	if (!isPdfBytes(bytes)) {
		throw new PdfExtractError(400, 'Uploaded file is not a valid PDF.');
	}

	const run = options.run ?? defaultExec;
	const dir = await mkdtemp(join(tmpdir(), 'aspn-pdf-'));
	const pdfPath = join(dir, 'input.pdf');

	try {
		await writeFile(pdfPath, bytes, { mode: 0o600 });

		// 1. Direct text extraction via Poppler
		let text = '';
		try {
			const res = await run('pdftotext', [
				'-layout',
				'-f',
				'1',
				'-l',
				String(PDF_MAX_PAGES),
				'-enc',
				'UTF-8',
				pdfPath,
				'-'
			]);
			text = res.stdout.trim();
		} catch (err) {
			if (err instanceof PdfExtractError) throw err;
			throw new PdfExtractError(400, 'Could not read PDF text.');
		}

		// 2. Scanned PDF OCR fallback via pdftoppm + tesseract when embedded text is sparse/empty
		let renderedPngs: string[] = [];
		if (text.length < 20) {
			const pagePrefix = join(dir, 'ocr');
			await run('pdftoppm', [
				'-png',
				'-r',
				'150',
				'-f',
				'1',
				'-l',
				String(PDF_MAX_PAGES),
				pdfPath,
				pagePrefix
			]);
			const entries = (await readdir(dir))
				.filter((name) => /^ocr-\d+\.png$/i.test(name))
				.sort();
			renderedPngs = entries.map((name) => join(dir, name));

			const ocrPages: string[] = [];
			for (const png of renderedPngs) {
				try {
					const ocr = await run('tesseract', [png, 'stdout', '-l', 'eng', '--psm', '6'], {
						timeout: 25_000
					});
					const pageText = ocr.stdout.trim();
					if (pageText) ocrPages.push(pageText);
				} catch (err) {
					if (err instanceof PdfExtractError && err.status === 503) throw err;
				}
			}
			if (ocrPages.length) {
				text = ocrPages.join('\n\n');
			}
		}

		// 3. Embedded product image extraction in page order (-p prefixes page number)
		const imgPrefix = join(dir, 'img');
		try {
			await run('pdfimages', [
				'-j',
				'-p',
				'-f',
				'1',
				'-l',
				String(PDF_MAX_PAGES),
				pdfPath,
				imgPrefix
			]);
		} catch (err) {
			if (err instanceof PdfExtractError && err.status === 503) throw err;
		}

		const extractedFiles = (await readdir(dir))
			.filter((name) => /^img-\d+-\d+\.[a-z0-9]+$/i.test(name))
			.sort();

		const images: string[] = [];
		for (let i = 0; i < extractedFiles.length && images.length < PDF_MAX_IMAGES; i += 1) {
			const src = join(dir, extractedFiles[i]);
			const thumb = join(dir, `thumb-${i}.jpg`);
			const dataUrl = await toJpegDataUrl(src, thumb, run);
			if (dataUrl) images.push(dataUrl);
		}

		// 4. Fallback to page thumbnails when PDF has no extractable embedded raster images
		if (images.length === 0) {
			let pageSources = renderedPngs;
			if (pageSources.length === 0) {
				const thumbPrefix = join(dir, 'page');
				try {
					await run('pdftoppm', [
						'-jpeg',
						'-r',
						'120',
						'-f',
						'1',
						'-l',
						String(PDF_MAX_PAGES),
						pdfPath,
						thumbPrefix
					]);
					pageSources = (await readdir(dir))
						.filter((name) => /^page-\d+\.jpe?g$/i.test(name))
						.sort()
						.map((name) => join(dir, name));
				} catch (err) {
					if (err instanceof PdfExtractError && err.status === 503) throw err;
				}
			}
			for (let i = 0; i < pageSources.length && images.length < PDF_MAX_IMAGES; i += 1) {
				const thumb = join(dir, `page-thumb-${i}.jpg`);
				const dataUrl = await toJpegDataUrl(pageSources[i], thumb, run);
				if (dataUrl) images.push(dataUrl);
			}
		}

		return { text, images };
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}
