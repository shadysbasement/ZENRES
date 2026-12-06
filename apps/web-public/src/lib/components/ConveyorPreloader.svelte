<script lang="ts" module>
	// Module state survives client-side navigation but resets on every full page load,
	// so the preloader plays on each visit/refresh and never again on in-app returns to "/".
	let playedThisLoad = false;
</script>

<script lang="ts">
	/**
	 * Top-down export floor that turns into the ZENRES mark.
	 *
	 * The plant is laid out in the shape of the logo: the top-left triangle is the production floor
	 * (rows of conveyor belts moving packages, robot arms, document belts with stamp stations), the
	 * bottom-right triangle is the container yard (forklifts, a gantry crane), and the diagonal "clean
	 * cut" between them is the truck road. The camera starts tight on a stamp station and pulls out;
	 * as the whole floor comes into view the zones resolve into the two solid triangles, the road
	 * becomes the cut, and the wordmark drops in beside the mark. A diagonal wipe reveals the page.
	 *
	 * Drawn on one canvas from one clock: smooth with hundreds of moving parts, identical in Safari,
	 * Chrome and Firefox, and the exit can never start before the logo is complete.
	 * Click or press any key to skip. Dev-only: /?pl=<ms> freezes a frame.
	 */
	import { onMount } from 'svelte';

	interface Props {
		ondone?: () => void;
	}
	let { ondone }: Props = $props();

	// ── timeline (ms) ────────────────────────────────────────────────────
	const TL = {
		fade: [0, 350],
		zoom: [100, 3250],
		fill: [2750, 3350],
		slide: [3300, 3900],
		letters: 3550, // + i * 70, 450 each
		tag: [4000, 4400],
		wipe: [4850, 5550]
	} as const;
	const END = TL.wipe[1];
	/** The timeline is authored at 1×; it plays at SPEED× so the page is reachable in ~3.4 s. */
	const SPEED = 1.65;
	const SEEN_KEY = 'zr-preloader-seen';

	let phase = $state<'idle' | 'run' | 'gone'>(playedThisLoad ? 'gone' : 'idle');
	let pct = $state(0);
	let clip = $state('none');
	let canvas: HTMLCanvasElement | undefined = $state();

	// ── helpers ──────────────────────────────────────────────────────────
	const clamp = (x: number) => Math.min(1, Math.max(0, x));
	const seg = (t: number, r: readonly number[]) => clamp((t - r[0]) / (r[1] - r[0]));
	const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
	const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
	const outBack = (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
	const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
	const hash = (i: number) => {
		const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
		return x - Math.floor(x);
	};
	const mod = (a: number, n: number) => ((a % n) + n) % n;

	// ── the plant, in a 1000 × 1000 world that is exactly the mark ───────
	// Brand mark (×10): t1 (25,25)(760,25)(25,760), t2 (975,240)(975,975)(240,975), 50-unit round joins.
	const T1: [number, number][] = [
		[25, 25],
		[760, 25],
		[25, 760]
	];
	const T2: [number, number][] = [
		[975, 240],
		[975, 975],
		[240, 975]
	];

	type Belt = { y: number; x0: number; x1: number; dir: number; speed: number; docs: boolean; stampX: number };
	const BELTS: Belt[] = [];
	for (let k = 0, y = 70; y < 690; k++, y += 58) {
		const x1 = 785 - y - 62;
		if (x1 - 60 < 90) break;
		const docs = k === 1 || k === 4 || k === 7;
		BELTS.push({ y, x0: 60, x1, dir: k % 2 ? -1 : 1, speed: docs ? 42 : 60 + hash(k) * 30, docs, stampX: 60 + (x1 - 60) * (0.45 + hash(k + 9) * 0.2) });
	}
	const ARMS = [
		[150, 128],
		[330, 186],
		[120, 360],
		[260, 476],
		[420, 244]
	];
	const YARD_ROWS = Array.from({ length: 9 }, (_, j) => 300 + j * 74).filter((y) => 1215 - y + 40 < 930);
	const CONTAINER_COL = ['#3a3d44', '#8a8f98', '#436c9b', '#5b5f67', '#8265a8', '#2b2d32'];
	const TRUCKS = Array.from({ length: 8 }, (_, i) => ({ lane: i % 2, off: hash(i + 3), speed: 0.11 + hash(i + 11) * 0.06, col: CONTAINER_COL[i % CONTAINER_COL.length] }));

	// ── drawing ──────────────────────────────────────────────────────────
	function tri(ctx: CanvasRenderingContext2D, p: [number, number][]) {
		ctx.beginPath();
		ctx.moveTo(p[0][0], p[0][1]);
		ctx.lineTo(p[1][0], p[1][1]);
		ctx.lineTo(p[2][0], p[2][1]);
		ctx.closePath();
	}

	function drawFloor(ctx: CanvasRenderingContext2D, t: number, detail: number) {
		const s = t / 1000;

		// zone floors
		ctx.lineJoin = 'round';
		tri(ctx, T1);
		ctx.fillStyle = '#151618';
		ctx.fill();
		tri(ctx, T2);
		ctx.fillStyle = '#131416';
		ctx.fill();

		// ── PRODUCTION FLOOR (T1) ──
		ctx.save();
		tri(ctx, T1);
		ctx.clip();
		ctx.globalAlpha = detail;
		ctx.strokeStyle = '#1d1e21';
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (let g = 0; g <= 800; g += 40) {
			ctx.moveTo(g, 0);
			ctx.lineTo(g, 800);
			ctx.moveTo(0, g);
			ctx.lineTo(800, g);
		}
		ctx.stroke();

		BELTS.forEach((b, k) => {
			const len = b.x1 - b.x0;
			// belt body + rails
			ctx.fillStyle = '#1e1f22';
			ctx.fillRect(b.x0, b.y - 14, len, 28);
			ctx.fillStyle = '#2e3035';
			ctx.fillRect(b.x0, b.y - 15, len, 2);
			ctx.fillRect(b.x0, b.y + 13, len, 2);
			// moving slats
			const slat = mod(s * b.speed * b.dir, 12);
			ctx.strokeStyle = '#2a2c30';
			ctx.lineWidth = 2;
			ctx.beginPath();
			for (let x = b.x0 + slat; x < b.x1; x += 12) {
				ctx.moveTo(x, b.y - 12);
				ctx.lineTo(x, b.y + 12);
			}
			ctx.stroke();
			// end rollers
			ctx.fillStyle = '#3a3d44';
			ctx.fillRect(b.x0 - 6, b.y - 16, 6, 32);
			ctx.fillRect(b.x1, b.y - 16, 6, 32);

			// items
			const gap = b.docs ? 54 : 66;
			const shift = mod(s * b.speed * b.dir, gap);
			for (let n = -1; n < len / gap + 1; n++) {
				const x = b.x0 + n * gap + shift;
				if (x < b.x0 - 4 || x > b.x1 - 14) continue;
				const id = k * 100 + Math.floor((n * gap - s * b.speed * b.dir) / gap);
				if (b.docs) {
					// a document sheet; stamped once it has passed the stamp head
					ctx.fillStyle = '#f5f5f6';
					ctx.fillRect(x, b.y - 11, 16, 22);
					ctx.fillStyle = '#c9cacf';
					ctx.fillRect(x + 3, b.y - 6, 10, 1.6);
					ctx.fillRect(x + 3, b.y - 2, 10, 1.6);
					ctx.fillRect(x + 3, b.y + 2, 7, 1.6);
					const passed = b.dir > 0 ? x + 8 > b.stampX : x + 8 < b.stampX;
					if (passed) {
						ctx.strokeStyle = '#436c9b';
						ctx.lineWidth = 2;
						ctx.strokeRect(x + 7, b.y + 3, 7, 6);
					}
				} else {
					const c = hash(id);
					ctx.fillStyle = c < 0.5 ? '#d9d9dc' : c < 0.8 ? '#b9bcc2' : '#8a8f98';
					ctx.fillRect(x, b.y - 9, 18, 18);
					ctx.fillStyle = 'rgba(17,17,17,0.18)';
					ctx.fillRect(x + 8, b.y - 9, 2, 18);
				}
			}

			// stamp head on document belts
			if (b.docs) {
				let nearest = 99;
				for (let n = -1; n < len / gap + 1; n++) nearest = Math.min(nearest, Math.abs(b.x0 + n * gap + shift + 8 - b.stampX));
				const press = clamp(1 - nearest / 7);
				ctx.save();
				ctx.translate(b.stampX, b.y);
				const sc = 1 - press * 0.22;
				ctx.scale(sc, sc);
				ctx.fillStyle = 'rgba(0,0,0,0.45)';
				ctx.fillRect(-9, -9 - press * 3, 26, 26);
				ctx.fillStyle = '#2b2d32';
				ctx.fillRect(-13, -13, 26, 26);
				ctx.strokeStyle = '#8a8f98';
				ctx.lineWidth = 1.5;
				ctx.strokeRect(-13, -13, 26, 26);
				ctx.restore();
				if (press > 0.6) {
					ctx.strokeStyle = `rgba(153,199,242,${(press - 0.6) * 2})`;
					ctx.lineWidth = 2;
					ctx.beginPath();
					ctx.arc(b.stampX, b.y, 18 + (1 - press) * 30, 0, Math.PI * 2);
					ctx.stroke();
				}
			}
		});

		// robot arms between the belts
		ARMS.forEach(([ax, ay], i) => {
			const a1 = s * (1.3 + i * 0.2) + i;
			const a2 = Math.sin(s * 2.4 + i) * 1.3;
			const ex = ax + Math.cos(a1) * 26;
			const ey = ay + Math.sin(a1) * 26;
			const gx = ex + Math.cos(a1 + a2) * 20;
			const gy = ey + Math.sin(a1 + a2) * 20;
			ctx.strokeStyle = '#5b5f67';
			ctx.lineWidth = 6;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(ax, ay);
			ctx.lineTo(ex, ey);
			ctx.lineTo(gx, gy);
			ctx.stroke();
			ctx.fillStyle = '#2e3035';
			ctx.beginPath();
			ctx.arc(ax, ay, 9, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = '#99c7f2';
			ctx.beginPath();
			ctx.arc(gx, gy, 3, 0, Math.PI * 2);
			ctx.fill();
		});
		ctx.restore();

		// ── CONTAINER YARD (T2) ──
		ctx.save();
		tri(ctx, T2);
		ctx.clip();
		ctx.globalAlpha = detail;
		ctx.strokeStyle = '#1b1c1f';
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (let g = 200; g <= 1000; g += 40) {
			ctx.moveTo(g, 200);
			ctx.lineTo(g, 1000);
			ctx.moveTo(200, g);
			ctx.lineTo(1000, g);
		}
		ctx.stroke();
		YARD_ROWS.forEach((y, j) => {
			const xStart = 1215 - y + 46;
			for (let x = xStart, c = 0; x + 84 < 950; x += 96, c++) {
				ctx.fillStyle = CONTAINER_COL[(j * 3 + c) % CONTAINER_COL.length];
				ctx.fillRect(x, y - 15, 84, 30);
				ctx.strokeStyle = 'rgba(255,255,255,0.12)';
				ctx.lineWidth = 1.5;
				ctx.beginPath();
				for (let r = x + 8; r < x + 84; r += 8) {
					ctx.moveTo(r, y - 13);
					ctx.lineTo(r, y + 13);
				}
				ctx.stroke();
			}
			// forklift working the aisle below this row
			const aisle = y + 37;
			const fx0 = 1215 - aisle + 40;
			const span = 930 - fx0;
			if (span > 60) {
				const ph = s * (1.1 + j * 0.17) + j * 2;
				const fx = fx0 + ((Math.sin(ph) + 1) / 2) * (span - 20);
				ctx.fillStyle = '#e6e6e7';
				ctx.fillRect(fx, aisle - 6, 16, 12);
				ctx.fillStyle = '#111';
				ctx.fillRect(fx + (Math.cos(ph) > 0 ? 16 : -5), aisle - 4, 5, 8);
			}
		});
		// gantry crane sweeping the yard
		const gx = 520 + (Math.sin(s * 0.8) + 1) * 190;
		ctx.fillStyle = 'rgba(245,245,246,0.08)';
		ctx.fillRect(gx - 14, 200, 28, 800);
		ctx.fillStyle = '#6b6f77';
		ctx.fillRect(gx - 14, 200, 4, 800);
		ctx.fillRect(gx + 10, 200, 4, 800);
		ctx.fillStyle = '#99c7f2';
		ctx.fillRect(gx - 8, 640 + Math.sin(s * 1.7) * 120, 16, 10);
		ctx.restore();

		// ── THE ROAD (the clean cut) ──
		ctx.save();
		ctx.globalAlpha = detail;
		ctx.strokeStyle = '#2e3035';
		ctx.lineWidth = 3;
		ctx.setLineDash([22, 18]);
		ctx.lineDashOffset = -s * 40;
		ctx.beginPath();
		ctx.moveTo(-200, 1200);
		ctx.lineTo(1200, -200);
		ctx.stroke();
		ctx.setLineDash([]);
		ctx.strokeStyle = '#26282c';
		ctx.lineWidth = 2;
		ctx.beginPath();
		for (const c of [930, 1070]) {
			ctx.moveTo(c + 200, -200);
			ctx.lineTo(-200, c + 200);
		}
		ctx.stroke();
		const D = Math.SQRT1_2;
		for (const tk of TRUCKS) {
			const lane = tk.lane ? 1035 : 965; // x + y of the lane centre
			const u = mod(tk.off + s * tk.speed * (tk.lane ? -1 : 1), 1) * 1700 - 350; // distance along the road
			ctx.save();
			ctx.translate(lane / 2 + u * D, lane / 2 - u * D);
			ctx.rotate(tk.lane ? (3 * Math.PI) / 4 : -Math.PI / 4);
			ctx.fillStyle = 'rgba(0,0,0,0.5)';
			ctx.fillRect(-40, -9, 80, 22);
			ctx.fillStyle = tk.col;
			ctx.fillRect(-42, -11, 62, 22);
			ctx.fillStyle = '#e6e6e7';
			ctx.fillRect(23, -10, 17, 20);
			ctx.fillStyle = 'rgba(153,199,242,0.9)';
			ctx.fillRect(40, -8, 3, 4);
			ctx.fillRect(40, 4, 3, 4);
			ctx.restore();
		}
		ctx.restore();
	}

	function drawMark(ctx: CanvasRenderingContext2D, alpha: number) {
		if (alpha <= 0) return;
		ctx.save();
		ctx.globalAlpha = alpha;
		ctx.lineJoin = 'round';
		ctx.lineWidth = 50;
		tri(ctx, T1);
		ctx.fillStyle = ctx.strokeStyle = '#f5f5f6';
		ctx.fill();
		ctx.stroke();
		tri(ctx, T2);
		ctx.fillStyle = ctx.strokeStyle = '#8a8f98';
		ctx.fill();
		ctx.stroke();
		ctx.restore();
	}

	function frame(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number, t: number) {
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalAlpha = 1;
		ctx.fillStyle = '#0e0e0f';
		ctx.fillRect(0, 0, W, H);

		const stacked = W < 640;
		const M = Math.max(96, Math.min(W * (stacked ? 0.3 : 0.13), H * 0.22, 190)); // final mark size, px
		const letters = 'ZENRES'.split('');
		// wordmark size: 0.6 × the mark, shrunk if the lockup would overflow the screen
		ctx.font = `400 100px Michroma, sans-serif`;
		const unitW = letters.reduce((a, l) => a + ctx.measureText(l).width, 0) / 100 + 0.14 * (letters.length - 1);
		const room = stacked ? W * 0.84 : W * 0.86 - M * 1.34;
		const F = Math.min(M * 0.6, room / unitW);
		ctx.font = `400 ${F}px Michroma, sans-serif`;
		const track = F * 0.14;
		const widths = letters.map((l) => ctx.measureText(l).width);
		const wordW = widths.reduce((a, b) => a + b, 0) + track * (letters.length - 1);
		const gap = M * 0.34;
		// final lockup positions (screen px)
		const lockMark = stacked ? { x: W / 2, y: H * 0.42 } : { x: W / 2 - (M + gap + wordW) / 2 + M / 2, y: H / 2 };
		const wordX = stacked ? W / 2 - wordW / 2 : lockMark.x + M / 2 + gap;
		const wordY = stacked ? lockMark.y + M / 2 + F * 1.35 : H / 2 + F * 0.36;

		// camera: log-zoom from a stamp station out to the whole floor, then slide into the lockup
		const z = (1 - Math.cos(Math.PI * seg(t, TL.zoom))) / 2;
		const slide = inOut(seg(t, TL.slide));
		const Z0 = (Math.max(W, H) / M) * 1.35;
		const scaleNow = (M / 1000) * Math.exp(lerp(Math.log(Z0), 0, z));
		const focus = { x: lerp(BELTS[1].stampX, 500, z), y: lerp(BELTS[1].y, 500, z) };
		const anchor = { x: lerp(W / 2, lockMark.x, slide), y: lerp(H / 2, lockMark.y, slide) };

		const fade = outExpo(seg(t, TL.fade));
		const fill = inOut(seg(t, TL.fill));
		ctx.save();
		ctx.globalAlpha = fade;
		ctx.setTransform(dpr * scaleNow, 0, 0, dpr * scaleNow, dpr * (anchor.x - focus.x * scaleNow), dpr * (anchor.y - focus.y * scaleNow));
		if (fill < 1) drawFloor(ctx, t, 1 - fill * 0.85);
		drawMark(ctx, fill);
		ctx.restore();

		// wordmark: letters drop in one by one
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.font = `400 ${F}px Michroma, sans-serif`;
		ctx.textBaseline = 'alphabetic';
		let x = wordX;
		letters.forEach((l, i) => {
			const p = outBack(clamp((t - (TL.letters + i * 70)) / 450));
			if (p > 0) {
				ctx.globalAlpha = Math.min(1, p * 2);
				ctx.fillStyle = '#f5f5f6';
				ctx.fillText(l, x, wordY - (1 - p) * F * 1.4);
			}
			x += widths[i] + track;
		});
		// tagline
		const tg = outExpo(seg(t, TL.tag));
		if (tg > 0) {
			const ts = Math.max(13, Math.min(20, M * 0.12));
			ctx.globalAlpha = tg;
			ctx.font = `600 ${ts}px 'Manrope Variable', sans-serif`;
			const a = 'From CAD to cash. ';
			const b = 'Automated.';
			const wa = ctx.measureText(a).width;
			const wb = ctx.measureText(b).width;
			const tx = W / 2 - (wa + wb) / 2;
			const ty = (stacked ? wordY + F * 1.4 : lockMark.y + M / 2 + ts * 3.2) + (1 - tg) * 10;
			ctx.fillStyle = '#8a8f98';
			ctx.fillText(a, tx, ty);
			ctx.fillStyle = '#f5f5f6';
			ctx.fillText(b, tx + wa, ty);
		}
		ctx.globalAlpha = 1;
	}

	// ── lifecycle ────────────────────────────────────────────────────────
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
		if (phase !== 'run') return;
		if ((performance.now() - start) * SPEED < TL.wipe[0]) start = performance.now() - TL.wipe[0] / SPEED;
	}

	onMount(() => {
		let seen = false;
		try {
			seen = sessionStorage.getItem(SEEN_KEY) === '1';
			sessionStorage.setItem(SEEN_KEY, '1');
		} catch {
			/* storage unavailable — play it */
		}
		if (playedThisLoad || seen) {
			playedThisLoad = true;
			phase = 'gone';
			// Defer one tick: this child mounts before the layout/page restore the saved Domestic/
			// International choice, and ondone decides whether to show the mode gateway.
			setTimeout(() => ondone?.(), 0);
			return;
		}
		playedThisLoad = true;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
			phase = 'gone';
			ondone?.();
			return;
		}
		document.documentElement.style.overflow = 'hidden';

		let handedOff = false;
		const frozen = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('pl') ?? NaN) : NaN;
		const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
		const ready = fonts
			? Promise.race([Promise.all([fonts.load('400 64px Michroma'), fonts.load("600 18px 'Manrope Variable'")]), new Promise((r) => setTimeout(r, 800))])
			: Promise.resolve();

		let W = 0;
		let H = 0;
		let dpr = 1;
		const size = () => {
			if (!canvas) return;
			dpr = Math.min(2, window.devicePixelRatio || 1);
			// size from the canvas box itself (not window.inner*), so drawing and layout always agree
			const r = canvas.getBoundingClientRect();
			W = r.width || window.innerWidth;
			H = r.height || window.innerHeight;
			canvas.width = Math.round(W * dpr);
			canvas.height = Math.round(H * dpr);
		};
		window.addEventListener('resize', size);

		ready.then(() => {
			if (finished || !canvas) return;
			size();
			const ctx = canvas.getContext('2d');
			if (!ctx) {
				ondone?.();
				return finishUp();
			}
			phase = 'run';
			start = performance.now();
			const tick = (now: number) => {
				const t = Number.isNaN(frozen) ? (now - start) * SPEED : frozen;
				frame(ctx, W, H, dpr, t);
				pct = Math.round(clamp(t / TL.wipe[0]) * 100);
				const w = inOut(seg(t, TL.wipe));
				clip = w > 0 ? `polygon(${w * 200}% 0%, 100% 0%, 100% 100%, 0% 100%, 0% ${w * 200}%)` : 'none';
				if (!Number.isNaN(frozen)) return;
				if (!handedOff && t >= TL.wipe[0] + 60) {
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
		}, END / SPEED + 6000);
		const onKey = () => skip();
		window.addEventListener('keydown', onKey);

		return () => {
			clearTimeout(safety);
			window.removeEventListener('keydown', onKey);
			window.removeEventListener('resize', size);
			cancelAnimationFrame(raf);
			document.documentElement.style.overflow = '';
		};
	});
</script>

{#if phase !== 'gone'}
	<div class="floor" style:clip-path={clip} style:-webkit-clip-path={clip} role="progressbar" aria-label="Loading ZENRES" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
		<canvas bind:this={canvas} aria-hidden="true"></canvas>
		<button class="skip" onclick={skip} aria-label="Skip intro"></button>
		<div class="meta top">
			<span><b class="mk">ZENRES</b><span class="hide-sm"> — export operating system</span></span>
			<span class="hide-sm">Click to skip</span>
		</div>
		<div class="meta bottom">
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
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.skip {
		position: absolute;
		inset: 0;
		z-index: 2;
		cursor: pointer;
		background: transparent;
	}
	.meta {
		position: absolute;
		z-index: 3;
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
</style>
