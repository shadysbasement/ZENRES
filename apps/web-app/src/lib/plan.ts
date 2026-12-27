import {validPrice} from './aspn';
import {profitAtPrice,type CostPricingResult} from './cost-pricing';

export function simulate(r:CostPricingResult,budget:number,options:{price:number;units:number}[]) {
	if(!validPrice(budget) || !options.length || options.some(o=>!validPrice(o.price) ||
		!Number.isInteger(o.units) || o.units<0 || o.units>10000)) return null;
	const spend=Math.round(budget*100);
	const cases=options.map(({price,units})=>{
		const contribution=Math.round(profitAtPrice(price,r.totalCost,r.feePct,r.floor).profit*100);
		const net=contribution*units-spend;
		const needed=contribution>0?Math.ceil(spend/contribution):null;
		const target=Math.ceil(price*r.marginPct-1e-8);
		const ceiling=Math.max(0,(contribution-target)*units);
		return {price,units,needed,net:net/100,ceiling:ceiling/100};
	});
	const best=cases.reduce((a,b)=>a.net>=b.net?a:b);
	return {cases,best:best.net>0?best:null};
}
