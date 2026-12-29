import {minor,major,protectedPrice} from './money';
import {safeQuery} from '../../../../../scripts/aspn-paperclip/policy.mjs';
import {matchHint,shoppingOffers,type Review} from './review';
import type {CompetitorOffer,RawCompetitorOffer} from './competitors';
import {convert,type Currency} from './currency';

type Lookup=(query:string,market:Currency)=>Promise<RawCompetitorOffer[] | {rows:RawCompetitorOffer[];provider?:string}>;
export class ResearchAccessError extends Error {
 constructor(readonly status:number){
  super(status===401?'Your Zenres session expired. Sign in with the same account in another tab, then retry.':'This account cannot access ASPN. Switch to an approved account before retrying.');
 }
}
class PendingVerification extends Error {}
const lookup:Lookup=async(query,market)=>{
 const local=['localhost','127.0.0.1'].includes(location.hostname);
 if(!local){
  const safe=safeQuery(query);
  if(!safe)throw Error('Unsupported search terms');
  query=safe;
 }
 const response=await fetch(local?'http://127.0.0.1:5186/search':'/api/aspn/search',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({query,global:false,market:market==='USD'?'us':'in'}),
  signal:AbortSignal.timeout(240000)
 });
 if(!local&&(response.status===401||response.status===403))throw new ResearchAccessError(response.status);
 if(response.status===202)throw new PendingVerification();
 if(!response.ok)throw Error('Search unavailable');
 const {rows,provider}=await response.json();
 if(!Array.isArray(rows))throw Error('Invalid response');
 return {rows,provider};
};

function words(value:string){
 return value.toLowerCase().replace(/([a-z])-(?=\d)/g,'$1').replace(/\bdesk\b/g,'table')
  .match(/[a-z0-9]+/g)?.filter(s=>!['the','for','a','and','with','of'].includes(s))??[];
}

function matches(product:string,offer:CompetitorOffer){
 const title=offer.name.split(' — ')[0];
 const tokens=words(product),found=words(title);
 if(!tokens.length||matchHint(product,title)==='Check model')return false;
 const exclusions=['cover','replacement','spare','accessory','accessories','used','refurbished','repair','protector','mat'];
 if(exclusions.some(x=>found.includes(x)&&!tokens.includes(x)))return false;
 return tokens.every(t=>found.includes(t))&&!!offer.sourceLabel&&offer.sourceLabel!=='Other';
}

export async function research(row:Review,search:Lookup=lookup){
 const name=row.product.name.trim();
 const found=new Map<string,CompetitorOffer>();
 let unavailable=false, rulesOnly=false;
 // Never send filenames, photos, costs, contacts or URLs as search terms.
 if(!/@|https?:|www\.|\d{10}/i.test(name)){
  for(const query of [name,('buy '+name).slice(0,120)]){
   try{
    const result=await search(query,row.market);
    if(!Array.isArray(result)&&result.provider==='rules')rulesOnly=true;
    const offers=shoppingOffers(Array.isArray(result)?result:result.rows,row.market);
    const groups=new Map<string,CompetitorOffer[]>();
    for(const offer of offers){
     if(!matches(name,offer)||convert(offer.price,row.market,row.product.currency??'INR',row.fx)<=0)continue;
     const key=(offer.source==='Other'?offer.sourceLabel:offer.source).toLowerCase();
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key)!.push(offer);
    }
    for(const [key,group] of groups){
     // One representative, median-ranked listing per seller.
     if(!found.has(key))found.set(key,group[Math.floor(group.length/2)]);
    }
    if(found.size>=3)break;
    }catch(error){
    if(error instanceof ResearchAccessError)throw error;
    if(error instanceof PendingVerification)return {offers:[],evidence:'Verification queued · retry after processing · cost-based estimate only',checkedAt:new Date().toISOString()};
    unavailable=true;break;
   }
  }
 }
 const offers=[...found.values()].sort((a,b)=>a.price-b.price);
 const evidence=offers.length>=3?'Automatic title and model matches':
  offers.length?'Limited data · fewer than three sources':
  unavailable?'Search unavailable · cost-based estimate only':'No reliable matches · cost-based estimate only';
 return {offers,evidence:rulesOnly&&offers.length?evidence+' · Rule-based matches only. Check variants.':evidence,checkedAt:new Date().toISOString()};
}

export function priceForMargin(cost:number,margin:number,fee:number,expenses=0){
 try{
  return major(protectedPrice(minor(cost)+minor(expenses),minor(fee),minor(margin)));
 }catch{return null}
}
