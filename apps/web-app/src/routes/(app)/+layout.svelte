<script lang="ts">
	import AppShell from '$lib/components/AppShell.svelte';
	let { children } = $props();
</script>

<svelte:head><title>ZENRES Plant OS · FläktGroup India, Greater Noida</title></svelte:head>
<AppShell>
	{@render children()}
</AppShell>
