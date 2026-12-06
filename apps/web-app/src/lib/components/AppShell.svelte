<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import Icon from './ui/Icon.svelte';
	import Toasts from './ui/Toasts.svelte';
	import CommandPalette from './CommandPalette.svelte';
	import NotificationsDrawer from './NotificationsDrawer.svelte';
	import ThemeToggle from './ThemeToggle.svelte';
	import { NAV, ALL_NAV } from '$lib/nav';
	import { plant } from '$lib/flakt/store.svelte';
	import { ORG } from '$lib/flakt/data';
	import { theme } from '$lib/stores/theme.svelte';
	import { shiftOf, time } from '$lib/format';

	let { children }: { children: Snippet } = $props();
	let collapsed = $state(false);
	let mobileOpen = $state(false);
	let clock = $state(Date.now());

	const isActive = (href: string) => page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	const current = $derived(ALL_NAV.find((i) => isActive(i.href)));
	const shift = $derived(shiftOf(new Date(clock)));
	const badges = $derived<Record<string, { n: number; tone: string } | undefined>>({
		'/production': plant.atRisk.length ? { n: plant.atRisk.length, tone: 'warn' } : undefined,
		'/machines': plant.down.length ? { n: plant.down.length, tone: 'alert' } : undefined,
		'/stores': plant.lowStock.length ? { n: plant.lowStock.length, tone: 'warn' } : undefined,
		'/ehs': plant.openIncidents.length ? { n: plant.openIncidents.length, tone: 'muted' } : undefined
	});

	onMount(() => {
		theme.init();
		plant.init();
		collapsed = localStorage.getItem('zr-nav-collapsed') === '1';
		const t = setInterval(() => (clock = Date.now()), 15000);
		return () => clearInterval(t);
	});
	$effect(() => {
		void page.url.pathname;
		mobileOpen = false;
	});
	function toggleCollapse() {
		collapsed = !collapsed;
		localStorage.setItem('zr-nav-collapsed', collapsed ? '1' : '0');
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			plant.paletteOpen = !plant.paletteOpen;
		}
	}}
/>

<div class="shell" class:collapsed>
	<a class="skip" href="#main">Skip to content</a>
	<aside class="side" class:open={mobileOpen} aria-label="Workspace navigation">
		<div class="brand">
			<a href="/dashboard" class="mark" aria-label="ZENRES — Command Center">
				<svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true"><rect width="64" height="64" rx="14" fill="var(--sidebar-active)" /><polygon points="13,13 42.4,13 13,42.4" fill="#ffffff" /><polygon points="51,21.6 51,51 21.6,51" fill="#ffffff" opacity=".55" /></svg>
				<span class="word"><strong>ZENRES</strong><small>Plant OS</small></span>
			</a>
			<button class="collapse" onclick={toggleCollapse} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} title={collapsed ? 'Expand' : 'Collapse'}>
				<Icon name="chevron" size={14} class={collapsed ? '' : 'flip'} />
			</button>
		</div>

		<div class="tenant">
			<span class="tenant-badge">FG</span>
			<span class="tenant-text"><strong>{ORG.short}</strong><small>Unit 1 · Plot 87 · Greater Noida</small></span>
		</div>

		<nav>
			{#each NAV as g (g.group)}
				<p class="group">{g.group}</p>
				{#each g.items as item (item.href)}
					{@const b = badges[item.href]}
					<a href={item.href} class="item" class:active={isActive(item.href)} aria-current={isActive(item.href) ? 'page' : undefined} title={collapsed ? item.label : undefined}>
						<Icon name={item.icon} size={17} />
						<span class="nl">{item.label}</span>
						{#if b}<span class="badge {b.tone}">{b.n}</span>{/if}
					</a>
				{/each}
			{/each}
		</nav>

		<div class="side-foot">
			<div class="live"><span class="pulse"></span><span class="nl">Demo plant · live simulation</span></div>
		</div>
	</aside>
	{#if mobileOpen}<button class="scrim" aria-label="Close navigation" onclick={() => (mobileOpen = false)}></button>{/if}

	<div class="main-col">
		<header class="top">
			<button class="icon-btn burger" onclick={() => (mobileOpen = true)} aria-label="Open navigation"><Icon name="menu" size={18} /></button>
			<div class="crumbs">
				<span class="eyebrow">{ORG.short} · Unit 1</span>
				<h1>{current?.label ?? (page.url.pathname.startsWith('/passport') ? 'Product passport' : 'Workspace')}</h1>
			</div>
			<div class="shift" title="Current shift">
				<span class="clock mono">{time(clock)}</span>
				<span class="sep"></span>
				<span>{shift.label}</span>
				<span class="sep"></span>
				<span><b class="num">{plant.present}</b>/{plant.planned} on floor</span>
			</div>
			<div class="tools">
				<button class="search" onclick={() => (plant.paletteOpen = true)} aria-label="Search the workspace">
					<Icon name="search" size={15} /><span>Search orders, machines, zones…</span><kbd>⌘K</kbd>
				</button>
				<ThemeToggle />
				<button class="icon-btn bell" onclick={() => (plant.bellOpen = true)} aria-label="Notifications, {plant.unread} unread">
					<Icon name="bell" size={18} />{#if plant.unread}<span class="ndot">{plant.unread}</span>{/if}
				</button>
				<a class="me" href="/settings" aria-label="Your account and settings">
					<span class="avatar">OP</span>
				</a>
			</div>
		</header>
		<main id="main" tabindex="-1">{@render children()}</main>
		<footer class="foot">
			<span>ZENRES Plant OS · pilot workspace for {ORG.name}</span>
			<span class="fine">Plant geometry from the Plot 87 plaque · orders, readings and people are sample data</span>
		</footer>
	</div>
</div>

<CommandPalette />
<NotificationsDrawer />
<Toasts />

<style>
	.shell {
		--side-w: 248px;
		display: grid;
		grid-template-columns: var(--side-w) minmax(0, 1fr);
		min-height: 100dvh;
		transition: grid-template-columns 300ms var(--ease-expo);
	}
	.shell.collapsed {
		--side-w: 72px;
	}
	.skip {
		position: fixed;
		top: -60px;
		left: 12px;
		z-index: 999;
		background: var(--surface);
		padding: 10px 16px;
		border-radius: 10px;
	}
	.skip:focus {
		top: 12px;
	}
	.side {
		position: sticky;
		top: 0;
		height: 100dvh;
		display: flex;
		flex-direction: column;
		background: var(--sidebar);
		color: var(--sidebar-text);
		border-right: 1px solid color-mix(in srgb, var(--sidebar-2) 80%, transparent);
		overflow: hidden;
		z-index: 60;
	}
	.brand {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 18px 14px 14px 18px;
		gap: 8px;
	}
	.mark {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}
	.mark svg {
		flex: none;
	}
	.word {
		display: flex;
		flex-direction: column;
		line-height: 1.1;
		white-space: nowrap;
	}
	.word strong {
		color: #fff;
		font-size: 16px;
		letter-spacing: -0.02em;
	}
	.word small {
		font-size: 10.5px;
		color: var(--sidebar-muted);
		letter-spacing: 0.04em;
	}
	.collapse {
		width: 26px;
		height: 26px;
		border-radius: 8px;
		display: grid;
		place-items: center;
		color: var(--sidebar-muted);
		flex: none;
	}
	.collapse:hover {
		background: var(--sidebar-2);
		color: #fff;
	}
	.collapse :global(.flip) {
		transform: rotate(180deg);
	}
	.tenant {
		margin: 4px 12px 8px;
		padding: 10px;
		display: flex;
		align-items: center;
		gap: 10px;
		border-radius: 12px;
		background: var(--sidebar-2);
		white-space: nowrap;
	}
	.tenant-badge {
		flex: none;
		width: 30px;
		height: 30px;
		border-radius: 9px;
		display: grid;
		place-items: center;
		font-size: 11px;
		font-weight: 700;
		color: #fff;
		background: linear-gradient(135deg, #2a6fe0, #0f9db3);
	}
	.tenant-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.tenant-text strong {
		color: #fff;
		font-size: 12.5px;
	}
	.tenant-text small {
		color: var(--sidebar-muted);
		font-size: 10.5px;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	nav {
		flex: 1;
		overflow-y: auto;
		padding: 4px 10px 12px;
	}
	.group {
		font-size: 10px;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--sidebar-muted);
		padding: 14px 10px 6px;
		white-space: nowrap;
	}
	.item {
		position: relative;
		display: flex;
		align-items: center;
		gap: 11px;
		height: 38px;
		padding: 0 10px;
		border-radius: 10px;
		font-size: 13px;
		font-weight: 500;
		color: var(--sidebar-text);
		white-space: nowrap;
		transition:
			background 150ms,
			color 150ms;
	}
	.item:hover {
		background: var(--sidebar-2);
		color: #fff;
	}
	.item.active {
		background: var(--sidebar-active);
		color: #fff;
		box-shadow: 0 6px 18px -8px var(--sidebar-active);
	}
	.item .nl {
		flex: 1;
	}
	.badge {
		min-width: 20px;
		height: 19px;
		padding: 0 6px;
		border-radius: 99px;
		font-size: 10.5px;
		font-weight: 700;
		display: grid;
		place-items: center;
		background: #ffffff1f;
		color: #fff;
	}
	.badge.alert {
		background: #e2475a;
	}
	.badge.warn {
		background: #d8692f;
	}
	.side-foot {
		padding: 12px 18px 16px;
		border-top: 1px solid var(--sidebar-2);
	}
	.live {
		display: flex;
		align-items: center;
		gap: 9px;
		font-size: 11px;
		color: var(--sidebar-muted);
		white-space: nowrap;
	}
	.pulse {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #3fd096;
		box-shadow: 0 0 0 0 #3fd09680;
		animation: pulse 2s infinite;
		flex: none;
	}
	@keyframes pulse {
		70% {
			box-shadow: 0 0 0 7px #3fd09600;
		}
		100% {
			box-shadow: 0 0 0 0 #3fd09600;
		}
	}
	.collapsed .word,
	.collapsed .tenant-text,
	.collapsed .nl,
	.collapsed .group,
	.collapsed .badge {
		display: none;
	}
	.collapsed .brand {
		flex-direction: column;
		padding: 16px 0 10px;
	}
	.collapsed .tenant {
		justify-content: center;
		padding: 8px 0;
	}
	.collapsed .item {
		justify-content: center;
		padding: 0;
	}
	.collapsed .group:not(:first-child) {
		display: block;
		height: 1px;
		padding: 0;
		margin: 10px 8px;
		background: var(--sidebar-2);
		font-size: 0;
	}
	.collapsed .side-foot {
		display: flex;
		justify-content: center;
		padding-inline: 0;
	}

	.main-col {
		min-width: 0;
		display: flex;
		flex-direction: column;
		background:
			radial-gradient(900px 420px at 85% -120px, var(--bg-glow-1), transparent 70%),
			radial-gradient(700px 380px at 10% -160px, var(--bg-glow-2), transparent 70%),
			var(--bg);
	}
	.top {
		position: sticky;
		top: 0;
		z-index: 50;
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 12px clamp(16px, 2.4vw, 32px);
		background: color-mix(in srgb, var(--bg) 78%, transparent);
		backdrop-filter: blur(14px) saturate(1.3);
		border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
	}
	.burger {
		display: none;
	}
	.crumbs {
		min-width: 0;
	}
	.crumbs h1 {
		font-size: 19px;
		font-weight: 650;
		letter-spacing: -0.025em;
		white-space: nowrap;
	}
	.shift {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-left: auto;
		padding: 0 12px;
		height: 34px;
		border-radius: 10px;
		background: var(--surface);
		border: 1px solid var(--border);
		font-size: 12px;
		color: var(--muted);
		white-space: nowrap;
	}
	.shift b {
		color: var(--text);
	}
	.clock {
		color: var(--text);
		font-weight: 600;
	}
	.sep {
		width: 1px;
		height: 14px;
		background: var(--border-strong);
	}
	.tools {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.search {
		display: flex;
		align-items: center;
		gap: 8px;
		height: 34px;
		padding: 0 8px 0 11px;
		width: 290px;
		border-radius: 10px;
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--faint);
		font-size: 12.5px;
	}
	.search span {
		flex: 1;
		text-align: left;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.search:hover {
		border-color: var(--border-strong);
	}
	.bell {
		position: relative;
	}
	.ndot {
		position: absolute;
		top: 2px;
		right: 1px;
		min-width: 16px;
		height: 16px;
		border-radius: 99px;
		padding: 0 4px;
		background: var(--alert);
		color: #fff;
		font-size: 9.5px;
		font-weight: 700;
		display: grid;
		place-items: center;
		border: 2px solid var(--bg);
	}
	.avatar {
		width: 34px;
		height: 34px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font-size: 11.5px;
		font-weight: 700;
		color: #fff;
		background: linear-gradient(135deg, #2a6fe0, #6d55c9);
	}
	main {
		flex: 1;
		padding: 22px clamp(16px, 2.4vw, 32px) 32px;
		outline: none;
		max-width: 1720px;
		width: 100%;
		margin: 0 auto;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
		padding: 14px clamp(16px, 2.4vw, 32px) 20px;
		font-size: 11.5px;
		color: var(--faint);
	}
	.scrim {
		position: fixed;
		inset: 0;
		background: var(--scrim);
		z-index: 55;
	}
	@media (max-width: 1400px) {
		.shift span:not(.clock):not(.sep):last-child,
		.shift .sep:nth-of-type(2) {
			display: none;
		}
		.search {
			width: 220px;
		}
	}
	@media (max-width: 1100px) {
		.shift {
			display: none;
		}
		.tools {
			margin-left: auto;
		}
	}
	@media (max-width: 860px) {
		.shell,
		.shell.collapsed {
			grid-template-columns: 1fr;
		}
		.side {
			position: fixed;
			left: 0;
			top: 0;
			width: 264px;
			transform: translateX(-100%);
			transition: transform 300ms var(--ease-expo);
		}
		.side.open {
			transform: none;
		}
		.collapsed .side .word,
		.collapsed .side .tenant-text,
		.collapsed .side .nl,
		.collapsed .side .group,
		.collapsed .side .badge {
			display: revert;
		}
		.collapse {
			display: none;
		}
		.burger {
			display: inline-grid;
		}
		.crumbs .eyebrow {
			display: none;
		}
		.search {
			width: 34px;
			padding: 0;
			justify-content: center;
		}
		.search span,
		.search kbd {
			display: none;
		}
	}
</style>
