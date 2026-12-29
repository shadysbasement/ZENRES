import {it,expect} from 'vitest';
import {simulate} from './plan';
import {evaluateCostPricing} from './cost-pricing';
const result=evaluateCostPricing({cost:350,shipping:70,feePct:10,marginPct:20});
if(!result.ok || !result.result)throw Error();
const r=result.result;
it('ranks net contribution and caps spend at target margin',()=>{
	const plan=simulate(r,600,[{price:600,units:10},{price:700,units:8}]);
	expect(plan?.best).toMatchObject({price:700,net:1080,needed:3,ceiling:560});
	expect(plan?.cases[0]).toMatchObject({net:600,needed:5,ceiling:0});
});
it('does not recommend a loss or invent break-even sales',()=>{
	const plan=simulate(r,600,[{price:300,units:20},{price:600,units:0}]);
	expect(plan?.best).toBeNull();
	expect(plan?.cases[0].needed).toBeNull();
	expect(simulate(r,600,[{price:600,units:0.5}])).toBeNull();
});
