import {convert,type Currency,type Quote} from './currency';
import type { IngestedProduct } from './ingestion';
import { normalizeCompetitorOffers, type RawCompetitorOffer, type CompetitorOffer } from './competitors';
import { analyzeProductPricing, type ClientObjective } from './pricing';

export function createReview(product: IngestedProduct) {
 return {product,evidence:'',checkedAt:'',market:product.currency??'INR',fx:undefined as Quote|undefined, offers: [] as CompetitorOffer[], photo: product.image.startsWith('data:image/') ? product.image : ''};
}
export type Review = ReturnType<typeof createReview>;

export function addOffer(row: Review, offer: RawCompetitorOffer): Review {
 const offers = normalizeCompetitorOffers([...row.offers.map(o=>({...o,source:o.sourceLabel})),offer],row.market);
 return {...row,offers};
}

export function shoppingOffers(rows: RawCompetitorOffer[],market:Currency='INR') {
 return normalizeCompetitorOffers(rows.filter(r=>r.currency===market).map(r=>{
  const split=r.name.lastIndexOf(' — ');
  return {...r,source:r.source || (split<0?'Google Shopping':r.name.slice(split+3))};
 }),market);
}

export function analyze(row:Review, objective:ClientObjective) {
 if(!row.offers.length&&!row.checkedAt)throw Error('Market research has not finished.');
 const p=row.product;
 const currency=p.currency??'INR';
 const offers=row.offers.map(o=>({...o,price:convert(o.price,row.market??'INR',currency,row.fx)}));
 if(offers.some(o=>o.price<=0))throw Error('An offer rounds to zero. Check its currency and amount.');
 const result=analyzeProductPricing({...p,image:p.image.startsWith('data:')?'Attached photograph':p.image,
  targetMarginPct:p.profitMarginPct,objective,offers});
 return {...result,currency,note:currency==='USD'?result.note.replaceAll('₹','USD '):result.note};
}

export function finalFigures(cost:number,price:number,fee:number){
 if(!Number.isFinite(cost)||cost<0||!Number.isFinite(price)||price<=0) return null;
 const profit=Math.round((price*(1-fee/100)-cost)*100)/100;
 return {cost,price,profit,margin:Math.round(profit/price*10000)/100};
}

export function matchHint(name:string,candidate:string) {
 const tokens=name.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g)??[];
 const models=tokens.filter(token=>/[a-z]/.test(token)&&/\d/.test(token));
 if(!models.length)return 'Check details';
 const words=candidate.toLowerCase().replaceAll('-','').split(/[^a-z0-9]+/);
 return models.every(token=>words.includes(token.replaceAll('-','')))?'Model found':'Check model';
}
