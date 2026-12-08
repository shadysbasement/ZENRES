<script lang="ts">
	import AppShell from '$lib/components/AppShell.svelte';
	import { DEMO_OEM } from '$lib/demo/data';
	let { children, data } = $props();
</script>

<svelte:head><title>ZENRES Sample Workspace · {DEMO_OEM.name}</title></svelte:head>
<AppShell user={data.user}>
	{@render children()}
</AppShell>
