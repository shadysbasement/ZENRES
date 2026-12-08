<script lang="ts">
	import AuthProviders from '$lib/components/AuthProviders.svelte';
	import SplitText from '$design/components/SplitText.svelte';
	import { pilotHref } from '$lib/content';
</script>

<svelte:head><title>ZENRES | Create a sample workspace account</title></svelte:head>

<div class="head">
	<span class="eyebrow">Create an account</span>
	<SplitText tag="h1" class="auth-title" lines={[[{ text: 'Explore with ' }, { text: 'sample data.', serif: true }]]} />
	<p class="sub">An account opens a workspace filled with simulated sample data. Nothing is for sale yet. Want ZENRES on your own work orders? <a href={pilotHref('signup')} class="link-u text-emerald">Request a pilot conversation</a>.</p>
</div>
<AuthProviders mode="signup" />
<p class="switch">Already have an account? <a href="/login" class="link-u text-emerald">Sign in</a></p>

<style>
	.head {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-bottom: 28px;
	}
	.sub {
		font-size: var(--fs-sm);
	}
	.switch {
		margin-top: 24px;
		font-size: var(--fs-sm);
		text-align: center;
	}
</style>
