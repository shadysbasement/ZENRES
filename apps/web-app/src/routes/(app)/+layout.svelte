<script lang="ts">
	import AppShell from '$lib/components/AppShell.svelte';
	let { children, data } = $props();
</script>

<svelte:head><title>ZENRES Plant OS · FläktGroup India, Greater Noida</title></svelte:head>
<AppShell user={data.user}>
	{@render children()}
</AppShell>
