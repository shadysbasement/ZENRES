<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Brand from '$lib/components/Brand.svelte';
	import { magnetic, scrollToTarget, lockScroll } from '$design/motion';
	import { NAV_LINKS } from '$lib/content';
	import { ui } from '$lib/stores/ui.svelte';

	/** The first nav item names the product for the visitor's market. */
	const label = (l: string) => (l === 'Export OS' && ui.mode === 'domestic' ? 'Manufacturing OS' : l);

	let scrolled = $state(false);
	let progress = $state(0);
	let hidden = $state(false);
	let navEl = $state<HTMLElement>();
	let linkEls: HTMLAnchorElement[] = [];
	let hoveredIdx = $state<number | null>(null);
	const activeIdx = $derived(NAV_LINKS.findIndex((l) => l.href === page.url.pathname));
	const targetIdx = $derived(hoveredIdx ?? (activeIdx >= 0 ? activeIdx : null));
	let pillLeft = $state(0);
	let pillWidth = $state(0);
	let pillGlide = $state(false);
	const pillVisible = $derived(targetIdx !== null && pillWidth > 0);

	function measurePill(idx: number | null) {
		if (idx === null) {
			pillGlide = false;
			return;
		}
		const el = linkEls[idx];
		if (!el) return;
		pillLeft = el.offsetLeft;
		pillWidth = el.offsetWidth;
		if (!pillGlide) {
			requestAnimationFrame(() => {
				if (targetIdx !== null) pillGlide = true;
			});
		}
	}

	$effect(() => {
		measurePill(targetIdx);
	});

	onMount(() => {
		let last = window.scrollY;
		const onScroll = () => {
			const y = window.scrollY;
			scrolled = y > 24;
			const max = document.documentElement.scrollHeight - window.innerHeight;
			progress = max > 0 ? Math.min(1, y / max) : 0;
			hidden = y > 320 && y > last && !ui.menuOpen;
			last = y;
		};
		const onMeasure = () => measurePill(targetIdx);
		const ro = navEl ? new ResizeObserver(onMeasure) : null;
		if (navEl && ro) ro.observe(navEl);
		document.fonts?.ready.then(onMeasure);
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onMeasure, { passive: true });
		return () => {
			ro?.disconnect();
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('resize', onMeasure);
		};
	});

	function handleLink(e: MouseEvent, href: string) {
		ui.menuOpen = false;
		lockScroll(false);
		const [path, hash] = href.split('#');
		if (hash && (path === '' || path === '/') && page.url.pathname === '/') {
			e.preventDefault();
			scrollToTarget(`#${hash}`);
			history.replaceState(history.state, '', `#${hash}`);
		}
	}

	function toggleMenu() {
		ui.menuOpen = !ui.menuOpen;
		lockScroll(ui.menuOpen);
	}
</script>

<header class="nav" class:scrolled class:hidden class:open={ui.menuOpen}>
	<span class="progress" aria-hidden="true" style="transform:scaleX({progress})"></span>
	<div class="container-wide inner">
		<a href="/" class="brand" aria-label="ZENRES home" onclick={() => { ui.menuOpen = false; lockScroll(false); }}>
			<Brand size={24} inverse={ui.menuOpen} />
		</a>

		<nav class="links" aria-label="Primary" bind:this={navEl} onpointerleave={() => (hoveredIdx = null)}>
			<span class="nav-pill" class:visible={pillVisible} class:glide={pillGlide} style="transform:translate3d({pillLeft}px,0,0);width:{pillWidth}px" aria-hidden="true"></span>
			{#each NAV_LINKS as link, i (link.href)}
				<a
					href={link.href}
					bind:this={linkEls[i]}
					onpointerenter={() => (hoveredIdx = i)}
					onfocus={() => (hoveredIdx = i)}
					onblur={() => (hoveredIdx = null)}
					onclick={(e) => handleLink(e, link.href)}
					class:active={page.url.pathname === link.href}
					class:lit={targetIdx === i}
				>
					<span class="lbl">
						<span class="lbl-main">{label(link.label)}</span>
						<span class="lbl-roll" aria-hidden="true">{label(link.label)}</span>
					</span>
				</a>
			{/each}
		</nav>

		<div class="actions">
			<div class="mode-switch" role="group" aria-label="Workspace mode">
				<button type="button" class:active={ui.mode === 'domestic'} aria-pressed={ui.mode === 'domestic'} onclick={() => ui.setMode('domestic')}>Domestic</button>
				<button type="button" class:active={ui.mode === 'international'} aria-pressed={ui.mode === 'international'} onclick={() => ui.setMode('international')}>International</button>
			</div>
			<a href="/login" class="signin link-u">Sign In</a>
			<span use:magnetic={0.22}>
				<a href="/signup?mode={ui.mode}" class="btn btn-primary btn-sm">Start Free Workspace <span class="arrow">→</span></a>
			</span>
			<button class="burger" aria-label={ui.menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={ui.menuOpen} onclick={toggleMenu}>
				<span></span><span></span>
			</button>
		</div>
	</div>
</header>

<div class="sheet" class:open={ui.menuOpen} aria-hidden={!ui.menuOpen}>
	<div class="container sheet-inner">
		<span class="eyebrow">Menu</span>
		<nav aria-label="Mobile">
			{#each NAV_LINKS as link, i (link.href)}
				<a href={link.href} style="--i:{i}" onclick={(e) => handleLink(e, link.href)} tabindex={ui.menuOpen ? 0 : -1}>
					<span class="mono">0{i + 1}</span>{label(link.label)}
				</a>
			{/each}
		</nav>
		<div class="sheet-mode" role="group" aria-label="Workspace mode">
			<button type="button" class:active={ui.mode === 'domestic'} aria-pressed={ui.mode === 'domestic'} tabindex={ui.menuOpen ? 0 : -1} onclick={() => ui.setMode('domestic')}>Domestic</button>
			<button type="button" class:active={ui.mode === 'international'} aria-pressed={ui.mode === 'international'} tabindex={ui.menuOpen ? 0 : -1} onclick={() => ui.setMode('international')}>International</button>
		</div>
		<div class="sheet-actions">
			<a href="/login" class="btn btn-lg" tabindex={ui.menuOpen ? 0 : -1} onclick={() => { ui.menuOpen = false; lockScroll(false); }}>Sign In</a>
			<a href="/signup?mode={ui.mode}" class="btn btn-primary btn-lg" tabindex={ui.menuOpen ? 0 : -1} onclick={() => { ui.menuOpen = false; lockScroll(false); }}>Start Free Workspace</a>
		</div>
	</div>
</div>

<style>
	.nav {
		position: fixed;
		inset: 0 0 auto 0;
		z-index: 100;
		height: 68px;
		transition:
			transform 600ms var(--ease-expo),
			background 300ms var(--ease-out),
			border-color 300ms var(--ease-out);
		border-bottom: 1px solid transparent;
	}
	.nav.scrolled {
		background: color-mix(in srgb, var(--surface-canvas) 82%, transparent);
		backdrop-filter: saturate(1.4) blur(14px);
		-webkit-backdrop-filter: saturate(1.4) blur(14px);
		border-bottom-color: var(--border-hairline);
	}
	.nav.hidden {
		transform: translateY(-100%);
	}
	.nav.open {
		background: transparent;
		border-bottom-color: transparent;
		backdrop-filter: none;
	}
	.inner {
		height: 100%;
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 20px;
	}
	.links {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 4px;
		justify-self: center;
		border-radius: 999px;
	}
	.nav-pill {
		position: absolute;
		top: 4px;
		bottom: 4px;
		left: 0;
		border-radius: 999px;
		background: #ffffff;
		border: 1px solid var(--border-hairline);
		box-shadow: 0 2px 10px -4px rgba(17, 17, 17, 0.14);
		opacity: 0;
		pointer-events: none;
		will-change: transform, width, opacity;
		transition: opacity 200ms var(--ease-out);
	}
	.nav-pill.glide {
		transition:
			transform 380ms var(--ease-expo),
			width 380ms var(--ease-expo),
			opacity 200ms var(--ease-out);
	}
	.nav-pill.visible {
		opacity: 1;
	}
	.links a {
		position: relative;
		z-index: 1;
		padding: 7px 13px;
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--ink-secondary);
		border-radius: 999px;
		transition: color 240ms var(--ease-out);
	}
	.links a.lit,
	.links a.active {
		color: var(--ink-primary);
	}
	.links a::after {
		content: '';
		position: absolute;
		left: 50%;
		bottom: 3px;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: var(--ink-primary);
		transform: translateX(-50%) scale(0);
		opacity: 0;
		transition: transform 320ms var(--ease-expo), opacity 220ms var(--ease-out);
	}
	.links a.active::after {
		transform: translateX(-50%) scale(1);
		opacity: 1;
	}
	.lbl {
		position: relative;
		display: inline-grid;
		overflow: hidden;
		line-height: 1.35;
	}
	.lbl-main,
	.lbl-roll {
		grid-area: 1 / 1;
		display: block;
		transition: transform 380ms var(--ease-expo), opacity 280ms var(--ease-out);
	}
	.lbl-roll {
		transform: translate3d(0, 110%, 0);
		opacity: 0;
		color: var(--ink-primary);
	}
	.links a:hover .lbl-main,
	.links a:focus-visible .lbl-main {
		transform: translate3d(0, -110%, 0);
		opacity: 0;
	}
	.links a:hover .lbl-roll,
	.links a:focus-visible .lbl-roll {
		transform: translate3d(0, 0, 0);
		opacity: 1;
	}
	@media (prefers-reduced-motion: reduce) {
		.nav-pill,
		.links a::after,
		.lbl-main,
		.lbl-roll {
			transition: none;
		}
	}
	.actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 14px;
	}
	.mode-switch {
		display: inline-flex;
		padding: 3px;
		border-radius: 999px;
		background: var(--surface-subtle);
		border: 1px solid var(--border-hairline);
	}
	.mode-switch button {
		height: 26px;
		padding: 0 10px;
		border-radius: 999px;
		font-size: 11.5px;
		font-weight: 600;
		color: var(--ink-muted);
		transition: background 200ms var(--ease-out), color 200ms var(--ease-out);
	}
	.mode-switch button.active {
		background: #111111;
		color: #f5f5f6;
	}
	.sheet-mode {
		display: inline-flex;
		align-self: flex-start;
		padding: 4px;
		border-radius: 999px;
		background: #18191c;
		border: 1px solid var(--obsidian-line);
	}
	.sheet-mode button {
		height: 34px;
		padding: 0 16px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 600;
		color: #8a8f98;
		transition: background 200ms var(--ease-out), color 200ms var(--ease-out);
	}
	.sheet-mode button.active {
		background: #f5f5f6;
		color: #111111;
	}
	.signin {
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--ink-primary);
	}
	.burger {
		display: none;
		width: 40px;
		height: 40px;
		position: relative;
		border-radius: var(--radius-sm);
	}
	.burger span {
		position: absolute;
		left: 11px;
		right: 11px;
		height: 1.5px;
		background: currentColor;
		transition: transform 500ms var(--ease-expo), top 500ms var(--ease-expo);
	}
	.burger span:first-child {
		top: 16px;
	}
	.burger span:last-child {
		top: 23px;
	}
	.open .burger {
		color: var(--ink-inverse);
	}
	.open .burger span:first-child {
		top: 19.5px;
		transform: rotate(45deg);
	}
	.open .burger span:last-child {
		top: 19.5px;
		transform: rotate(-45deg);
	}

	.sheet {
		position: fixed;
		inset: 0;
		z-index: 90;
		background: var(--obsidian);
		color: var(--ink-inverse);
		clip-path: inset(0 0 100% 0);
		transition: clip-path 900ms var(--ease-expo);
		pointer-events: none;
	}
	.sheet.open {
		clip-path: inset(0 0 0 0);
		pointer-events: auto;
	}
	.sheet-inner {
		height: 100%;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 28px;
		padding-top: 80px;
	}
	.sheet .eyebrow {
		color: var(--vault-dim);
	}
	.sheet nav {
		display: flex;
		flex-direction: column;
	}
	.sheet nav a {
		display: flex;
		align-items: baseline;
		gap: 16px;
		padding: 10px 0;
		font-size: clamp(2.25rem, 9vw, 4rem);
		font-weight: 500;
		letter-spacing: -0.03em;
		line-height: 1.05;
		border-bottom: 1px solid var(--obsidian-line);
		opacity: 0;
		transform: translateY(30px);
		transition: opacity 700ms var(--ease-expo), transform 900ms var(--ease-expo);
		transition-delay: calc(var(--i) * 60ms + 200ms);
	}
	.sheet nav a .mono {
		font-size: 12px;
		color: var(--vault-phosphor);
		letter-spacing: 0.06em;
	}
	.sheet.open nav a {
		opacity: 1;
		transform: none;
	}
	.sheet-actions {
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
	}
	.sheet-actions .btn:not(.btn-primary) {
		--btn-bg: transparent;
		--btn-fg: var(--ink-inverse);
		--btn-bd: var(--obsidian-line);
	}

	@media (max-width: 1160px) {
		.links a {
			padding: 8px 9px;
			font-size: 13px;
		}
		.actions {
			gap: 10px;
		}
	}
	@media (max-width: 980px) {
		.mode-switch,
		.links,
		.signin,
		.actions > span {
			display: none;
		}
		.burger {
			display: block;
		}
		.inner {
			grid-template-columns: 1fr auto;
		}
	}
	@media (min-width: 981px) {
		.sheet {
			display: none;
		}
	}
	.progress {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		height: 2px;
		background: #111111;
		transform-origin: left;
		opacity: 0;
		transition: opacity 400ms var(--ease-out);
		pointer-events: none;
	}
	.scrolled .progress {
		opacity: 1;
	}
</style>
