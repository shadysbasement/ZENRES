import nodeAdapter from '@sveltejs/adapter-node';
import vercelAdapter from '@sveltejs/adapter-vercel';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: process.env.VERCEL ? vercelAdapter() : nodeAdapter({ out: 'build' }),
		alias: {
			$design: '../../packages/design/src'
		},
		// Inline scripts are hashed by SvelteKit; everything else is same-origin except Razorpay Checkout (membership payments).
		csp: {
			mode: 'hash',
			directives: {
				'default-src': ['self'],
				'script-src': ['self', 'wasm-unsafe-eval', 'https://checkout.razorpay.com'],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'blob:', 'https://cdn.razorpay.com'],
				'worker-src': ['self', 'blob:'],
				'font-src': ['self', 'data:'],
				'connect-src': ['self', 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'],
				'frame-src': ['https://api.razorpay.com', 'https://checkout.razorpay.com'],
				'frame-ancestors': ['none'],
				'form-action': ['self', 'https://accounts.google.com', 'https://appleid.apple.com'],
				'base-uri': ['self'],
				'object-src': ['none']
			}
		}
	}
};

export default config;
