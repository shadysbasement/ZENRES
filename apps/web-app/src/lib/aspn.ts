export function validPrice(value: number) {
	return Number.isFinite(value) && value >= 0.01 && value <= 999999999 &&
		Math.abs(value * 100 - Math.round(value * 100)) < 0.0001;
}

// Centre-weighted colour and local contrast. This ranks visual candidates only.
export function signature(image: HTMLImageElement) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 16;
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = 'white';
	ctx.fillRect(0, 0, 16, 16);
	ctx.drawImage(image, 0, 0, 16, 16);
	const pixels = ctx.getImageData(0, 0, 16, 16).data;
	const result: number[] = [];
	for (let y = 2; y < 14; y++) {
		for (let x = 2; x < 14; x++) {
			const i = (y * 16 + x) * 4;
			for (let c = i; c < i + 3; c++) {
				result.push(pixels[c], Math.abs(pixels[c] - pixels[c - 4]), Math.abs(pixels[c] - pixels[c - 64]));
			}
		}
	}
	return result;
}

export function distance(a: number[], b: number[]) {
	return Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / a.length);
}

export function estimate(prices: number[]) {
	if (prices.length < 3 || !prices.every(validPrice)) return null;
	const sorted = [...prices].sort((a,b) => a-b);
	const i = Math.floor(sorted.length / 2);
	const median = Math.round(50 * (sorted[i] + sorted[sorted.length - i - 1])) / 100;
	return { low: sorted[0], median, high: sorted[sorted.length - 1] };
}
