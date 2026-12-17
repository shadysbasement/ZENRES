<script lang="ts">
	import AuthProviders from '$lib/components/AuthProviders.svelte';
	import SplitText from '$design/components/SplitText.svelte';
	import { page } from '$app/state';
	import { SUPPORT_EMAIL } from '$lib/support/contact';
</script>

<svelte:head><title>Sign in — ZENRES</title></svelte:head>

<div class="head">
	<span class="eyebrow">Sign in</span>
	<SplitText tag="h1" class="auth-title" lines={[[{ text: 'Welcome back to ' }, { text: 'your workspace.', serif: true }]]} />
</div>
{#if page.url.searchParams.get('signed_out') === 'error'}
	<p class="signout-note" role="alert">This browser's session was cleared, but we could not confirm sign-out with the auth service. Email <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a> if you need help.</p>
{/if}
<AuthProviders mode="login" />
<p class="switch">New to ZENRES? <a href="/signup" class="link-u text-emerald">Create an account</a></p>

<style>
	.head {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-bottom: 28px;
	}
	.switch {
		margin-top: 24px;
		font-size: var(--fs-sm);
		text-align: center;
	}
	.signout-note { margin-bottom: 20px; font-size: var(--fs-sm); }
	.signout-note a { text-decoration: underline; }
</style>
