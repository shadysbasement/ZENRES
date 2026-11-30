<script lang="ts">
	/**
	 * Export-floor preloader. Two conveyor belts carry the halves of the ZENRES mark in from opposite
	 * corners, a gantry lifts them into place, a laser makes the one clean diagonal cut, and the
	 * wordmark arrives crate by crate. Exits with a diagonal wipe parallel to the cut.
	 * Shown once per tab session; skipped entirely for reduced-motion users.
	 */
	import { onMount } from 'svelte';

	interface Props {
		ondone?: () => void;
		sessionKey?: string;
	}
	let { ondone, sessionKey = 'zr-floor-loaded' }: Props = $props();

	const TOTAL = 3800; // ms until the wipe starts (holds the finished lockup ~0.5 s)
	const WIPE = 800;
	let phase = $state<'idle' | 'run' | 'out' | 'gone'>('idle');
	let pct = $state(0);
	let viewBox = $state('0 0 1600 900');

	const LETTERS = 'ZENRES'.split('');
	const ROLLERS_TOP = Array.from({ length: 10 }, (_, i) => -40 + i * 76);
	const ROLLERS_BOT = Array.from({ length: 10 }, (_, i) => 930 + i * 76);
	const SPARKS = Array.from({ length: 14 }, (_, i) => {
		const a = (i / 14) * Math.PI * 2 + 0.3;
		const d = 70 + ((i * 37) % 60);
		return { x: Math.cos(a) * d, y: Math.sin(a) * d, delay: (i % 5) * 18 };
	});

	onMount(() => {
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce || (sessionKey && sessionStorage.getItem(sessionKey) === '1')) {
			phase = 'gone';
			ondone?.();
			return;
		}
		const portrait = window.innerWidth / window.innerHeight < 0.9;
		viewBox = portrait ? '270 110 1060 680' : '0 0 1600 900';
		document.documentElement.style.overflow = 'hidden';

		const timers: ReturnType<typeof setTimeout>[] = [];
		let raf = 0;
		let start = 0;
		const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
		const fontReady = fonts ? Promise.race([fonts.load('400 92px Michroma'), new Promise((r) => setTimeout(r, 700))]) : Promise.resolve();

		fontReady.then(() => {
			phase = 'run';
			start = performance.now();
			const tick = (now: number) => {
				const t = Math.min(1, (now - start) / (TOTAL - 250));
				pct = Math.round((1 - Math.pow(1 - t, 2.2)) * 100);
				if (t < 1) raf = requestAnimationFrame(tick);
			};
			raf = requestAnimationFrame(tick);
			// Timers (not rAF) drive the hand-off so a background tab still finishes.
			timers.push(
				setTimeout(() => {
					pct = 100;
					phase = 'out';
					if (sessionKey) sessionStorage.setItem(sessionKey, '1');
					document.documentElement.style.overflow = '';
				}, TOTAL),
				setTimeout(() => ondone?.(), TOTAL + 120),
				setTimeout(() => (phase = 'gone'), TOTAL + WIPE + 60)
			);
		});

		return () => {
			cancelAnimationFrame(raf);
			timers.forEach(clearTimeout);
			document.documentElement.style.overflow = '';
		};
	});
</script>

{#if phase !== 'gone'}
	<div class="floor" class:run={phase === 'run' || phase === 'out'} class:out={phase === 'out'} role="progressbar" aria-label="Loading ZENRES" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
		<div class="meta top">
			<span><b class="mk">ZENRES</b> — export operating system</span>
			<span class="right">Loading the floor</span>
		</div>

		<svg class="stage" {viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
			<defs>
				<filter id="pl-glow" x="-50%" y="-50%" width="200%" height="200%">
					<feGaussianBlur stdDeviation="6" result="b" />
					<feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
				</filter>
			</defs>

			<!-- upper belt: runs left → right -->
			<g class="belt belt-top">
				<rect x="-60" y="300" width="750" height="30" rx="15" class="belt-body" />
				<line x1="-45" y1="300" x2="675" y2="300" class="belt-run" />
				{#each ROLLERS_TOP as x (x)}
					<g transform="translate({x} 315)"><circle r="11" class="roller" /><line x1="-7" y1="0" x2="7" y2="0" class="spoke" /></g>
				{/each}
				<rect x="-60" y="338" width="750" height="2" class="belt-shadow" />
			</g>
			<!-- lower belt: runs right → left -->
			<g class="belt belt-bot">
				<rect x="910" y="650" width="790" height="30" rx="15" class="belt-body" />
				<line x1="925" y1="650" x2="1685" y2="650" class="belt-run rev" />
				{#each ROLLERS_BOT as x (x)}
					<g transform="translate({x} 665)"><circle r="11" class="roller" /><line x1="-7" y1="0" x2="7" y2="0" class="spoke rev" /></g>
				{/each}
				<rect x="910" y="688" width="790" height="2" class="belt-shadow" />
			</g>

			<!-- gantry over the assembly point -->
			<g class="gantry">
				<line x1="690" y1="120" x2="690" y2="700" />
				<line x1="910" y1="120" x2="910" y2="700" />
				<line x1="670" y1="120" x2="930" y2="120" />
				<rect class="head" x="770" y="120" width="60" height="26" rx="4" />
			</g>

			<!-- the lockup: mark assembles at centre, then slides left as the wordmark arrives -->
			<g class="lockup">
				<g class="mark">
					<polygon class="t1" points="728.75,378.75 839,378.75 728.75,489" />
					<polygon class="t2" points="871,411 871,521 761,521" />
				</g>
				<line class="laser" x1="935" y1="315" x2="665" y2="585" filter="url(#pl-glow)" />
				<g class="sparks" transform="translate(800 450)">
					{#each SPARKS as s, i (i)}
						<circle r="3" style="--x:{s.x}px; --y:{s.y}px; --d:{s.delay}ms" />
					{/each}
				</g>
				<circle class="ring" cx="800" cy="450" r="90" />
				{#each LETTERS as l, i (i)}
					<g class="crate" style="--i:{i}">
						<rect x={926 + i * 101} y="398" width="86" height="104" rx="6" class="box" />
						<text x={969 + i * 101} y="486" text-anchor="middle" class="letter">{l}</text>
					</g>
				{/each}
			</g>
		</svg>

		<div class="meta bottom">
			<span class="pct">{String(pct).padStart(3, '0')}</span>
			<span class="tag">From CAD to cash. <em>Automated.</em></span>
		</div>
	</div>
{/if}

<style>
	.floor {
		position: fixed;
		inset: 0;
		z-index: 10000;
		background: #0e0e0f;
		color: #f5f5f6;
		clip-path: polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%);
	}
	.floor.out {
		animation: wipe 800ms cubic-bezier(0.65, 0, 0.35, 1) forwards;
	}
	@keyframes wipe {
		from {
			clip-path: polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%);
		}
		to {
			clip-path: polygon(200% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 200%);
		}
	}
	.stage {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	/* meta chrome */
	.meta {
		position: absolute;
		left: clamp(20px, 4vw, 56px);
		right: clamp(20px, 4vw, 56px);
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		font-family: var(--font-sans);
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: #6b6f77;
		opacity: 0;
	}
	.run .meta {
		animation: fade 500ms ease 100ms forwards;
	}
	.top {
		top: clamp(20px, 4vh, 40px);
	}
	@media (max-width: 640px) {
		.top .right {
			display: none;
		}
	}
	.mk {
		font-family: var(--font-mark);
		font-weight: 400;
		color: #f5f5f6;
		letter-spacing: 0.14em;
	}
	.bottom {
		bottom: clamp(20px, 4vh, 40px);
	}
	.pct {
		font-family: var(--font-mark);
		font-size: clamp(36px, 5vw, 64px);
		letter-spacing: 0;
		color: #f5f5f6;
		font-variant-numeric: tabular-nums;
	}
	.tag {
		text-transform: none;
		letter-spacing: -0.01em;
		font-size: 15px;
		color: #8a8f98;
		opacity: 0;
	}
	.tag em {
		font-style: normal;
		color: #f5f5f6;
	}
	.run .tag {
		animation: rise 600ms cubic-bezier(0.16, 1, 0.3, 1) 2500ms forwards;
	}

	/* belts */
	.belt-body {
		fill: #19191b;
		stroke: #2e3035;
		stroke-width: 1.5;
	}
	.belt-run {
		stroke: #4a4d54;
		stroke-width: 3;
		stroke-dasharray: 18 14;
	}
	.roller {
		fill: #0e0e0f;
		stroke: #3a3d44;
		stroke-width: 2;
	}
	.spoke {
		stroke: #6b6f77;
		stroke-width: 2;
		transform-box: fill-box;
		transform-origin: center;
	}
	.belt-shadow {
		fill: #000;
		opacity: 0.6;
	}
	.belt {
		opacity: 0;
	}
	.belt-top {
		transform: translateX(-120px);
	}
	.belt-bot {
		transform: translateX(120px);
	}
	.run .belt-top {
		animation:
			beltInL 520ms cubic-bezier(0.16, 1, 0.3, 1) forwards,
			beltOutL 520ms cubic-bezier(0.65, 0, 0.35, 1) 1750ms forwards;
	}
	.run .belt-bot {
		animation:
			beltInR 520ms cubic-bezier(0.16, 1, 0.3, 1) 60ms forwards,
			beltOutR 520ms cubic-bezier(0.65, 0, 0.35, 1) 1750ms forwards;
	}
	.run .belt-run {
		animation: run 380ms linear infinite;
	}
	.run .belt-run.rev {
		animation-direction: reverse;
	}
	.run .spoke {
		animation: spin 600ms linear infinite;
	}
	.run .spoke.rev {
		animation-direction: reverse;
	}
	@keyframes run {
		to {
			stroke-dashoffset: -32;
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes beltInL {
		to {
			opacity: 1;
			transform: none;
		}
	}
	@keyframes beltInR {
		to {
			opacity: 1;
			transform: none;
		}
	}
	@keyframes beltOutL {
		from {
			opacity: 1;
			transform: none;
		}
		to {
			opacity: 0;
			transform: translate(-260px, -40px);
		}
	}
	@keyframes beltOutR {
		from {
			opacity: 1;
			transform: none;
		}
		to {
			opacity: 0;
			transform: translate(260px, 40px);
		}
	}

	/* gantry */
	.gantry line {
		stroke: #26282c;
		stroke-width: 2;
		stroke-dasharray: 600;
		stroke-dashoffset: 600;
	}
	.gantry .head {
		fill: #2e3035;
		opacity: 0;
	}
	.run .gantry line {
		animation: draw 700ms cubic-bezier(0.65, 0, 0.35, 1) 150ms forwards, fade-out 400ms ease 1900ms forwards;
	}
	.run .gantry .head {
		animation: head 1500ms cubic-bezier(0.65, 0, 0.35, 1) 500ms forwards;
	}
	@keyframes draw {
		to {
			stroke-dashoffset: 0;
		}
	}
	@keyframes head {
		0% {
			opacity: 0;
			transform: none;
		}
		20% {
			opacity: 1;
		}
		55% {
			transform: translateY(150px);
		}
		75% {
			transform: translateY(150px);
			opacity: 1;
		}
		100% {
			transform: translateY(-20px);
			opacity: 0;
		}
	}

	/* the two halves of the mark */
	.t1 {
		fill: #f5f5f6;
		stroke: #f5f5f6;
		stroke-width: 7.5;
		stroke-linejoin: round;
		transform-box: fill-box;
		transform-origin: center;
		transform: translate(-900px, -189px) rotate(-90deg);
	}
	.t2 {
		fill: #8a8f98;
		stroke: #8a8f98;
		stroke-width: 7.5;
		stroke-linejoin: round;
		transform-box: fill-box;
		transform-origin: center;
		transform: translate(900px, 129px);
	}
	.run .t1 {
		animation: t1 1750ms cubic-bezier(0.45, 0, 0.2, 1) 200ms forwards;
	}
	.run .t2 {
		animation: t2 1750ms cubic-bezier(0.45, 0, 0.2, 1) 260ms forwards;
	}
	@keyframes t1 {
		0% {
			transform: translate(-900px, -189px) rotate(-90deg);
		}
		58% {
			transform: translate(-169px, -189px) rotate(-90deg);
		}
		68% {
			transform: translate(-150px, -230px) rotate(-90deg);
		}
		88% {
			transform: translate(4px, -6px) rotate(6deg);
		}
		100% {
			transform: translate(0, 0) rotate(0deg);
		}
	}
	@keyframes t2 {
		0% {
			transform: translate(900px, 129px);
		}
		58% {
			transform: translate(169px, 129px);
		}
		68% {
			transform: translate(150px, 60px);
		}
		88% {
			transform: translate(-4px, 6px);
		}
		100% {
			transform: translate(0, 0);
		}
	}
	.mark {
		transform-box: fill-box;
		transform-origin: center;
	}
	.run .mark {
		animation: thump 420ms cubic-bezier(0.16, 1, 0.3, 1) 1960ms both;
	}
	@keyframes thump {
		0% {
			transform: scale(1);
		}
		30% {
			transform: scale(1.07);
		}
		100% {
			transform: scale(1);
		}
	}

	/* the clean cut */
	.laser {
		stroke: #ffffff;
		stroke-width: 3;
		stroke-linecap: round;
		stroke-dasharray: 382;
		stroke-dashoffset: 382;
		opacity: 0;
	}
	.run .laser {
		animation: laser 620ms cubic-bezier(0.65, 0, 0.35, 1) 1900ms forwards;
	}
	@keyframes laser {
		0% {
			opacity: 1;
			stroke-dashoffset: 382;
		}
		45% {
			opacity: 1;
			stroke-dashoffset: 0;
		}
		100% {
			opacity: 0;
			stroke-dashoffset: -382;
		}
	}
	.sparks circle {
		fill: #f5f5f6;
		opacity: 0;
	}
	.run .sparks circle {
		animation: spark 560ms cubic-bezier(0.16, 1, 0.3, 1) calc(2000ms + var(--d)) forwards;
	}
	@keyframes spark {
		0% {
			opacity: 1;
			transform: translate(0, 0) scale(1);
		}
		100% {
			opacity: 0;
			transform: translate(var(--x), var(--y)) scale(0.3);
		}
	}
	.ring {
		fill: none;
		stroke: #f5f5f6;
		stroke-width: 1.5;
		opacity: 0;
		transform-box: fill-box;
		transform-origin: center;
	}
	.run .ring {
		animation: ring 700ms cubic-bezier(0.16, 1, 0.3, 1) 1990ms forwards;
	}
	@keyframes ring {
		0% {
			opacity: 0.8;
			transform: scale(0.6);
		}
		100% {
			opacity: 0;
			transform: scale(2.2);
		}
	}

	/* lockup slide + wordmark crates */
	.run .lockup {
		animation: slide 700ms cubic-bezier(0.65, 0, 0.35, 1) 2200ms forwards;
	}
	@keyframes slide {
		to {
			transform: translateX(-371px);
		}
	}
	.crate {
		opacity: 0;
		transform: translateX(240px);
	}
	.run .crate {
		animation: crate 620ms cubic-bezier(0.16, 1, 0.3, 1) calc(2240ms + var(--i) * 70ms) forwards;
	}
	@keyframes crate {
		0% {
			opacity: 0;
			transform: translateX(240px);
		}
		40% {
			opacity: 1;
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}
	.box {
		fill: none;
		stroke: #3a3d44;
		stroke-width: 1.5;
		transform-box: fill-box;
		transform-origin: center;
	}
	.run .box {
		animation: unbox 520ms cubic-bezier(0.16, 1, 0.3, 1) calc(2600ms + var(--i) * 70ms) forwards;
	}
	@keyframes unbox {
		to {
			opacity: 0;
			transform: scale(1.35);
		}
	}
	.letter {
		font-family: var(--font-mark);
		font-size: 92px;
		fill: #f5f5f6;
	}

	@keyframes fade {
		to {
			opacity: 1;
		}
	}
	@keyframes fade-out {
		from {
			stroke-dashoffset: 0;
			opacity: 1;
		}
		to {
			stroke-dashoffset: 0;
			opacity: 0;
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
</style>
