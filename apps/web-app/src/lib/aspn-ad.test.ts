import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAd, type AdVariant } from './aspn-ad';

function makeMockCanvas() {
	const texts: string[] = [];
	const draws: number[][] = [];
	const grad = { addColorStop: vi.fn() };
	const ctx = {
		fillStyle: '' as string | object,
		strokeStyle: '' as string | object,
		lineWidth: 1,
		font: '',
		textAlign: 'left',
		textBaseline: 'alphabetic',
		shadowColor: '',
		shadowBlur: 0,
		shadowOffsetY: 0,
		imageSmoothingEnabled: false,
		imageSmoothingQuality: 'low',
		fillRect: vi.fn(),
		beginPath: vi.fn(),
		closePath: vi.fn(),
		moveTo: vi.fn(),
		lineTo: vi.fn(),
		arcTo: vi.fn(),
		arc: vi.fn(),
		fill: vi.fn(),
		stroke: vi.fn(),
		save: vi.fn(),
		restore: vi.fn(),
		clip: vi.fn(),
		createRadialGradient: vi.fn(() => grad),
		createLinearGradient: vi.fn(() => grad),
		measureText: vi.fn((text: string) => ({ width: Array.from(text).length * 14 })),
		fillText: vi.fn((text: string) => {
			texts.push(text);
		}),
		drawImage: vi.fn((_img: unknown, x: number, y: number, w: number, h: number) => {
			draws.push([x, y, w, h]);
		})
	};
	const canvas = {
		width: 0,
		height: 0,
		getContext: vi.fn(() => ctx),
		toBlob: vi.fn((cb: (blob: Blob | null) => void, type?: string) => {
			cb(new Blob(['png'], { type: type ?? 'image/png' }));
		})
	};
	return { canvas, ctx, texts, draws };
}

function makePhoto(w = 1200, h = 800): HTMLImageElement {
	return { complete: true, naturalWidth: w, naturalHeight: h } as HTMLImageElement;
}

describe('createAd layouts', () => {
	let mock: ReturnType<typeof makeMockCanvas>;

	beforeEach(() => {
		mock = makeMockCanvas();
		vi.stubGlobal('document', {
			documentElement: {},
			createElement: vi.fn(() => mock.canvas)
		});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it.each<AdVariant>(['classic', 'editorial', 'studio'])(
		'renders %s layout at 1080x1080 PNG with INR price and honest copy only',
		async (variant) => {
			const blob = await createAd(
				makePhoto(),
				'Stainless Steel Industrial Exhaust Fan Assembly Long Model Name',
				12499.5,
				false,
				variant
			);
			expect(blob.type).toBe('image/png');
			expect(mock.canvas.width).toBe(1080);
			expect(mock.canvas.height).toBe(1080);
			expect(mock.draws).toHaveLength(1);
			const [x, y, w, h] = mock.draws[0];
			expect(x).toBeGreaterThanOrEqual(0);
			expect(y).toBeGreaterThanOrEqual(0);
			expect(w).toBeGreaterThan(0);
			expect(h).toBeGreaterThan(0);
			expect(w / h).toBeCloseTo(1.5, 2);

			const joined = mock.texts.join(' ');
			expect(joined).toContain('ZENRES');
			expect(joined).toContain('₹12,499.50');
			expect(joined).not.toMatch(/best seller|guaranteed|limited time|lowest price|#1|discount|free shipping/i);
		}
	);

	it('keeps poster boolean as 4th argument overriding variant', async () => {
		const blob = await createAd(makePhoto(600, 1200), 'Copper Valve', 99999999, true, 'editorial');
		expect(blob.type).toBe('image/png');
		expect(mock.texts.join(' ')).toContain('₹9,99,99,999');
		const [, , w, h] = mock.draws[0];
		expect(w / h).toBeCloseTo(0.5, 2);
	});

	it('rejects unloaded photos, empty titles, and invalid prices', async () => {
		await expect(createAd(makePhoto(0, 0), 'Valve', 100)).rejects.toThrow();
		await expect(createAd(makePhoto(), '   ', 100)).rejects.toThrow();
		await expect(createAd(makePhoto(), 'Valve', 0)).rejects.toThrow();
		await expect(createAd(makePhoto(), 'Valve', Number.NaN)).rejects.toThrow();
	});
});
