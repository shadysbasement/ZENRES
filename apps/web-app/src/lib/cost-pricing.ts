export interface CostPricingInput {
	cost?: number | null;
	shipping?: number | null;
	feePct?: number | null;
	marginPct?: number | null;
	median?: number | null;
	price?: number | null;
}

export interface ProfitBreakdown {
	sellingPrice: number;
	feeAmount: number;
	profit: number;
	marginPct: number;
	belowFloor: boolean;
	vsMedian?: number;
}

export interface CostPricingResult {
	totalCost: number;
	feePct: number;
	marginPct: number;
	floor: number;
	targetPrice: number;
	recommended: number;
	recommendationBasis: 'target' | 'median';
	medianBelowFloor: boolean;
	atRecommended: ProfitBreakdown;
	atCurrent?: ProfitBreakdown;
}

export type CostPricingEvaluation =
	| { ok: true; result: CostPricingResult | null }
	| { ok: false; error: string };

const roundPaise = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const ceilPaise = (n: number) => Math.ceil((n - 1e-12) * 100) / 100;

function isValidOptionalNonNegative(value: number | null | undefined): boolean {
	return (
		value === undefined ||
		value === null ||
		(typeof value === 'number' && Number.isFinite(value) && value >= 0)
	);
}

function isValidOptionalPositive(value: number | null | undefined): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function profitAtPrice(
	sellingPrice: number,
	totalCost: number,
	feePct: number,
	floor: number,
	median?: number
): ProfitBreakdown {
	const cleanPrice = roundPaise(sellingPrice);
	const feeAmount = roundPaise(cleanPrice * (feePct / 100));
	const profit = roundPaise(cleanPrice - totalCost - feeAmount);
	const marginPct = cleanPrice > 0 ? roundPaise((profit / cleanPrice) * 100) : 0;
	const hasMedian = isValidOptionalPositive(median);
	return {
		sellingPrice: cleanPrice,
		feeAmount,
		profit,
		marginPct,
		belowFloor: cleanPrice + 1e-9 < floor,
		vsMedian: hasMedian ? roundPaise(cleanPrice - median) : undefined
	};
}

/**
 * Pure arithmetic unit-economics calculator for local pricing guidance.
 * Makes no demand, conversion, or market-clearing claims.
 */
export function evaluateCostPricing(input: CostPricingInput): CostPricingEvaluation {
	const { cost, shipping, feePct, marginPct, median, price } = input;

	if (!isValidOptionalNonNegative(cost) || !isValidOptionalNonNegative(shipping)) {
		return { ok: false, error: 'Cost and shipping must be zero or greater.' };
	}
	if (!isValidOptionalNonNegative(feePct) || !isValidOptionalNonNegative(marginPct)) {
		return { ok: false, error: 'Fee and target margin must be zero or greater.' };
	}

	const cleanFee = feePct ?? 0;
	const cleanMargin = marginPct ?? 0;

	if (cleanFee >= 100) {
		return { ok: false, error: 'Fee must be below 100%.' };
	}
	if (cleanFee + cleanMargin >= 100) {
		return { ok: false, error: 'Fee plus target margin must be below 100%.' };
	}

	const totalCost = roundPaise((cost ?? 0) + (shipping ?? 0));
	if (totalCost <= 0) {
		return { ok: true, result: null };
	}

	const floor = ceilPaise(totalCost / (1 - cleanFee / 100));
	const targetPrice = ceilPaise(totalCost / (1 - (cleanFee + cleanMargin) / 100));

	const validMedian = isValidOptionalPositive(median) ? roundPaise(median) : undefined;
	const recommendationBasis: 'target' | 'median' =
		validMedian !== undefined && validMedian > targetPrice ? 'median' : 'target';
	const recommended = recommendationBasis === 'median' && validMedian !== undefined ? validMedian : targetPrice;
	const medianBelowFloor = validMedian !== undefined && validMedian + 1e-9 < floor;

	const atRecommended = profitAtPrice(recommended, totalCost, cleanFee, floor, validMedian);
	const atCurrent = isValidOptionalPositive(price)
		? profitAtPrice(price, totalCost, cleanFee, floor, validMedian)
		: undefined;

	return {
		ok: true,
		result: {
			totalCost,
			feePct: cleanFee,
			marginPct: cleanMargin,
			floor,
			targetPrice,
			recommended,
			recommendationBasis,
			medianBelowFloor,
			atRecommended,
			atCurrent
		}
	};
}
