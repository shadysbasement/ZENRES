// Prices are signed minor units. Percentages are basis points (100% = 10,000).
export const SCALE = 10_000n;

export function minor(value: number): bigint {
	if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER / 100)
		throw Error('Expected a non-negative amount in range.');
	const [whole, fraction = ''] = String(value).split('.');
	if (fraction.length > 2 || !/^\d+$/.test(whole)) throw Error('Use at most two decimal places.');
	return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

export function major(value: bigint): number {
	const result = Number(value) / 100;
	if (!Number.isSafeInteger(Number(value)) || minor(Math.abs(result)) !== (value < 0n ? -value : value))
		throw Error('Amount exceeds supported precision.');
	return result;
}

export function roundRatio(numerator: bigint, denominator: bigint): bigint {
	if (denominator <= 0n) throw Error('Expected a positive denominator.');
	if (numerator < 0n) return -roundRatio(-numerator, denominator);
	return (numerator + denominator / 2n) / denominator;
}

export const percent = (part: bigint, total: bigint) => major(roundRatio(part * SCALE, total));
export const feeAt = (price: bigint, fee: bigint) => roundRatio(price * fee, SCALE);

// Formula S. Start half a minor unit below the nominal numerator. A fee
// transition can invalidate a higher price, so check each lower bound afresh.
export function protectedPrice(total: bigint, fee: bigint, margin: bigint, lower = 1n): bigint {
	const room = SCALE - fee - margin;
	if (total < 0n || fee < 0n || margin < 0n || room <= 0n)
		throw Error('Fee and margin must be non-negative and total less than 100%.');
	const start = (total * SCALE - SCALE / 2n + room - 1n) / room;
	let price = lower > start ? lower : start;
	if (price < 1n) price = 1n;
	while ((price - total - feeAt(price, fee)) * SCALE < price * margin) price++;
	return price;
}
