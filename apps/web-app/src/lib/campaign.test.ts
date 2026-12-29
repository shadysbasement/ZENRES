import {it,expect} from 'vitest';
import {paidOrders,status,type Campaign} from './campaign';

it('imports unique paid units at the campaign price only',()=>{
	const csv='order_id,status,amount_inr\nA,paid,20.00\na,paid,20\nB,pending,20\nC,paid,25\nD,paid,20';
	expect(paidOrders(csv,20,['D'])).toEqual({added:['A'],skipped:4});
});
it('rejects malformed batches',()=>{
	expect(()=>paidOrders('order_id,status,amount_inr\na,paid,30\ninvalid',30,[])).toThrow();
});
it('runs within schedule and honours pauses',()=>{
	const c={start:10,end:20,paused:false} as Campaign;
	expect([9,10,20].map(t=>status(c,t))).toEqual(['Scheduled','Active','Ended']);
	expect(status({...c,paused:true},15)).toBe('Paused');
});

import {purchaseHistory} from './campaign';
it('weights historical prices by retained purchases and excludes unrelated listings',()=>{
	const items=[{title:'Mouse',price:50000,retained:2},{title:'Mouse',price:60000,retained:2},
		{title:'Mouse',price:10000,retained:0},{title:'Mouse XL',price:90000,retained:10}];
	expect(purchaseHistory(' mouse ',items)).toEqual({count:4,median:55000});
	expect(purchaseHistory('Mouse',items.slice(0,1))).toBeNull();
});
