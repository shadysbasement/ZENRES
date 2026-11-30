<script lang="ts" module>
	// Module state survives client-side navigation but resets on every full page load,
	// so the preloader plays on each visit/refresh and never again on in-app returns to "/".
	let playedThisLoad = false;
</script>

<script lang="ts">
	/**
	 * Export-floor preloader. One assembly line tells the brand story:
	 *   01 CUT     — a square plate is laser-cut along the diagonal; the strip drops away as scrap,
	 *                leaving the two triangles of the ZENRES mark.
	 *   02 FINISH  — the lower half is spray-finished in steel.
	 *   03 INSPECT — a scanner passes the part.
	 * The finished mark then lifts off the belt into the lockup as the wordmark letters drop in,
	 * and a diagonal wipe (parallel to the cut) reveals the page.
	 *
	 * Every frame is computed from one JS clock and written as SVG attributes — no CSS animation
	 * of SVG transforms — so it renders identically in Safari, Chrome and Firefox, and the exit can
	 * never start before the logo is complete. Click or press any key to skip.
	 */
	import { onMount } from 'svelte';

	interface Props {
		ondone?: () => void;
	}
	let { ondone }: Props = $props();

	// ── timeline (ms, before pacing) ─────────────────────────────────────
	const K = 0.84; // global pace
	const T = {
		intro: [0, 450],
		move1: [300, 1000],
		laserDown: [950, 1080],
		cut: [1080, 1560],
		laserUp: [1560, 1680],
		scrap: [1560, 2150],
		move2: [1650, 2250],
		spray: [2250, 2800],
		move3: [2800, 3300],
		scan: [3300, 3760],
		pass: [3640, 3820],
		out: [3820, 4250],
		lift: [3820, 4450],
		letters: [4250, 0], // + i * 70, 460 each
		tag: [4700, 5100],
		wipe: [5450, 6150]
	} as const;
	const at = (ms: number) => ms * K;
	const END = at(T.wipe[1]);

	// ── geometry (viewBox 1600 × 900) ────────────────────────────────────
	const BELT_Y = 600; // belt top surface
	const S = 1.7; // plate scale: 100 local units → 170 px
	const PLATE = 100 * S;
	const STATIONS = [
		{ x: 420, n: '01', name: 'CUT' },
		{ x: 800, n: '02', name: 'FINISH' },
		{ x: 1180, n: '03', name: 'INSPECT' }
	];
	const ROLLERS = Array.from({ length: 21 }, (_, i) => -20 + i * 82);
	const MARK_X = 408; // final lockup: mark 150 px, letters to its right
	const MARK_Y = 375;
	const MARK_S = 1.5;
	const LETTERS = 'ZENRES'.split('');
	const SPARKS = Array.from({ length: 12 }, (_, i) => ({ a: Math.PI / 2 + (i - 5.5) * 0.3, d: 40 + ((i * 23) % 50) }));
	const MIST = Array.from({ length: 26 }, (_, i) => ({ x: ((i * 37) % 100) / 100, s: ((i * 53) % 100) / 100 }));

	// ── easing helpers ───────────────────────────────────────────────────
	const clamp = (x: number) => Math.min(1, Math.max(0, x));
	const seg = (t: number, r: readonly number[]) => clamp((t - at(r[0])) / (at(r[1]) - at(r[0])));
	const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
	const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
	const outBack = (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
	const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
	const mix = (a: string, b: string, x: number) => {
		const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
		const [r1, g1, b1] = p(a);
		const [r2, g2, b2] = p(b);
		return `rgb(${Math.round(lerp(r1, r2, x))},${Math.round(lerp(g1, g2, x))},${Math.round(lerp(b1, b2, x))})`;
	};

	let t = $state(0);
	let phase = $state<'idle' | 'run' | 'gone'>(playedThisLoad ? 'gone' : 'idle');
	let viewBox = $state('0 0 1600 900');

	// ── derived frame state ─────────────────────────────────────────────
	const plateCx = $derived(
		t < at(T.move2[0])
			? lerp(-220, STATIONS[0].x, inOut(seg(t, T.move1)))
			: t < at(T.move3[0])
				? lerp(STATIONS[0].x, STATIONS[1].x, inOut(seg(t, T.move2)))
				: lerp(STATIONS[1].x, STATIONS[2].x, inOut(seg(t, T.move3)))
	);
	const cut = $derived(inOut(seg(t, T.cut)));
	const isCut = $derived(t >= at(T.cut[1]));
	const lift = $derived(inOut(seg(t, T.lift)));
	const plateX = $derived(lerp(plateCx - PLATE / 2, MARK_X, lift));
	const plateY = $derived(lerp(BELT_Y - PLATE, MARK_Y, lift) - Math.sin(lift * Math.PI) * 60);
	const plateS = $derived(lerp(S, MARK_S, lift));
	const finish = $derived(inOut(seg(t, T.spray)));
	const t2Fill = $derived(mix('#f5f5f6', '#8a8f98', finish));
	const out = $derived(inOut(seg(t, T.out)));
	const intro = $derived(outExpo(seg(t, T.intro)));
	const beltShift = $derived(plateCx); // treads and rollers move exactly with the part
	const laser = $derived(seg(t, T.laserDown) - seg(t, T.laserUp));
	const scrapP = $derived(seg(t, T.scrap));
	const scan = $derived(seg(t, T.scan));
	const pass = $derived(outBack(seg(t, T.pass)));
	const tag = $derived(outExpo(seg(t, T.tag)));
	const wipe = $derived(inOut(seg(t, T.wipe)));
	const pct = $derived(Math.round(clamp(t / at(T.wipe[0])) * 100));
	// the cutting point travels the "/" diagonal from top-right to bottom-left (plate-local coords)
	const cutPt = $derived({ x: lerp(100, 0, cut), y: lerp(0, 100, cut) });
	const letter = (i: number) => outBack(clamp((t - at(T.letters[0] + i * 70)) / at(460)));
	const k = $derived(wipe * 200);
	const clip = $derived(wipe > 0 ? `polygon(${k}% 0%, 100% 0%, 100% 100%, 0% 100%, 0% ${k}%)` : 'none');

	let raf = 0;
	let start = 0;
	let finished = false;

	function finishUp() {
		if (finished) return;
		finished = true;
		cancelAnimationFrame(raf);
		document.documentElement.style.overflow = '';
		phase = 'gone';
	}

	function skip() {
		if (phase !== 'run' || t >= at(T.wipe[0])) return;
		// jump to the finished lockup and start the wipe
		start = performance.now() - at(T.wipe[0]);
	}

	onMount(() => {
		if (playedThisLoad) {
			ondone?.();
			return;
		}
		playedThisLoad = true;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
			phase = 'gone';
			ondone?.();
			return;
		}
		viewBox = window.innerWidth / window.innerHeight < 0.9 ? '250 120 1100 700' : '0 0 1600 900';
		document.documentElement.style.overflow = 'hidden';

		let handedOff = false;
		const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
		const ready = fonts ? Promise.race([fonts.load('400 92px Michroma'), new Promise((r) => setTimeout(r, 700))]) : Promise.resolve();

		// Dev-only: /?pl=2400 freezes the timeline at 2.4 s for frame-by-frame review.
		const frozen = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('pl') ?? NaN) : NaN;

		ready.then(() => {
			if (finished) return;
			phase = 'run';
			start = performance.now();
			if (!Number.isNaN(frozen)) {
				t = frozen;
				return;
			}
			const tick = (now: number) => {
				t = now - start;
				if (!handedOff && t >= at(T.wipe[0]) + 60) {
					handedOff = true;
					ondone?.(); // hero animations begin under the wipe
				}
				if (t >= END) return finishUp();
				raf = requestAnimationFrame(tick);
			};
			raf = requestAnimationFrame(tick);
		});

		// Never trap the page: if frames are starved (background tab), bail out.
		const safety = setTimeout(() => {
			if (!Number.isNaN(frozen)) return;
			if (!handedOff) ondone?.();
			handedOff = true;
			finishUp();
		}, END + 6000);
		const onKey = () => skip();
		window.addEventListener('keydown', onKey);

		return () => {
			clearTimeout(safety);
			window.removeEventListener('keydown', onKey);
			cancelAnimationFrame(raf);
			document.documentElement.style.overflow = '';
		};
	});
</script>

{#if phase !== 'gone'}
	<div class="floor" style:clip-path={clip} style:-webkit-clip-path={clip} role="progressbar" aria-label="Loading ZENRES" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
		<button class="skip" onclick={skip} aria-label="Skip intro"></button>
		<div class="meta top" style:opacity={intro}>
			<span><b class="mk">ZENRES</b><span class="hide-sm"> — export operating system</span></span>
			<span class="hide-sm">Click to skip</span>
		</div>

		<svg class="stage" {viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
			<defs>
				<filter id="cp-glow" x="-50%" y="-50%" width="200%" height="200%">
					<feGaussianBlur stdDeviation="5" result="b" />
					<feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
				</filter>
				<linearGradient id="cp-scan" x1="0" x2="0" y1="0" y2="1">
					<stop offset="0" stop-color="#99c7f2" stop-opacity="0" />
					<stop offset="1" stop-color="#99c7f2" stop-opacity="0.55" />
				</linearGradient>
			</defs>

			<!-- the line: stations + belt -->
			<g opacity={intro * (1 - out)} transform="translate(0 {(1 - intro) * 80 + out * 90})">
				{#each STATIONS as st, i (st.n)}
					{@const drop = i === 0 ? laser * 34 : 0}
					<g transform="translate({st.x} 0)">
						<line x1="-70" y1="120" x2="-70" y2={BELT_Y - 6} class="rail" />
						<line x1="70" y1="120" x2="70" y2={BELT_Y - 6} class="rail" />
						<line x1="-90" y1="120" x2="90" y2="120" class="rail" />
						<rect x="-34" y={240 + drop} width="68" height="44" rx="6" class="head" />
						<rect x="-12" y={284 + drop} width="24" height="16" rx="3" class="nozzle" />
						<text x="0" y={BELT_Y + 92} text-anchor="middle" class="st-n">{st.n}</text>
						<text x="0" y={BELT_Y + 116} text-anchor="middle" class="st-name">{st.name}</text>
					</g>
				{/each}

				<rect x="-40" y={BELT_Y} width="1680" height="34" rx="17" class="belt" />
				<line x1="-20" y1={BELT_Y + 1} x2="1620" y2={BELT_Y + 1} class="tread" stroke-dashoffset={-beltShift} />
				{#each ROLLERS as rx (rx)}
					<g transform="translate({rx} {BELT_Y + 17}) rotate({(beltShift / 12) * (180 / Math.PI)})">
						<circle r="12" class="roller" />
						<line x1="-8" x2="8" y1="0" y2="0" class="spoke" />
					</g>
				{/each}

				<!-- 01 laser beam -->
				{#if laser > 0.02}
					<line x1={STATIONS[0].x} y1={300 + laser * 34} x2={plateX + cutPt.x * S} y2={BELT_Y - PLATE + cutPt.y * S} class="beam" opacity={laser} filter="url(#cp-glow)" />
				{/if}
				<!-- 02 spray mist -->
				{#if finish > 0 && finish < 1}
					{#each MIST as m, i (i)}
						{@const life = (finish * 3 + m.s) % 1}
						<circle cx={STATIONS[1].x + (m.x - 0.3) * 120 * life} cy={300 + life * (PLATE - 10)} r={2 + life * 3} class="mist" opacity={(1 - life) * 0.7} />
					{/each}
				{/if}
				<!-- 03 scanner -->
				{#if scan > 0 && scan < 1}
					<rect x={STATIONS[2].x - 100} y={BELT_Y - PLATE - 10} width="200" height={scan * (PLATE + 10)} fill="url(#cp-scan)" />
					<line x1={STATIONS[2].x - 100} x2={STATIONS[2].x + 100} y1={BELT_Y - PLATE - 10 + scan * (PLATE + 10)} y2={BELT_Y - PLATE - 10 + scan * (PLATE + 10)} class="scanline" filter="url(#cp-glow)" />
				{/if}
				{#if pass > 0}
					<g transform="translate({STATIONS[2].x + 110} {BELT_Y - PLATE - 30}) scale({pass})">
						<rect x="-4" y="-22" width="92" height="34" rx="8" class="pass" />
						<text x="42" y="1" text-anchor="middle" class="pass-t">PASS</text>
					</g>
				{/if}
			</g>

			<!-- the part, then the mark -->
			<g transform="translate({plateX} {plateY}) scale({plateS})">
				{#if !isCut}
					<rect x="2.5" y="2.5" width="95" height="95" class="plate" />
					{#if cut > 0}
						<line x1="100" y1="0" x2={cutPt.x} y2={cutPt.y} class="kerf" filter="url(#cp-glow)" />
					{/if}
				{:else}
					<polygon points="2.5,2.5 76,2.5 2.5,76" class="t1" />
					<polygon points="97.5,24 97.5,97.5 24,97.5" class="t2" style:fill={t2Fill} style:stroke={t2Fill} />
				{/if}
			</g>
			<!-- sparks at the cutting point -->
			{#if cut > 0 && cut < 1}
				{#each SPARKS as sp, i (i)}
					{@const life = (t / 160 + i / SPARKS.length) % 1}
					<circle cx={plateX + cutPt.x * S + Math.cos(sp.a) * sp.d * life} cy={BELT_Y - PLATE + cutPt.y * S - Math.sin(sp.a) * sp.d * life + life * life * 50} r={2.2 * (1 - life) + 0.6} class="spark" />
				{/each}
			{/if}
			<!-- the cut-out strip drops away as scrap -->
			{#if isCut && scrapP < 1}
				<g transform="translate({STATIONS[0].x - PLATE / 2 + scrapP * 30} {BELT_Y - PLATE + scrapP * scrapP * 420}) scale({S}) rotate({scrapP * 18} 50 50)" opacity={1 - scrapP}>
					<polygon points="76,2.5 97.5,2.5 97.5,24 24,97.5 2.5,97.5 2.5,76" class="scrap" />
				</g>
			{/if}

			<!-- wordmark -->
			{#each LETTERS as l, i (i)}
				{@const p = letter(i)}
				{#if p > 0}
					<text x={MARK_X + 200 + i * 101} y={486 - (1 - p) * 140} opacity={Math.min(1, p * 2)} class="letter">{l}</text>
				{/if}
			{/each}
			<text x="800" y="640" text-anchor="middle" class="tagline" opacity={tag}>From CAD to cash. <tspan class="tag-b">Automated.</tspan></text>
		</svg>

		<div class="meta bottom" style:opacity={intro}>
			<span class="pct">{String(pct).padStart(3, '0')}</span>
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
	}
	.skip {
		position: absolute;
		inset: 0;
		z-index: 2;
		cursor: pointer;
		background: transparent;
	}
	.stage {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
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
		pointer-events: none;
	}
	.top {
		top: clamp(20px, 4vh, 40px);
	}
	.bottom {
		bottom: clamp(20px, 4vh, 40px);
	}
	.mk {
		font-family: var(--font-mark);
		font-weight: 400;
		color: #f5f5f6;
		letter-spacing: 0.14em;
	}
	.pct {
		font-family: var(--font-mark);
		font-size: clamp(36px, 5vw, 64px);
		letter-spacing: 0;
		color: #f5f5f6;
		font-variant-numeric: tabular-nums;
	}
	@media (max-width: 640px) {
		.hide-sm {
			display: none;
		}
	}

	.rail {
		stroke: #26282c;
		stroke-width: 2;
	}
	.head {
		fill: #222428;
		stroke: #3a3d44;
		stroke-width: 1.5;
	}
	.nozzle {
		fill: #3a3d44;
	}
	.st-n {
		font-family: var(--font-mark);
		font-size: 15px;
		fill: #f5f5f6;
	}
	.st-name {
		font-family: var(--font-sans);
		font-weight: 600;
		font-size: 13px;
		letter-spacing: 0.22em;
		fill: #6b6f77;
	}
	.belt {
		fill: #19191b;
		stroke: #2e3035;
		stroke-width: 1.5;
	}
	.tread {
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
	}
	.beam {
		stroke: #ffffff;
		stroke-width: 2.5;
		stroke-linecap: round;
	}
	.kerf {
		stroke: #6ab8ff;
		stroke-width: 3.2;
		stroke-linecap: round;
	}
	.spark {
		fill: #ffffff;
	}
	.mist {
		fill: #b9bcc2;
	}
	.scanline {
		stroke: #99c7f2;
		stroke-width: 2;
	}
	.pass {
		fill: none;
		stroke: #f5f5f6;
		stroke-width: 2;
	}
	.pass-t {
		font-family: var(--font-mark);
		font-size: 15px;
		fill: #f5f5f6;
	}
	.plate,
	.t1 {
		fill: #f5f5f6;
		stroke: #f5f5f6;
		stroke-width: 5;
		stroke-linejoin: round;
	}
	.t2 {
		stroke-width: 5;
		stroke-linejoin: round;
	}
	.scrap {
		fill: #3a3d44;
		stroke: #3a3d44;
		stroke-width: 5;
		stroke-linejoin: round;
	}
	.letter {
		font-family: var(--font-mark);
		font-size: 92px;
		fill: #f5f5f6;
	}
	.tagline {
		font-family: var(--font-sans);
		font-weight: 600;
		font-size: 26px;
		letter-spacing: -0.01em;
		fill: #8a8f98;
	}
	.tag-b {
		fill: #f5f5f6;
	}
</style>
