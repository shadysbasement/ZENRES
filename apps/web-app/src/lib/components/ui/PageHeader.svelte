<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, sub, children }: { title: string; sub?: string; children?: Snippet } = $props();
</script>

<div class="ph">
	<div class="t">
		<h2>{title}</h2>
		{#if sub}<p>{sub}</p>{/if}
	</div>
	{#if children}<div class="actions">{@render children()}</div>{/if}
</div>

<style>
	.ph {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 18px;
		flex-wrap: wrap;
	}
	h2 {
		font-size: 22px;
		font-weight: 650;
		letter-spacing: -0.03em;
	}
	p {
		margin-top: 4px;
		font-size: 13px;
		color: var(--muted);
		max-width: 80ch;
	}
	.actions {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
	}
</style>
