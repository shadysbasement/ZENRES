import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import FreightCorridor from './FreightCorridor.svelte';

describe('FreightLink preview before hydration', () => {
	it('explains the demo and exposes navigation and comparison controls', () => {
		const { body } = render(FreightCorridor);
		expect(body).toContain('aria-label="FreightLink interactive preview"');
		expect(body).toContain('Step 1 of 8');
		expect(body).toContain('Previous step');
		expect(body).toContain('Next step');
		expect(body).toContain('Empty return');
		expect(body).toContain('With FreightLink');
		expect(body).toContain('Live onboarding is not open yet.');
	});
});
