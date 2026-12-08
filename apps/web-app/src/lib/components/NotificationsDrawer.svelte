<script lang="ts">
	import Drawer from './ui/Drawer.svelte';
	import Icon from './ui/Icon.svelte';
	import { plant } from '$lib/flakt/store.svelte';
	import { ago } from '$lib/format';
	import { goto } from '$app/navigation';

	const ICON = { info: 'bell', ok: 'check', warn: 'alert', alert: 'zap' } as const;
	function open(id: string, href?: string) {
		plant.markRead(id);
		if (href) {
			plant.bellOpen = false;
			goto(href);
		}
	}
</script>

<Drawer open={plant.bellOpen} title="Notifications" eyebrow="{plant.unread} unread" onclose={() => (plant.bellOpen = false)} width={420}>
	<div class="list">
		{#each plant.notes as n (n.id)}
			<button class="note {n.tone}" class:unread={!n.read} onclick={() => open(n.id, n.href)}>
				<span class="ic"><Icon name={ICON[n.tone]} size={15} /></span>
				<span class="body">
					<strong>{n.title}</strong>
					<span>{n.body}</span>
					<small>{ago(n.at, plant.now)}</small>
				</span>
				{#if !n.read}<span class="new" aria-label="Unread"></span>{/if}
			</button>
		{:else}
			<p class="empty">You're all caught up.</p>
		{/each}
	</div>
	{#snippet footer()}
		<button class="btn btn-sm" onclick={() => plant.markAllRead()} disabled={!plant.unread}>Mark all read</button>
	{/snippet}
</Drawer>

<style>
	.list {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.note {
		display: flex;
		gap: 12px;
		text-align: left;
		padding: 12px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--surface);
		transition: background 150ms, border-color 150ms;
	}
	.note:hover {
		background: var(--surface-2);
		border-color: var(--border-strong);
	}
	.note.unread {
		background: var(--surface-2);
	}
	.ic {
		flex: none;
		width: 30px;
		height: 30px;
		border-radius: 9px;
		display: grid;
		place-items: center;
		background: var(--accent-soft);
		color: var(--accent);
	}
	.ok .ic { background: var(--ok-soft); color: var(--ok); }
	.warn .ic { background: var(--warn-soft); color: var(--warn); }
	.alert .ic { background: var(--alert-soft); color: var(--alert); }
	.body {
		display: flex;
		flex-direction: column;
		gap: 2px;
		flex: 1;
		min-width: 0;
		font-size: 12.5px;
		color: var(--text-2);
	}
	.body strong {
		color: var(--text);
		font-size: 13px;
	}
	small {
		color: var(--faint);
		font-size: 11px;
		margin-top: 2px;
	}
	.new {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--accent);
		margin-top: 6px;
		flex: none;
	}
</style>
