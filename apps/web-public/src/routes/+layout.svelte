<script lang="ts">
	import '$design/styles/fonts.css';
	import '$design/styles/tokens.css';
	import '@fontsource-variable/manrope';
	import '@fontsource/michroma/400.css';
	import '../app.css';
	import { onMount } from 'svelte';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Cursor from '$design/components/Cursor.svelte';
	import { initSmoothScroll } from '$design/motion';
	import { ui } from '$lib/stores/ui.svelte';

	let { children } = $props();

	onMount(() => {
		// Restore the visitor's Domestic/International choice (or ?mode=) on whichever page they land on.
		ui.initMode(new URLSearchParams(location.search));
		let cleanup: (() => void) | undefined;
		initSmoothScroll().then((c) => (cleanup = c));
		return () => cleanup?.();
	});

	onNavigate((navigation) => {
		if (document.visibilityState === 'hidden' || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !document.startViewTransition || navigation.from?.url.pathname === navigation.to?.url.pathname) return;
		return new Promise((resolve) => {
			const vt = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
				window.scrollTo(0, 0);
			});
			// A transition can be skipped (tab hidden, rapid navigation); that's not an error.
			vt.finished.catch(() => {});
			vt.ready.catch(() => {});
		});
	});
</script>

{#if !page.data?.vault}<Cursor />{/if}
{@render children()}
