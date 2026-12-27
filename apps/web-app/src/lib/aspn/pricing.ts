import {convertPair,type Exchange} from './currency';
import { SCALE, feeAt, major, minor, percent, protectedPrice, roundRatio } from './money';
import { medianOf, summarizeBySource, type CompetitorOffer, type SourceSummary } from './competitors';

export type ClientObjective = 'sell_competitor' | 'increase_sales';

export interface PricingAnalysisInput {
	name: string;
	image?: string;
	manufacturingPrice: number;
	targetMarginPct: number;
	feePct?: number;
	minMarginPct?: number;
	discountPct?: number;
	additionalExpenses?: number;
	currentPrice?: number;
	objective?: ClientObjective;
	offers: CompetitorOffer[];
	exchange?: Exchange;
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
	recommendedManufacturingPrice: number | null;
	additionalExpenses: number;
	totalCost: number;
	currentEstimated: boolean;
	priceIncreaseAmount: number;
	priceIncreasePct: number;
	platformFee: number;
	unitProfit: number;
	costReductionAmount: number | null;
	costReductionPct: number | null;
	feasible: boolean;
	note: string;
}

export function analyzeProductPricing(input: PricingAnalysisInput): ProductPricingAnalysis {
	const { manufacturingPrice, additionalExpenses = 0, feePct = 0, targetMarginPct,
		minMarginPct = 5, discountPct = 5, objective = 'increase_sales', offers } = input;
	const cost = minor(manufacturingPrice);
	const expenses = minor(additionalExpenses);
	const total = cost + expenses;
	const fee = minor(feePct);
	const target = minor(targetMarginPct);
	const minimum = minor(minMarginPct);
	const viable = minimum < target ? minimum : target;
	const discount = minor(discountPct);
	if (discount > SCALE || minimum >= SCALE) throw Error('Check the discount and margin floor.');
	const targetPrice = protectedPrice(total, fee, target);
	const floor = protectedPrice(total, fee, viable);
	const current = input.currentPrice === undefined ? targetPrice : minor(input.currentPrice);
	if (!current) throw Error('Current price must be positive.');

	const prices = offers.map(o => o.price).sort((a,b) => a-b);
	if (prices.some(p => minor(p) <= 0n)) throw Error('Competitor prices must be positive.');
	const converted = (p:number) => convertPair(p,p,input.exchange);
	if(prices.length && !converted(prices[0])) throw Error('An offer rounds to zero. Check its currency and amount.');
	const competitive = prices.length ? {
		low: converted(prices[0]), high: converted(prices[prices.length-1]), median: medianOf(prices,input.exchange),
		count: prices.length, lowConfidence: prices.length < 3, sources: summarizeBySource(offers,input.exchange)
	} : null;
	const median = competitive ? minor(competitive.median) : null;
	const sales = objective === 'increase_sales';
	let lower: bigint;
	if (!sales) lower = median ?? targetPrice;
	else if (current < floor) lower = floor;
	else if (median !== null && current > median) lower = median;
	else lower = roundRatio(current * (SCALE - discount), SCALE);

	const price = protectedPrice(total, fee, viable, lower > floor ? lower : floor);
	const drop = price < current ? current - price : 0n;
	const increase = price > current ? price - current : 0n;
	const platformFee = feeAt(price, fee);
	const profit = price - total - platformFee;
	// Subtracting a rounded-up target profit is equivalent to flooring the
	// cost ceiling, including when it would be negative.
	const ceiling = price - platformFee - expenses - (price * target + SCALE - 1n) / SCALE;
	const reduction = ceiling < 0n ? null : cost > ceiling ? cost - ceiling : 0n;
	const limited = median !== null && price > median;
	const notes: string[] = [];
	if (median === null) notes.push('No market median available.');
	if (limited) notes.push(median < floor ? 'Market median is below minimum viable floor.' :
		'The rounded fee requires a price above the market median.');
	if (sales && increase) notes.push('A price reduction is infeasible. The current price is below the protected minimum.');
	else if (sales && !drop) notes.push('No reduction is available at this price.');
	else if (sales && (median === null || current <= median))
		notes.push('The ' + discountPct + '% discount is a test subject to the margin floor. Sales growth is not guaranteed.');
	else if (price === median) notes.push('The recommendation matches the market median.');
	else if (!sales && median === null) notes.push('Using the protected target price.');
	if (ceiling < 0n) notes.push('Target margin is infeasible even at zero manufacturing cost.');

	return {
		name: input.name, image: input.image, objective, manufacturingPrice, additionalExpenses,
		totalCost: major(total), targetMarginPct, feePct,
		breakEvenFloor: major(protectedPrice(total, fee, 0n)),
		targetPrice: major(targetPrice), minViablePrice: major(floor),
		currentPrice: major(current), currentEstimated: input.currentPrice === undefined,
		competitive, recommendedPrice: major(price),
		priceDropAmount: major(drop), priceDropPct: percent(drop, current),
		priceIncreaseAmount: major(increase), priceIncreasePct: percent(increase, current),
		platformFee: major(platformFee), unitProfit: major(profit), suggestedMarginPct: percent(profit, price),
		recommendedManufacturingPrice: ceiling < 0n ? null : major(ceiling),
		costReductionAmount: reduction === null ? null : major(reduction),
		costReductionPct: reduction === null || cost === 0n ? null : percent(reduction, cost),
		feasible: !limited && !(sales && increase) && ceiling >= 0n, note: notes.join(' ')
	};
}
