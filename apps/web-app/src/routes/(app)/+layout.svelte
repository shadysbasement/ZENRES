<script lang="ts">
	import AppShell from '$lib/components/AppShell.svelte';
	import { DEMO_OEM } from '$lib/demo/data';
	let { children, data } = $props();
</script>

<svelte:head><title>ZENRES Sample Workspace · {DEMO_OEM.name}</title></svelte:head>
{#if data.aspnOnly}
<main style="max-width:1100px;margin:auto;padding:clamp(16px,4vw,48px)">
	{@render children()}
</main>
{:else}
<AppShell user={data.user}>
	{@render children()}
</AppShell>
{/if}
