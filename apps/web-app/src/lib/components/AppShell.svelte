<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { fly } from 'svelte/transition';
	import Icon from './ui/Icon.svelte';
	import Toasts from './ui/Toasts.svelte';
	import CommandPalette from './CommandPalette.svelte';
	import NotificationsDrawer from './NotificationsDrawer.svelte';
	import { ALL_NAV } from '$lib/nav';
	import { plant } from '$lib/demo/store.svelte';
	import { DEMO_OEM, ORG, SAMPLE_SNAPSHOT, SITES } from '$lib/demo/data';
	import { theme } from '$lib/stores/theme.svelte';
	import { shiftOf, time } from '$lib/format';
	import { env } from '$env/dynamic/public';

	let { children, user }: { children: Snippet; user: App.Locals['user'] } = $props();
	const signOutURL = `${(env.PUBLIC_SITE_URL ?? 'http://localhost:5173').replace(/\/$/, '')}/api/auth/logout`;
	let mobileOpen = $state(false);
	let siteOpen = $state(false);
	let clock = $state(Date.now());

	const isActive = (href: string) => page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	const current = $derived(ALL_NAV.find((i) => isActive(i.href)));
	const title = $derived(current?.label ?? (page.url.pathname.startsWith('/passport') ? 'Passport' : 'Workspace'));
	const shift = $derived(shiftOf(new Date(clock)));
	const badges = $derived<Record<string, { n: number; tone: string } | undefined>>({
		'/production': plant.atRisk.length ? { n: plant.atRisk.length, tone: 'peach' } : undefined,
		'/machines': plant.down.length ? { n: plant.down.length, tone: 'alert' } : undefined,
		'/stores': plant.lowStock.length ? { n: plant.lowStock.length, tone: 'peach' } : undefined,
		'/ehs': plant.openIncidents.length ? { n: plant.openIncidents.length, tone: 'ink' } : undefined
	});

	onMount(() => {
		theme.init();
		plant.init();
		const t = setInterval(() => (clock = Date.now()), 15000);
		return () => clearInterval(t);
	});
	$effect(() => {
		void page.url.pathname;
		mobileOpen = false;
		siteOpen = false;
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			plant.paletteOpen = !plant.paletteOpen;
		}
		if (e.key === 'Escape') siteOpen = false;
	}}
/>
<svelte:document onclick={(e) => !(e.target as HTMLElement).closest('.site-pick') && (siteOpen = false)} />

<div class="shell">
	<a class="skip" href="#main">Skip to content</a>
	<aside class="rail" class:open={mobileOpen} aria-label="Workspace navigation">
		<a href="/dashboard" class="mark" aria-label="ZENRES — Command Center" title="ZENRES Plant OS">
			<svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true"><polygon points="8,8 44,8 8,44" fill="currentColor" /><polygon points="56,20 56,56 20,56" fill="currentColor" /></svg>
		</a>
		<nav>
			{#each ALL_NAV as item (item.href)}
				{@const b = badges[item.href]}
				<a href={item.href} class="ri" class:active={isActive(item.href)} aria-current={isActive(item.href) ? 'page' : undefined} aria-label={item.label} data-tip={item.label}>
					<Icon name={item.icon} size={19} />
					{#if b}<span class="badge {b.tone}">{b.n}</span>{/if}
				</a>
			{/each}
		</nav>
		<div class="rail-foot">
			<button class="ri" onclick={() => (plant.bellOpen = true)} aria-label="Notifications, {plant.unread} unread" data-tip="Notifications">
				<Icon name="bell" size={19} />{#if plant.unread}<span class="badge alert">{plant.unread}</span>{/if}
			</button>
			<button class="ri" onclick={() => theme.toggle()} aria-label={theme.dark ? 'Switch to light theme' : 'Switch to dark theme'} data-tip={theme.dark ? 'Light theme' : 'Dark theme'}>
				<Icon name={theme.dark ? 'sun' : 'moon'} size={19} />
			</button>
			<a href="/settings" class="avatar" aria-label="Your account and settings" data-tip="Operations desk">OP</a>
		</div>
	</aside>
	{#if mobileOpen}<button class="scrim" aria-label="Close navigation" onclick={() => (mobileOpen = false)}></button>{/if}

	<div class="main-col">
		<header class="head">
			<button class="glass-btn burger" onclick={() => (mobileOpen = true)} aria-label="Open navigation"><Icon name="menu" size={18} /></button>
			<h1 class="title display">{title}</h1>
			<div class="controls">
				{#if user}
					<div class="session" aria-label="Signed-in account"><span>Signed in as <strong>{user.fullName || user.email}</strong></span><small>{user.email}</small><a href={signOutURL}>Sign out</a></div>
				{:else}<span class="sample-label">Sample workspace</span>{/if}
				<div class="site-pick">
					<button class="gpill site" onclick={() => (siteOpen = !siteOpen)} aria-expanded={siteOpen} aria-haspopup="listbox">
						<Icon name="factory" size={17} />
						<span class="lbl"><b>Sample plant:</b> {ORG.site}, {ORG.city}</span>
						<Icon name="chevron" size={13} class="chev" />
					</button>
					{#if siteOpen}
						<div class="menu" role="listbox" aria-label="Plants" transition:fly={{ y: -6, duration: theme.motion ? 200 : 0 }}>
							{#each SITES as s (s.id)}
								<a role="option" aria-selected={s.id === 'u1'} href={s.id === 'u1' ? '/dashboard' : '/sites'} class:sel={s.id === 'u1'}>
									<span><b>{s.name}</b><small>{s.address}</small></span>
									<span class="st {s.status}">{s.status === 'live' ? 'Sample' : s.status === 'onboarding' ? 'Example' : 'Planned example'}</span>
								</a>
							{/each}
						</div>
					{/if}
				</div>
				<div class="gpill shift" title="Simulated shift and crew">
					<Icon name="clock" size={16} />
					<span><b>Demo clock</b> <b class="num">{time(clock)}</b> · Sample shift {shift.id}</span>
					<span class="crew num">{plant.present}/{plant.planned}</span>
				</div>
				<button class="glass-btn" onclick={() => (plant.paletteOpen = true)} aria-label="Search the workspace" title="Search (⌘K)"><Icon name="search" size={18} /></button>
				<a class="glass-btn" href="/settings" aria-label="Settings" title="Settings"><Icon name="settings" size={18} /></a>
			</div>
			<div class="simulation-strip" role="note">
				<strong>Simulated sample data — fictional company, not a live plant</strong>
				<span>{DEMO_OEM.name} {DEMO_OEM.suffix} · Sample snapshot: {SAMPLE_SNAPSHOT}</span>
				<small>Inspired by public industry workflows; no endorsement implied.</small>
			</div>
		</header>
		<main id="main" tabindex="-1">{@render children()}</main>
		<footer class="foot">
			<span>ZENRES Plant OS · {DEMO_OEM.name} {DEMO_OEM.suffix}</span>
			<span>All sites, geometry, orders, readings, and people are sample data</span>
		</footer>
	</div>
</div>

<CommandPalette />
<NotificationsDrawer />
<Toasts />

<style>
	.shell {
		display: grid;
		grid-template-columns: 92px minmax(0, 1fr);
		min-height: 100dvh;
	}
	.skip {
		position: fixed;
		top: -60px;
		left: 12px;
		z-index: 999;
		background: var(--surface-solid);
		padding: 10px 16px;
		border-radius: 12px;
	}
	.skip:focus {
		top: 12px;
	}
	.rail {
		position: sticky;
		top: 0;
		height: 100dvh;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 30px 0 22px;
		gap: 26px;
		z-index: 60;
	}
	.mark {
		color: var(--text);
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		transition: transform 300ms var(--ease-expo);
	}
	.mark:hover {
		transform: rotate(-8deg) scale(1.05);
	}
	nav {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 4px 0;
	}
	.ri {
		position: relative;
		width: 48px;
		height: 48px;
		display: grid;
		place-items: center;
		border-radius: 16px;
		color: var(--text);
		opacity: 0.78;
		transition:
			background 180ms,
			opacity 180ms,
			box-shadow 180ms;
	}
	.ri:hover {
		opacity: 1;
		background: var(--surface);
	}
	.ri.active {
		opacity: 1;
		background: var(--rail-active);
		color: var(--rail-active-ink);
		box-shadow: 0 10px 24px -12px rgba(13, 12, 11, 0.35);
	}
	.ri::after {
		content: attr(data-tip);
		position: absolute;
		left: calc(100% + 12px);
		top: 50%;
		transform: translate(-4px, -50%);
		padding: 6px 10px;
		border-radius: 10px;
		background: var(--ink);
		color: #f3f2ee;
		font-size: 12px;
		font-weight: 500;
		white-space: nowrap;
		opacity: 0;
		pointer-events: none;
		transition:
			opacity 140ms,
			transform 140ms;
		z-index: 100;
	}
	.ri:hover::after,
	.ri:focus-visible::after {
		opacity: 1;
		transform: translate(0, -50%);
	}
	.badge {
		position: absolute;
		top: 4px;
		right: 3px;
		min-width: 17px;
		height: 17px;
		padding: 0 4px;
		border-radius: 99px;
		font-size: 10px;
		font-weight: 700;
		display: grid;
		place-items: center;
		line-height: 1;
	}
	.badge.peach {
		background: var(--peach);
		color: var(--ink);
	}
	.badge.alert {
		background: var(--alert);
		color: #fff;
	}
	.badge.ink {
		background: var(--text);
		color: var(--bg);
	}
	.rail-foot {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
	}
	.avatar {
		position: relative;
		width: 52px;
		height: 52px;
		margin-top: 8px;
		border-radius: 16px;
		display: grid;
		place-items: center;
		font-size: 13px;
		font-weight: 650;
		color: var(--ink);
		background: linear-gradient(140deg, var(--lemon), var(--peach));
		box-shadow: 0 0 0 3px var(--surface);
	}

	.main-col {
		min-width: 0;
		display: flex;
		flex-direction: column;
		padding-right: clamp(14px, 2.4vw, 40px);
	}
	.head {
		position: relative;
		z-index: 40;
		display: flex;
		align-items: center;
		gap: 22px;
		padding: 30px 0 26px;
		flex-wrap: wrap;
	}
	.simulation-strip {
		flex: 0 0 100%;
		display: flex;
		align-items: baseline;
		gap: 8px 18px;
		flex-wrap: wrap;
		padding: 10px 14px;
		border: 1px solid var(--border-strong);
		border-radius: 10px;
		background: var(--surface-2);
		color: var(--text);
		font-size: 12px;
	}
	.simulation-strip small { color: var(--text-2); font-size: 11px; }
	.burger {
		display: none;
	}
	.title {
		font-size: clamp(38px, 4.4vw, 62px);
		white-space: nowrap;
		margin-right: auto;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.session { display: flex; flex-direction: column; gap: 2px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); font-size: 11px; line-height: 1.25; max-width: 220px; }
	.session strong, .session small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.session small { color: var(--muted); }
	.session a { color: var(--text); text-decoration: underline; text-underline-offset: 2px; }
	.sample-label { padding: 8px 11px; border: 1px solid var(--border); border-radius: 99px; font-size: 11px; color: var(--muted); white-space: nowrap; }
	.gpill {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		height: 50px;
		padding: 0 18px;
		border-radius: 18px;
		background: var(--surface);
		border: 1px solid var(--border);
		backdrop-filter: var(--blur);
		-webkit-backdrop-filter: var(--blur);
		color: var(--text);
		font-size: 13.5px;
		white-space: nowrap;
		box-shadow: var(--shadow-1);
	}
	.gpill b {
		font-weight: 600;
	}
	.site {
		transition: background 160ms;
	}
	.site:hover {
		background: var(--surface-solid);
	}
	.site :global(.chev) {
		transform: rotate(90deg);
		margin-left: 10px;
		opacity: 0.6;
	}
	.site-pick {
		position: relative;
	}
	.menu {
		position: absolute;
		top: calc(100% + 8px);
		left: 0;
		right: 0;
		min-width: 320px;
		padding: 8px;
		border-radius: 20px;
		background: var(--surface-glass);
		border: 1px solid var(--border);
		backdrop-filter: var(--blur);
		-webkit-backdrop-filter: var(--blur);
		box-shadow: var(--shadow-3);
		z-index: 80;
	}
	.menu a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 14px;
		font-size: 13px;
		color: var(--text);
	}
	.menu a:hover,
	.menu a.sel {
		background: var(--surface-3);
	}
	.menu a span:first-child {
		display: flex;
		flex-direction: column;
	}
	.menu small {
		color: var(--muted);
		font-size: 11.5px;
	}
	.menu .st {
		font-size: 11px;
		font-weight: 600;
		padding: 3px 9px;
		border-radius: 99px;
		background: var(--surface-3);
	}
	.menu .st.live {
		background: var(--lemon);
		color: var(--ink);
	}
	.crew {
		padding: 4px 9px;
		border-radius: 10px;
		background: var(--surface-3);
		font-size: 12px;
		font-weight: 600;
	}
	main {
		flex: 1;
		outline: none;
		width: 100%;
		max-width: 1680px;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
		padding: 28px 0 22px;
		font-size: 11.5px;
		color: var(--faint);
	}
	.scrim {
		position: fixed;
		inset: 0;
		background: var(--scrim);
		z-index: 55;
	}
	@media (max-height: 820px) {
		.rail {
			padding-top: 20px;
			gap: 14px;
		}
		nav {
			gap: 2px;
		}
		.ri {
			height: 42px;
			width: 44px;
		}
	}
	@media (max-width: 1280px) {
		.site .lbl {
			max-width: 220px;
			overflow: hidden;
			text-overflow: ellipsis;
		}
	}
	@media (max-width: 1050px) {
		.shift {
			display: none;
		}
	}
	@media (max-width: 860px) {
		.shell {
			grid-template-columns: 1fr;
		}
		.main-col {
			padding: 0 16px;
		}
		.rail {
			position: fixed;
			left: 0;
			top: 0;
			width: 92px;
			background: var(--surface-glass);
			backdrop-filter: var(--blur);
			-webkit-backdrop-filter: var(--blur);
			border-right: 1px solid var(--border);
			transform: translateX(-100%);
			transition: transform 300ms var(--ease-expo);
		}
		.rail.open {
			transform: none;
		}
		.burger {
			display: inline-grid;
		}
		.head {
			gap: 12px;
			padding: 18px 0;
		}
		.title {
			font-size: 34px;
		}
		.site .lbl {
			display: none;
		}
		.site :global(.chev) {
			margin-left: 0;
		}
		.controls {
			width: 100%;
		}
	}
	@media print {
		.simulation-strip { display: flex !important; border: 1px solid #444; background: #fff; color: #111; }
		.simulation-strip small { color: #333; }
	}
</style>
