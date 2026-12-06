<script lang="ts">
	import { fly } from 'svelte/transition';
	import { plant } from '$lib/flakt/store.svelte';
	import { theme } from '$lib/stores/theme.svelte';
</script>

<div class="toasts" aria-live="polite">
	{#each plant.toasts as t (t.id)}
		<div class="toast {t.tone}" transition:fly={{ y: 14, duration: theme.motion ? 280 : 0 }}><span class="dot"></span>{t.text}</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		right: 22px;
		bottom: 22px;
		z-index: 500;
		display: flex;
		flex-direction: column;
		gap: 8px;
		align-items: flex-end;
		pointer-events: none;
	}
	.toast {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 11px 16px;
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--text);
		border-radius: 12px;
		font-size: 13px;
		font-weight: 500;
		box-shadow: var(--shadow-2);
		max-width: min(420px, calc(100vw - 44px));
	}
	.dot {
		color: var(--ok);
	}
	.warn .dot {
		color: var(--warn);
	}
	.err .dot {
		color: var(--alert);
	}
</style>
