<script lang="ts">
	import Icon from './ui/Icon.svelte';
	import { theme, type ThemePref } from '$lib/stores/theme.svelte';
	let { full = false }: { full?: boolean } = $props();
	const opts: { id: ThemePref; icon: string; label: string }[] = [
		{ id: 'light', icon: 'sun', label: 'Light' },
		{ id: 'dark', icon: 'moon', label: 'Dark' },
		{ id: 'system', icon: 'monitor', label: 'System' }
	];
</script>

{#if full}
	<div class="tabs" role="group" aria-label="Theme">
		{#each opts as o (o.id)}
			<button aria-pressed={theme.pref === o.id} onclick={() => theme.set(o.id)}><Icon name={o.icon} size={14} /> {o.label}</button>
		{/each}
	</div>
{:else}
	<button class="icon-btn toggle" onclick={() => theme.toggle()} aria-label={theme.dark ? 'Switch to light theme' : 'Switch to dark theme'} title={theme.dark ? 'Light theme' : 'Dark theme'}>
		<span class="sw" class:dark={theme.dark}><Icon name="sun" size={18} /><Icon name="moon" size={18} /></span>
	</button>
{/if}

<style>
	.tabs button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.toggle {
		overflow: hidden;
	}
	.sw {
		display: flex;
		flex-direction: column;
		gap: 16px;
		transform: translateY(17px);
		transition: transform 420ms var(--ease-expo);
	}
	.sw.dark {
		transform: translateY(-17px);
	}
</style>
