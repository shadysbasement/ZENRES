import {it,expect,vi} from 'vitest';
import {research,priceForMargin} from './research';
import {createReview,analyze} from './review';
const row=createReview({row:1,name:'Office Table',manufacturingPrice:120,profitMarginPct:35,feePct:0,image:'a.jpg'});
const sample=(name:string,price:number,source='Amazon')=>({name,price,source,currency:'INR'});
it('filters mismatches, duplicate sources, accessories and other currencies',async()=>{
 const lookup=vi.fn(async()=>[sample('Office Table',210),sample('Office Table',210),sample('Office Table cover',20),
 sample('Office chair',100),sample('Office desk',215,'Flipkart'),{...sample('Office table',33),currency:'USD'}]);
 const data=await research(row,lookup);
 expect(data.offers.map(o=>o.price)).toEqual([210,215]);
 expect(lookup).toHaveBeenCalledTimes(2);
});
it('keeps unavailable data out of a cost-only scenario',async()=>{
 const data=await research(row,async()=>{throw Error()});
 expect(data.offers).toEqual([]);
 expect(analyze({...row,...data},'increase_sales').competitive).toBeNull();
 expect(data.evidence).toContain('unavailable');
});
it('blocks different models',async()=>{
 const data=await research({...row,product:{...row.product,name:'Logitech M185'}},async()=>[sample('Logitech M190',250)]);
 expect(data.offers).toEqual([]);
});
it('converts the client margin to a selling price after fees',()=>{
 expect(priceForMargin(70,20,10)).toBe(100);
 expect(priceForMargin(70,95,10)).toBeNull();
});
it.each([401,403])('stops research on access failure %i instead of producing misleading costs',async status=>{
 const {ResearchAccessError}=await import('./research');
 await expect(research(row,async()=>{throw new ResearchAccessError(status)})).rejects.toMatchObject({status});
});
it('identifies matches without AI verification',async()=>{
 const data=await research(row,async()=>({rows:[sample('Office Table',210)],provider:'rules'}));
 expect(data.evidence).toContain('Rule-based');
 expect(data.offers).toHaveLength(1);
});
