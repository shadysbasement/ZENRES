import {expect,it} from 'vitest';
import {parseIngestionCsv} from './ingestion';
import {createReview,addOffer,analyze,shoppingOffers} from './review';
import {convert,validRate} from './currency';
import {buildAnalysisCsv,buildAnalysisPdf} from './reports';
const fx={rate:80,date:'2026-12-26',fetchedAt:'2026-12-26T10:00:00Z'};
const sample=parseIngestionCsv('name,cost,margin,image,currency,price\nOffice Table,120,35,t.jpg,USD,$200\nFan,₹100,20,f.jpg,INR,125\nWrong,$20,10,w.png,,₹200\nOther,40,20,e.gif,EUR,');
it('imports mixed batches and rejects inconsistent currency within a row',()=>{
 expect(sample.products.map(p=>p.currency)).toEqual(['USD','INR']);
 expect(sample.errors).toHaveLength(2);
});
it('requires valid quotes for cross-currency conversion and preserves cents',()=>{
 expect(convert(120,'USD','INR',fx)).toBe(9600);
 expect(convert(9601,'INR','USD',fx)).toBe(120.01);
 expect(convert(100.03,'USD','INR',{...fx,rate:83.5})).toBe(8352.51);
 expect(()=>convert(99,'USD','INR')).toThrow();
 expect(validRate({...fx,rate:0})).toBe(false);
});
it('keeps INR offers while calculating a USD recommendation and labelling exports',()=>{
 const row={...createReview(sample.products[0]),market:'INR' as const,fx};
 const priced=addOffer(row,{name:'Office Table',price:12800,currency:'INR',source:'Amazon'});
 expect(priced.offers[0].price).toBe(12800);
 const a=analyze(priced,'sell_competitor');
 expect(a.recommendedPrice).toBe(160);
 expect(a.recommendedManufacturingPrice).toBe(104);
 expect(buildAnalysisCsv([a])).toContain('USD');
 expect(new TextDecoder().decode(buildAnalysisPdf([a]))).toContain('USD 160.00');
 expect(shoppingOffers([{name:'Table',price:160,currency:'USD'}],'USD')).toHaveLength(1);
});
