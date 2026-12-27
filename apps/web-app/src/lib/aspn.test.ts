import { expect, it } from 'vitest';
import { distance, estimate, validPrice } from './aspn';

it('requires three usable comparisons', () => {
	expect(estimate([10,20])).toBeNull();
	for (const price of [0, -1, 0.001, NaN, Infinity]) expect(validPrice(price)).toBe(false);
});
it('uses median even with an expensive outlier', () => {
	expect(estimate([200,100,9999])).toEqual({low:100, median:200, high:9999});
	expect(estimate([300,100,200,400])?.median).toBe(250);
});
it('orders photos by feature distance', () => {
	expect(distance([1,2],[1,2])).toBe(0);
	expect(distance([1,2],[2,3])).toBeLessThan(distance([1,2],[20,40]));
});
