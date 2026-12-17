<script lang="ts">
	import Brand from '$lib/components/Brand.svelte';
	import SplitText from '$design/components/SplitText.svelte';

	let { children, data } = $props();

	const points = [
		['Private to your company', 'Only the people you invite can see your workspace.'],
		['Sign in your way', 'Use the account you already trust, or your work email.'],
		['Right where you left off', 'Your orders, documents and dashboards, waiting for you.']
	];
</script>

<svelte:head><meta name="robots" content="noindex, follow" /></svelte:head>

<div class="auth">
	<aside class="spec" aria-label="About ZENRES">
		<div class="glow" aria-hidden="true"></div>
		<svg class="route" viewBox="0 0 400 260" aria-hidden="true">
			<circle class="ring" cx="92" cy="182" r="46" />
			<circle class="ring r2" cx="92" cy="182" r="78" />
			<path class="arc" id="auth-arc" d="M92 182 C 150 40, 290 30, 340 92" />
			<circle class="node" cx="92" cy="182" r="6" />
			<circle class="node far" cx="340" cy="92" r="5" />
			<circle class="pulse" r="4"><animateMotion dur="4.8s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines="0.45 0 0.2 1"><mpath href="#auth-arc" /></animateMotion></circle>
		</svg>
		<a href="/" class="brand"><Brand size={24} inverse /></a>
		<div class="spec-body">
			<span class="eyebrow">Welcome to ZENRES</span>
			<SplitText tag="p" class="spec-title" lines={[[{ text: 'Your factory,' }], [{ text: 'ready for the world.', serif: true }]]} />
			<ul class="points">
				{#each points as [k, v], i (k)}
					<li style="--i:{i}">
						<span class="tick" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg></span>
						<span><strong>{k}</strong><span class="sub">{v}</span></span>
					</li>
				{/each}
			</ul>
		</div>
		<p class="spec-foot">Built for Indian manufacturers · zenres.in</p>
	</aside>
	<main class="pane">
		<div class="pane-top">
			<a href="/" class="mobile-brand"><Brand size={22} /></a>
			<a href="/" class="back link-u">← Back to ZENRES</a>
		</div>
		<div class="pane-body">{@render children()}</div>
		<p class="pane-foot">ZENRES provides reporting support, not legal or tax advice. {#if data.legalAvailable}<a href="/legal/terms">Terms</a> · <a href="/legal/privacy">Privacy</a>{/if}</p>
	</main>
</div>

<style>
	.auth {
		min-height: 100dvh;
		display: grid;
		grid-template-columns: 5fr 7fr;
	}
	.spec {
		position: sticky;
		top: 0;
		height: 100dvh;
		background: var(--obsidian);
		color: #b9c3d3;
		padding: 36px clamp(28px, 4vw, 56px);
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		overflow: hidden;
		isolation: isolate;
	}
	.glow {
		position: absolute;
		inset: -20% -30% auto auto;
		width: 80%;
		aspect-ratio: 1;
		background: radial-gradient(closest-side, rgba(155, 189, 241, 0.22), transparent);
		filter: blur(10px);
		z-index: -1;
		animation: drift 14s ease-in-out infinite alternate;
	}
	@keyframes drift {
		to {
			transform: translate(-12%, 14%) scale(1.1);
		}
	}
	.route {
		position: absolute;
		right: -6%;
		top: 9%;
		width: min(78%, 440px);
		z-index: -1;
		opacity: 0.9;
	}
	.ring {
		fill: none;
		stroke: var(--obsidian-line);
		stroke-width: 1;
		animation: breathe 5s ease-in-out infinite;
		transform-origin: 92px 182px;
	}
	.ring.r2 {
		animation-delay: 1.2s;
		opacity: 0.6;
	}
	@keyframes breathe {
		50% {
			transform: scale(1.06);
			opacity: 0.35;
		}
	}
	.arc {
		fill: none;
		stroke: var(--vault-phosphor);
		stroke-width: 1.2;
		stroke-dasharray: 3 6;
		opacity: 0.55;
		animation: dash 1.6s linear infinite;
	}
	@keyframes dash {
		to {
			stroke-dashoffset: -18;
		}
	}
	.node {
		fill: var(--vault-phosphor);
	}
	.node.far {
		fill: none;
		stroke: var(--vault-phosphor);
		stroke-width: 1.5;
	}
	.pulse {
		fill: var(--ink-inverse);
		filter: drop-shadow(0 0 6px var(--vault-phosphor));
	}
	@media (prefers-reduced-motion: reduce) {
		.glow,
		.ring,
		.arc {
			animation: none;
		}
		.pulse {
			display: none;
		}
	}
	.spec-body {
		display: flex;
		flex-direction: column;
		gap: 24px;
	}
	.spec .eyebrow {
		color: var(--vault-phosphor);
	}
	:global(.spec-title) {
		font-size: clamp(2.2rem, 3.6vw, 3.6rem);
		font-weight: 500;
		letter-spacing: -0.035em;
		line-height: 1;
		color: var(--ink-inverse);
	}
	:global(.spec-title .serif) {
		color: var(--vault-phosphor);
	}
	:global(.auth-title) {
		font-size: clamp(2rem, 3.4vw, 2.75rem);
		letter-spacing: -0.03em;
		line-height: 1.05;
	}
	.points {
		list-style: none;
		margin: 8px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 18px;
		max-width: 380px;
	}
	.points li {
		display: grid;
		grid-template-columns: 28px 1fr;
		gap: 14px;
		align-items: start;
		animation: fade 700ms var(--ease-expo) both;
		animation-delay: calc(var(--i) * 90ms + 200ms);
	}
	@keyframes fade {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
	.points strong {
		display: block;
		color: var(--ink-inverse);
		font-weight: 500;
		font-size: var(--fs-sm);
	}
	.points .sub {
		display: block;
		margin-top: 2px;
		font-size: var(--fs-xs);
		line-height: 1.5;
	}
	.tick {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: rgba(155, 189, 241, 0.12);
		border: 1px solid rgba(155, 189, 241, 0.28);
	}
	.tick svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: var(--vault-phosphor);
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.spec-foot {
		font-size: var(--fs-xs);
		color: #8f9bb0;
	}
	.pane {
		display: flex;
		flex-direction: column;
		padding: 28px clamp(20px, 5vw, 72px);
		min-height: 100dvh;
	}
	.pane-top {
		display: flex;
		justify-content: flex-end;
		align-items: center;
	}
	.mobile-brand {
		display: none;
		margin-right: auto;
	}
	.back {
		font-size: var(--fs-xs);
		color: var(--ink-muted);
	}
	.pane-body {
		flex: 1;
		display: flex;
		flex-direction: column;
		justify-content: center;
		width: 100%;
		max-width: 460px;
		margin: 40px auto;
	}
	.pane-foot {
		font-size: 11px;
		color: var(--ink-muted);
		text-align: center;
		max-width: 460px;
		margin: 0 auto;
	}
	@media (max-width: 900px) {
		.auth {
			grid-template-columns: 1fr;
		}
		.spec {
			display: none;
		}
		.mobile-brand {
			display: block;
		}
	}
</style>
