import { summarizeBySource, type CompetitorOffer, type SourceSummary } from './competitors';

export type ClientObjective = 'sell_competitor' | 'increase_sales';

export interface PricingAnalysisInput {
	name: string;
	image?: string;
	manufacturingPrice: number;
	targetMarginPct: number;
	feePct?: number;
	minMarginPct?: number;
	currentPrice?: number;
	objective?: ClientObjective;
	offers: CompetitorOffer[];
}

export interface CompetitiveBenchmark {
	low: number;
	median: number;
	high: number;
	count: number;
	lowConfidence: boolean;
	sources: SourceSummary[];
}

export interface ProductPricingAnalysis {
	currency?: 'INR'|'USD';
	name: string;
	image?: string;
	objective: ClientObjective;
	manufacturingPrice: number;
	targetMarginPct: number;
	feePct: number;
	breakEvenFloor: number;
	targetPrice: number;
	minViablePrice: number;
	currentPrice: number;
	competitive: CompetitiveBenchmark | null;
	recommendedPrice: number;
	priceDropAmount: number;
	priceDropPct: number;
	suggestedMarginPct: number;
	recommendedManufacturingPrice: number;
	feasible: boolean;
	note: string;
}

const roundPaise = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const ceilPaise = (n: number) => Math.ceil((n - 1e-12) * 100) / 100;
const floorPaise = (n: number) => Math.floor((n + 1e-12) * 100) / 100;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function analyzeProductPricing(input: PricingAnalysisInput): ProductPricingAnalysis {
	const feePct = input.feePct ?? 0;
	const targetMarginPct = input.targetMarginPct;
	const objective: ClientObjective =
		input.objective === 'sell_competitor' ? 'sell_competitor' : 'increase_sales';

	if (!Number.isFinite(input.manufacturingPrice) || input.manufacturingPrice < 0) {
		throw new Error('Manufacturing price must be zero or greater.');
	}
	if (!Number.isFinite(feePct) || feePct < 0 || !Number.isFinite(targetMarginPct) || targetMarginPct < 0) {
		throw new Error('Percentages must be zero or greater.');
	}
	if (feePct + targetMarginPct >= 100) {
		throw new Error('Fee % plus target margin % must be below 100%.');
	}

	const minMarginPct =
		input.minMarginPct !== undefined
			? Math.max(0, Math.min(targetMarginPct, input.minMarginPct))
			: Math.min(targetMarginPct, 5);

	const breakEvenFloor = ceilPaise(input.manufacturingPrice / (1 - feePct / 100));
	const targetPrice = ceilPaise(input.manufacturingPrice / (1 - (feePct + targetMarginPct) / 100));
	const minViablePrice = ceilPaise(input.manufacturingPrice / (1 - (feePct + minMarginPct) / 100));
	const currentPrice =
		input.currentPrice !== undefined && Number.isFinite(input.currentPrice) && input.currentPrice > 0
			? roundPaise(input.currentPrice)
			: targetPrice;

	const prices = input.offers
		.map((o) => o.price)
		.filter((p) => Number.isFinite(p) && p > 0)
		.sort((a, b) => a - b);

	let competitive: CompetitiveBenchmark | null = null;
	if (prices.length > 0) {
		const mid = Math.floor(prices.length / 2);
		const median = roundPaise((prices[mid] + prices[prices.length - mid - 1]) / 2);
		competitive = {
			low: prices[0],
			median,
			high: prices[prices.length - 1],
			count: prices.length,
			lowConfidence: prices.length < 3,
			sources: summarizeBySource(input.offers)
		};
	}

	let recommendedPrice = currentPrice;
	let priceDropAmount = 0;
	let priceDropPct = 0;
	let feasible = currentPrice >= minViablePrice;
	let note = 'No competitor prices supplied; priced from manufacturing cost and target margin.';

	if (competitive) {
		if (objective === 'sell_competitor') {
			if (competitive.median >= minViablePrice) {
				recommendedPrice = competitive.median;
				priceDropAmount = roundPaise(Math.max(0, currentPrice - recommendedPrice));
				priceDropPct = currentPrice > 0 ? round2((priceDropAmount / currentPrice) * 100) : 0;
				feasible = true;
				note =
					priceDropAmount > 0
						? `Match competitor median (₹${competitive.median.toFixed(2)}) by lowering price by ₹${priceDropAmount.toFixed(2)} (${priceDropPct}%).`
						: `Current price is competitive against market median (₹${competitive.median.toFixed(2)}).`;
			} else {
				recommendedPrice = minViablePrice;
				priceDropAmount = roundPaise(Math.max(0, currentPrice - minViablePrice));
				priceDropPct = currentPrice > 0 ? round2((priceDropAmount / currentPrice) * 100) : 0;
				feasible = false;
				note = `Competitor median (₹${competitive.median.toFixed(2)}) is below minimum viable floor (₹${minViablePrice.toFixed(2)}).`;
			}
		} else {
			// increase_sales: match median if above it, otherwise test a conservative 5% drop within viable floor.
			if (currentPrice > competitive.median) {
				if (competitive.median >= minViablePrice) {
					recommendedPrice = competitive.median;
					priceDropAmount = roundPaise(currentPrice - recommendedPrice);
					priceDropPct = currentPrice > 0 ? round2((priceDropAmount / currentPrice) * 100) : 0;
					feasible = true;
					note = `Lower price by ₹${priceDropAmount.toFixed(2)} (${priceDropPct}%) to match the market median and improve competitiveness.`;
				} else {
					recommendedPrice = minViablePrice;
					priceDropAmount = roundPaise(Math.max(0, currentPrice - minViablePrice));
					priceDropPct = currentPrice > 0 ? round2((priceDropAmount / currentPrice) * 100) : 0;
					feasible = false;
					note = `Market median (₹${competitive.median.toFixed(2)}) is below minimum viable floor (₹${minViablePrice.toFixed(2)}).`;
				}
			} else {
				const candidate = Math.max(minViablePrice, roundPaise(currentPrice * 0.95));
				recommendedPrice = candidate;
				priceDropAmount = roundPaise(Math.max(0, currentPrice - candidate));
				priceDropPct = currentPrice > 0 ? round2((priceDropAmount / currentPrice) * 100) : 0;
				feasible = currentPrice >= minViablePrice;
				note =
					priceDropAmount > 0
						? `Suggested ${priceDropPct}% price-drop test (₹${priceDropAmount.toFixed(2)}) to boost sales while staying above minimum floor.`
						: `Already at minimum viable floor (₹${minViablePrice.toFixed(2)}); reduce manufacturing cost before discounting.`;
			}
		}
	}

	const unitFeeAtRec = roundPaise(recommendedPrice * (feePct / 100));
	const profitAtRec = roundPaise(recommendedPrice - input.manufacturingPrice - unitFeeAtRec);
	const suggestedMarginPct =
		recommendedPrice > 0 ? round2((profitAtRec / recommendedPrice) * 100) : 0;
	const recommendedManufacturingPrice = Math.max(
		0,
		floorPaise(recommendedPrice * (1 - (feePct + targetMarginPct) / 100))
	);

	return {
		name: input.name,
		image: input.image,
		objective,
		manufacturingPrice: roundPaise(input.manufacturingPrice),
		targetMarginPct: round2(targetMarginPct),
		feePct: round2(feePct),
		breakEvenFloor,
		targetPrice,
		minViablePrice,
		currentPrice,
		competitive,
		recommendedPrice,
		priceDropAmount,
		priceDropPct,
		suggestedMarginPct,
		recommendedManufacturingPrice,
		feasible,
		note
	};
}
