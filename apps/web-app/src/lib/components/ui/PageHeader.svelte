<script lang="ts">
	import type { Snippet } from 'svelte';
	/** The large page title lives in the shell; this row carries the page's summary and actions. */
	let { title, sub, children }: { title: string; sub?: string; children?: Snippet } = $props();
</script>

<div class="ph">
	<h2 class="sr-only">{title}</h2>
	{#if sub}<p>{sub}</p>{/if}
	{#if children}<div class="actions">{@render children()}</div>{/if}
</div>

<style>
	.ph {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin: -8px 0 22px;
		flex-wrap: wrap;
	}
	p {
		font-size: 14px;
		line-height: 1.55;
		color: var(--muted);
		max-width: 78ch;
	}
	.actions {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
		margin-left: auto;
	}
</style>
