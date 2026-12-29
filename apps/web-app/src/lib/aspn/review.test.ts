import { expect,it } from 'vitest';
import { addOffer, createReview, analyze, shoppingOffers } from './review';

const item=createReview({row:2,name:'Valve',image:'a.jpg',manufacturingPrice:80,profitMarginPct:20,feePct:0});
const offer={name:'Valve',source:'Amazon',price:95,url:''};
it('requires evidence before analysis',()=>{
 expect(()=>analyze(item,'increase_sales')).toThrow();
});
it('compares like products once and preserves original numbers',()=>{
 const row=addOffer(addOffer(item,offer),offer);
 expect(row.offers).toHaveLength(1);
 expect(analyze(row,'increase_sales').competitive?.median).toBe(95);
 expect(item.offers).toHaveLength(0);
});
it('preserves named shopping sources and excludes other currencies',()=>{
 expect(shoppingOffers([{name:'Valve — Amazon',currency:'INR',price:95},{name:'Valve — Other',currency:'USD',price:5}])).toMatchObject([{source:'Amazon',price:95}]);
});

import { finalFigures } from './review';
it('recalculates final profit and rejects missing prices',()=>{
 expect(finalFigures(70,100,10)).toMatchObject({margin:20,profit:20});
 expect(finalFigures(70,0,10)).toBeNull();
});

import {matchHint} from './review';
it('flags model mismatches and avoids weak automatic matches',()=>{
 expect(matchHint('Logitech M185','Logitech M190 mouse')).toBe('Check model');
 expect(matchHint('Logitech M185','Logitech M-185 wireless')).toBe('Model found');
 expect(matchHint('Red pen','Other item')).toBe('Check details');
});
