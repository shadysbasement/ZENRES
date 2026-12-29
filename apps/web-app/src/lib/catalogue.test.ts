import {it,expect} from 'vitest';
import {outlook,type Product} from './catalogue';
const now=Date.parse('2026-12-25T00:00Z');
const product:Product={id:'p',revision:1,name:'test',photo:'',price:500,stock:4,minimum:2,cost:350,fee:10,margin:20,
	created:now-27*86400000,history:[{time:now,low:450,median:600,high:800}],
	sales:[{day:'2026-12-24',units:10,total:6000},{day:'2026-12-05',units:18,total:10800}]};
it('blends seven and 28 day sales when enough records exist',()=>{
	expect(outlook(product,now)).toMatchObject({demand:9,pressure:'Stockout risk',suggested:630});
});
it('protects target margin when reducing excess inventory',()=>{
	expect(outlook({...product,stock:50},now)).toMatchObject({suggested:570,pressure:'High stock'});
	expect(outlook({...product,stock:50,cost:420},now).suggested).toBe(600);
});
it('withholds cold-start forecasts and sold-out suggestions',()=>{
	expect(outlook({...product,created:now},now).demand).toBeNull();
	expect(outlook({...product,stock:0},now).suggested).toBeNull();
});
import {priorSales} from './catalogue';
it('forecasts from historical sales without overlapping the catalogue period',()=>{
	const prior=priorSales('date,units\n2026-12-19,7',now);
	expect(outlook({...product,created:now,sales:[],prior},now).demand).toBe(7);
	for(const row of ['2026-12-25,2','2026-12-20,-3','2026-12-20,2\n2026-12-20,4','2026-02-31,0'])
		expect(()=>priorSales('date,units\n'+row,now)).toThrow();
});
