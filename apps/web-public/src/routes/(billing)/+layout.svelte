<script lang="ts">
	import Brand from '$lib/components/Brand.svelte';
	import { APP_URL } from '$lib/auth';
	let { children, data } = $props();
</script>

<svelte:head><meta name="robots" content="noindex, nofollow" /></svelte:head>

<div class="shell">
	<header class="top">
		<a href="/" aria-label="ZENRES home"><Brand size={22} /></a>
		<nav>
			{#if data.user}
				<span class="who">{data.user.org?.name ?? data.user.fullName}</span>
				<a class="link-u" href="/account/security">Security</a>
				<a class="link-u" href="{APP_URL}/dashboard">Workspace →</a>
			{/if}
		</nav>
	</header>
	<main>{@render children()}</main>
	<footer class="foot">
		<span>Payments are processed by Razorpay (PCI-DSS Level 1). ZENRES never sees or stores your card or UPI PIN.</span>
		<a href="/pricing" class="link-u">Compare plans</a>
	</footer>
</div>

<style>
	.shell {
		min-height: 100dvh;
		display: grid;
		grid-template-rows: auto 1fr auto;
		background: var(--surface-canvas, #f5f5f6);
	}
	.top,
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 18px clamp(18px, 4vw, 48px);
	}
	.top {
		border-bottom: 1px solid var(--border-hairline, #e3e3e7);
		background: var(--surface-card);
	}
	nav {
		display: flex;
		align-items: center;
		gap: 18px;
		font-size: 13px;
	}
	.who {
		color: var(--ink-muted);
	}
	main {
		width: min(1180px, 100%);
		margin: 0 auto;
		padding: clamp(24px, 4vw, 48px) clamp(18px, 4vw, 48px);
	}
	.foot {
		font-size: 12px;
		color: var(--ink-faint);
		flex-wrap: wrap;
	}
	@media (max-width: 640px) {
		.who {
			display: none;
		}
	}
</style>
