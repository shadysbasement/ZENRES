import { expect, it } from 'vitest';
import { analyzeProductPricing, type PricingAnalysisInput } from './pricing';
import { normalizeCompetitorOffers } from './competitors';
import { protectedPrice } from './money';
import { finalFigures, createReview, analyze } from './review';
import { priceForMargin } from './research';
import { buildAnalysisCsv } from './reports';

const offers = (...prices:number[]) => normalizeCompetitorOffers(prices.map((price,i)=>({price,name:'Table '+i,source:'Amazon'})));
const quote = (extra:Partial<PricingAnalysisInput>={}) => analyzeProductPricing({
	name:'Table', manufacturingPrice:500, feePct:15, targetMarginPct:20,
	currentPrice:800, objective:'sell_competitor', offers:offers(700), ...extra
});

it('reproduces all figures on page four of the finance reference',()=>{
	const result=quote();
	expect(result).toMatchObject({
		breakEvenFloor:588.23,targetPrice:769.23,minViablePrice:625,recommendedPrice:700,
		platformFee:105,unitProfit:95,suggestedMarginPct:13.57,priceDropAmount:100,priceDropPct:12.5,
		priceIncreaseAmount:0,priceIncreasePct:0,recommendedManufacturingPrice:455,
		costReductionAmount:45,costReductionPct:9
	});
	expect(quote({manufacturingPrice:480,additionalExpenses:20})).toMatchObject({
		totalCost:500,unitProfit:95,recommendedManufacturingPrice:435,costReductionAmount:45,costReductionPct:9.38
	});
});

it('uses different missing-market strategies and prevents loss-making discounts',()=>{
	expect(quote({offers:[]})).toMatchObject({competitive:null,recommendedPrice:769.23});
	const sales={objective:'increase_sales' as const,offers:[]};
	expect(quote(sales).recommendedPrice).toBe(760);
	expect(quote({...sales,discountPct:10,minMarginPct:3}).recommendedPrice).toBe(720);
	expect(quote({...sales,currentPrice:500})).toMatchObject({
		recommendedPrice:625,priceIncreaseAmount:125,priceIncreasePct:25,feasible:false
	});
	expect(quote({currentPrice:undefined})).toMatchObject({currentEstimated:true,currentPrice:769.23});
});

it('rounds medians half-up, including per-seller summaries',()=>{
	const result=quote({offers:offers(100.07,100.08)});
	expect(result.competitive?.median).toBe(100.08);
	expect(result.competitive?.sources[0].medianPrice).toBe(100.08);
});
it('checks unrounded margins at fee transitions, including manual final prices',()=>{
	expect(quote({manufacturingPrice:500.05}).targetPrice).toBe(769.32);
	expect(priceForMargin(480.05,20,15,20)).toBe(769.32);
	expect(finalFigures(500.05,769.31,15,0,20)).toMatchObject({margin:20,meetsTarget:false});
	expect(finalFigures(480,700.10,15,20)).toMatchObject({platformFee:105.02,profit:95.08,margin:13.58});
	expect(finalFigures(500,500,15)).toMatchObject({profit:-75,margin:-15});
	expect(quote({offers:offers(700.11)}).recommendedManufacturingPrice).toBe(455.06);
});
it('shows infeasible ceilings without silently setting manufacturing cost to zero',()=>{
	const r=quote({manufacturingPrice:1,additionalExpenses:499,offers:offers(625)});
	expect(r).toMatchObject({recommendedManufacturingPrice:null,costReductionAmount:null,costReductionPct:null,feasible:false});
	expect(buildAnalysisCsv([r])).toContain('Infeasible');
	expect(quote({manufacturingPrice:0,offers:[],currentPrice:undefined})).toMatchObject({recommendedPrice:0.01,costReductionPct:null});
	expect(priceForMargin(0,20,15)).toBe(0.01);
});
it('rejects invalid amounts, fees, and prices',()=>{
	for(const input of [{currentPrice:0},{manufacturingPrice:0.001},{additionalExpenses:-1},{targetMarginPct:85},{feePct:-1},{minMarginPct:-2},{discountPct:101}])
		expect(()=>quote(input)).toThrow();
	expect(finalFigures(1,10,100)).toBeNull();
	expect(priceForMargin(1,-2,0)).toBeNull();
});
it('matches an independent exhaustive search at arbitrary lower bounds',()=>{
	for(const fee of [0,1500,3333,5000,8700])for(const q of [0,500,1200])for(const total of [0,1,5,21,97]){
		for(const lower of [1,7,30,50,99,111,235]){
			let p=lower;
			while((p-total-Math.floor((p*fee+5000)/10000))*10000<p*q)p++;
			expect(protectedPrice(BigInt(total),BigInt(fee),BigInt(q),BigInt(lower))).toBe(BigInt(p));
		}
	}
});
it('rounds the midpoint only once when converting two market offers',()=>{
	const row=createReview({name:'Table',manufacturingPrice:1,profitMarginPct:10,feePct:0,row:1,image:'',currency:'USD'});
	row.market='INR';
	row.fx={rate:80,date:'2026-12-26',fetchedAt:'2026-12-26T12:00:00Z'};
	row.offers=offers(8000.39,8000.4);
	expect(analyze(row,'sell_competitor').competitive?.median).toBe(100);
});
