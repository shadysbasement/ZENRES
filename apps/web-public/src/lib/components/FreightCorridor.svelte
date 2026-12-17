<script lang="ts">
	import { CORRIDORS, FREIGHT_STAGES, DIESEL_KG_CO2_PER_L, DISCLAIMERS } from '$lib/content';
	import { tweenNumber } from '$design/motion';
	import Segmented from '$design/components/Segmented.svelte';
	import { onMount, untrack } from 'svelte';

	interface Props {
		compact?: boolean;
	}
	let { compact = false }: Props = $props();

	const uid = $props.id();
	let reducedMotion = $state(false);
	onMount(() => {
		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		const update = () => { reducedMotion = media.matches; };
		update();
		media.addEventListener('change', update);
		return () => { media.removeEventListener('change', update); stopTween(); };
	});
	let comparison = $state('matched');
	const headlines = [
		'One truck. One delivery. What happens next?',
		'Delivery done. The truck is free.',
		'Give the empty truck its next opportunity.',
		'Find another shipper nearby.',
		'The right load meets the right truck.',
		'Review the sample quote. In this concept nothing is booked.',
		'New cargo. Same truck. Back on the road.',
		'Delivered again. Proof in one place.'
	];
	let corridorIdx = $state(0);
	let stage = $state(0);
	const truckStatus = $derived(stage < 2 ? 'Carrying your shipment' : stage < 5 ? 'Empty · available for a new load' : stage === 5 ? 'Sample match accepted (concept demo)' : stage === 6 ? 'Carrying the next load' : 'Next delivery complete');
	const c = $derived(CORRIDORS[corridorIdx]);
	const s = $derived(FREIGHT_STAGES[stage]);

	// Schematic geometry (not a geographic map): cities placed relative to each other.
	const outD = $derived(curve(c.from, c.to, 1));
	const retD = $derived(curve(c.to, c.next, -1)); // freed container → next shipper in the network

	function curve(a: { x: number; y: number }, b: { x: number; y: number }, side: number) {
		const mx = (a.x + b.x) / 2;
		const my = (a.y + b.y) / 2;
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const len = Math.hypot(dx, dy);
		const off = len * 0.22 * side;
		const cx = mx - (dy / len) * off;
		const cy = my + (dx / len) * off;
		return `M${a.x} ${a.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
	}

	let outEl: SVGPathElement | undefined = $state();
	let retEl: SVGPathElement | undefined = $state();
	let truck = $state({ x: CORRIDORS[0].from.x, y: CORRIDORS[0].from.y });
	let t = $state(0); // 0..2 along out (0..1) then return (1..2)
	let stopTween = () => {};

	// target position along the round trip for each stage
	const stageT = [0.15, 1, 1, 1, 1, 1.05, 1.55, 2];
	const loaded = $derived(stage <= 1 || (stage >= 6 && stage < 7));

	$effect(() => {
		const target = stageT[stage];
		const duration = reducedMotion ? 0 : 1100;
		void corridorIdx;
		untrack(() => {
			stopTween();
			stopTween = tweenNumber(t, target, duration, (v) => (t = v));
		});
	});

	$effect(() => {
		const tv = t;
		void outD;
		void retD;
		if (!outEl || !retEl) return;
		const el = tv <= 1 ? outEl : retEl;
		const local = tv <= 1 ? tv : tv - 1;
		const L = el.getTotalLength();
		const p = el.getPointAtLength(Math.max(0, Math.min(1, local)) * L);
		truck = { x: p.x, y: p.y };
	});

	const saved = $derived(c.baselineFuelL - c.matchedFuelL);
	const matchedVisible = $derived(stage >= 4);

	let autoplay = $state(false);
	$effect(() => {
		if (!autoplay) return;
		const id = setInterval(() => {
			if (stage < FREIGHT_STAGES.length - 1) stage += 1;
			if (stage === FREIGHT_STAGES.length - 1) autoplay = false;
		}, 4000);
		return () => clearInterval(id);
	});

	function goTo(i: number) {
		autoplay = false;
		stage = Math.max(0, Math.min(FREIGHT_STAGES.length - 1, i));
	}

	function play() {
		if (stage === FREIGHT_STAGES.length - 1) { stage = 0; t = 0; }
		autoplay = !autoplay;
	}

	function pickCorridor(i: number) {
		autoplay = false;
		comparison = 'matched';
		corridorIdx = i;
		stage = 0;
		t = 0;
	}

	const cities = [
		{ code: 'LDH', name: 'Ludhiana', x: 250, y: 40, anchor: 'start' as const },
		{ code: 'DEL', name: 'Delhi', x: 300, y: 110, anchor: 'start' as const },
		{ code: 'JAI', name: 'Jaipur', x: 255, y: 175, anchor: 'start' as const },
		{ code: 'AMD', name: 'Ahmedabad', x: 150, y: 235, anchor: 'end' as const },
		{ code: 'BOM', name: 'Mumbai', x: 150, y: 330, anchor: 'start' as const },
		{ code: 'PNQ', name: 'Pune', x: 190, y: 360, anchor: 'start' as const }
	];
</script>

<section class="fc" class:compact aria-label="FreightLink interactive preview">
	<div class="intro">
		<div><span class="eyebrow">A second load. A better journey.</span><h3>See how a truck keeps working.</h3><p>Deliver a shipment, find a nearby load, and follow the next delivery. Pick a route and press play, or explore each step.</p></div>
		<span class="demo-badge"><i></i> Interactive demo · sample data</span>
	</div>
	<div class="fc-top">
		<Segmented label="Corridor" options={CORRIDORS.map((cor, i) => ({ value: String(i), label: cor.label }))} value={String(corridorIdx)} onchange={(v) => pickCorridor(Number(v))} />
		<button class="btn btn-sm btn-ghost" onclick={play} aria-pressed={autoplay} aria-label={autoplay ? 'Pause journey' : stage === 7 ? 'Replay journey' : 'Play journey'}>
			{autoplay ? '❚❚ Pause journey' : stage === 7 ? '↻ Replay journey' : '▶ Play journey'}
		</button>
	</div>

	<div class="fc-body">
		<div class="map card">
			<div class="map-heading"><span class="eyebrow">The route at a glance</span><strong>{c.from.city} → {c.to.city} <span>→ {c.next.city}</span></strong></div>
			<div class="map-status"><i></i>{truckStatus}</div>
			<svg viewBox="0 0 420 400" role="img" aria-label="Schematic corridor diagram for {c.label}">
				<defs>
					<pattern id={`${uid}-grid`} width="20" height="20" patternUnits="userSpaceOnUse">
						<path d="M20 0H0V20" fill="none" stroke="var(--border-hairline)" stroke-width="0.6" />
					</pattern>
				</defs>
				<rect width="420" height="400" fill={`url(#${uid}-grid)`} />
				{#each cities as city (city.code)}
					{@const onRoute = city.code === c.from.code || city.code === c.to.code || city.code === c.next.code}
					<g transform="translate({city.x} {city.y})" class="city" class:on={onRoute}>
						<circle r={onRoute ? 6 : 3} />
						<text x={city.anchor === 'end' ? -12 : 12} y="4" text-anchor={city.anchor}>{city.code}<tspan class="cname" dx="6">{city.name}</tspan></text>
					</g>
				{/each}
				{#key corridorIdx}
					<path bind:this={outEl} d={outD} class="r r-out" pathLength="1" />
					<path bind:this={retEl} d={retD} class="r r-ret" class:matched={matchedVisible} pathLength="1" />
				{/key}
				<g transform="translate({truck.x} {truck.y})" class="truck" class:loaded aria-hidden="true">
					<circle r="14" class="halo" />
					<rect x="-12" y="-8" width="17" height="13" rx="2" />
					<path d="M5 -4H11L15 1V5H5Z" fill="var(--surface-card)" stroke="var(--ink-primary)" stroke-width="1.5" />
					<circle cx="-7" cy="7" r="3" fill="var(--ink-primary)" /><circle cx="10" cy="7" r="3" fill="var(--ink-primary)" />
				</g>
			</svg>
			<div class="legend mono">
				<span><i class="k k-out"></i>Your shipment</span>
				<span><i class="k k-ret"></i>{matchedVisible ? 'Sample network match' : 'Freed capacity'}</span>
				<span class="muted">Illustrative schematic — not to scale</span>
			</div>
			<div class="comparison">
				<span class="eyebrow">Why find a second load?</span>
				<Segmented label="Compare trip outcomes" size="sm" options={[{ value: 'empty', label: 'Empty return' }, { value: 'matched', label: 'With FreightLink' }]} bind:value={comparison} />
				<p class="comparison-title">{comparison === 'empty' ? 'The truck heads back empty.' : 'A nearby load keeps the truck working.'}</p>
				<p>{comparison === 'empty' ? `In this example, the truck would travel ${c.emptyKmAvoided.toLocaleString('en-US')} km back to base without cargo.` : `A ${c.pickupKm} km detour reaches another shipper’s pickup. The next load goes to ${c.next.city}.`}</p>
				<div class="fuel-bar"><span style:width={`${(comparison === 'empty' ? 1 : c.matchedFuelL / c.baselineFuelL) * 100}%`}></span></div>
				<div class="fuel-label"><span>Modelled fuel · {comparison === 'empty' ? 'separate trips' : 'matched trips'}</span><strong class="num">{comparison === 'empty' ? c.baselineFuelL : c.matchedFuelL} L</strong></div>
				<div class="saving"><strong class="num">{saved} L</strong><span>illustrative fuel avoided by matching<br />≈ {Math.round(saved * DIESEL_KG_CO2_PER_L)} kg CO₂</span></div>
			</div>
		</div>

		<div class="readout">
			<div class="journey-progress"><span class="eyebrow">Follow the journey</span><span class="mono">Step {stage + 1} of 8</span></div>
			<progress value={stage + 1} max="8" aria-label="Journey progress"></progress>
			<ol class="stages" role="list">
				{#each FREIGHT_STAGES as st, i (st.key)}
					<li>
						<button class:active={stage === i} class:done={i < stage} onclick={() => goTo(i)} aria-current={stage === i ? 'step' : undefined}>
							<span class="mono">{String(i + 1).padStart(2, '0')}</span>
							<span>{st.name}</span>
						</button>
					</li>
				{/each}
			</ol>

			{#key stage}
				<div class="detail card" aria-live="polite" aria-atomic="true">
					<span class="eyebrow">Stage {String(stage + 1).padStart(2, '0')} — {s.name}</span>
					<h4>{headlines[stage]}</h4><p>{s.detail}</p>
					<details><summary>What happens behind the scenes?</summary><div class="logic mono">{s.filter}</div></details>
				</div>
			{/key}

			<div class="journey-controls"><button class="btn btn-sm" onclick={() => goTo(stage - 1)} disabled={stage === 0} aria-label="Previous step">← Previous</button><span class="muted">{stage === 7 ? 'Journey complete' : 'Explore at your pace'}</span><button class="btn btn-sm btn-primary" onclick={() => goTo(stage + 1)} disabled={stage === 7} aria-label="Next step">Next step →</button></div>
			<div class="facts">
				<div><span class="eyebrow">Distance</span><span class="num">{c.km.toLocaleString('en-US')} km</span></div>
				<div><span class="eyebrow">Vehicle</span><span>{c.vehicle}</span></div>
				<div><span class="eyebrow">Your shipment</span><span>{c.outbound}</span></div>
				<div><span class="eyebrow">Next network load</span><span class:muted={!matchedVisible}>{matchedVisible ? c.networkLoad : 'Previewing network match…'}</span></div>
			</div>

			<details class="calc card"><summary>See the sample calculation</summary>
				<div class="calc-row"><span>Empty run back to base, avoided</span><span class="num">{c.emptyKmAvoided.toLocaleString('en-US')} km</span></div>
				<div class="calc-row"><span>Detour to the next network pickup</span><span class="num">{c.pickupKm} km</span></div>
				<div class="calc-row"><span>Fuel: separate trips vs re-dispatched</span><span class="num">{c.baselineFuelL} L → {c.matchedFuelL} L</span></div>
				<div class="calc-row total"><span>Illustrative avoided fuel</span><span class="num">{saved} L ≈ {Math.round(saved * DIESEL_KG_CO2_PER_L)} kg CO₂</span></div>
				</details>
			<p class="fine">{DISCLAIMERS.freight}</p>
		</div>
	</div>
	<p class="preview-note">Live onboarding is not open yet. This is a sample journey; no vehicle is booked.</p>
</section>

<style>
	.fc { border: var(--hairline); border-radius: var(--radius-lg); padding: clamp(16px, 3vw, 36px); background: var(--surface-subtle); }
	.intro { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 28px; }
	.intro h3 { font-size: clamp(1.6rem, 3vw, 2.4rem); letter-spacing: -0.04em; margin: 10px 0; line-height: 1.12; }
	.intro p { max-width: 60ch; font-size: var(--fs-sm); line-height: 1.6; }
	.demo-badge { display: inline-flex; gap: 8px; align-items: center; white-space: nowrap; border: var(--hairline); border-radius: 30px; padding: 8px 12px; font: 10px var(--font-mono); color: var(--brand-emerald); background: var(--surface-card); }
	.demo-badge i, .map-status i { width: 6px; height: 6px; border-radius: 50%; background: var(--brand-emerald); flex-shrink: 0; }
	.map-heading { display: flex; flex-direction: column; gap: 8px; padding: 8px; }
	.map-heading strong { font-size: clamp(1rem, 2vw, 1.3rem); letter-spacing: -0.03em; }
	.map-heading strong span { color: var(--brand-emerald); }
	.map-status { display: flex; align-items: center; gap: 8px; font: 11px var(--font-mono); color: var(--ink-secondary); padding: 10px 12px; background: var(--surface-subtle); border-radius: var(--radius-sm); }
	.comparison { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; border-top: var(--hairline); padding: 20px 8px 4px; margin-top: 8px; }
	.comparison p { font-size: var(--fs-xs); line-height: 1.6; }
	.comparison .comparison-title { color: var(--ink-primary); font-size: var(--fs-sm); font-weight: 600; }
	.fuel-bar { height: 8px; width: 100%; border-radius: 8px; background: var(--surface-subtle); overflow: hidden; }
	.fuel-bar span { display: block; height: 100%; background: var(--brand-emerald); border-radius: inherit; transition: width 600ms var(--ease-expo); }
	.fuel-label { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 11px; color: var(--ink-muted); }
	.fuel-label strong { color: var(--ink-primary); white-space: nowrap; }
	.saving { display: flex; align-items: center; gap: 16px; color: var(--brand-emerald); padding-top: 8px; }
	.saving strong { font-size: 2.4rem; letter-spacing: -0.06em; white-space: nowrap; }
	.saving span { font-size: 11px; line-height: 1.6; }
	.journey-progress { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
	.journey-progress .mono { font-size: 11px; color: var(--brand-emerald); }
	progress { appearance: none; width: 100%; height: 3px; border: 0; background: var(--border-hairline); color: var(--brand-emerald); }
	progress::-webkit-progress-bar { background: var(--border-hairline); }
	progress::-webkit-progress-value { background: var(--brand-emerald); transition: width 300ms; }
	progress::-moz-progress-bar { background: var(--brand-emerald); }
	.detail h4 { font-size: clamp(1.25rem, 2vw, 1.6rem); line-height: 1.2; letter-spacing: -0.035em; }
	.detail summary, .calc summary { font-size: 11px; color: var(--ink-muted); cursor: pointer; padding: 6px 0; }
	.journey-controls { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.journey-controls > span { font-size: 10px; }
	button:disabled { opacity: 0.4; cursor: default; }
	button:focus-visible, summary:focus-visible { outline: 2px solid var(--accent-cobalt); outline-offset: 4px; }
	.preview-note { margin-top: 20px; font-size: 11px; color: var(--ink-muted); line-height: 1.6; }
	@media (prefers-reduced-motion: reduce) {
		.fc *, .fc *::before, .fc *::after { animation: none !important; transition: none !important; }
		.r { stroke-dashoffset: 0; }
		.r-ret.matched { stroke-dashoffset: 0; }
	}
	@media (max-width: 700px) {
		.intro { flex-direction: column; gap: 16px; }
		.journey-controls > span { display: none; }
	}

	.fc-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		margin-bottom: 20px;
	}
	.fc-body {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
		align-items: start;
		gap: var(--gap);
	}
	.map {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.map svg {
		max-height: 370px;
		width: 100%;
		height: auto;
		border-radius: var(--radius-sm);
		background: var(--surface-canvas);
	}
	.city circle {
		fill: var(--border-strong);
		transition: r 600ms var(--ease-expo), fill 400ms;
	}
	.city.on circle {
		fill: var(--surface-card);
		stroke: var(--ink-primary);
		stroke-width: 1.6;
	}
	.city text {
		font-family: var(--font-mono);
		font-size: 10px;
		fill: var(--ink-faint);
	}
	.city.on text {
		fill: var(--ink-primary);
		font-weight: 500;
	}
	.cname {
		fill: var(--ink-muted);
		font-weight: 400;
	}
	.r {
		fill: none;
		stroke-width: 2;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		animation: draw 1.4s var(--ease-expo) forwards;
	}
	.r-out {
		stroke: var(--ink-primary);
	}
	.r-ret {
		stroke: var(--accent-cobalt);
		opacity: 0.45;
		stroke-dasharray: 0.012 0.012;
		stroke-dashoffset: 0;
		animation: none;
		transition: opacity 500ms;
	}
	.r-ret.matched {
		stroke: var(--brand-emerald);
		opacity: 1;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		animation: draw 1.4s var(--ease-expo) forwards;
	}
	@keyframes draw {
		to {
			stroke-dashoffset: 0;
		}
	}
	.truck rect {
		fill: var(--surface-card);
		stroke: var(--ink-primary);
		stroke-width: 1.5;
		transition: fill 400ms;
	}
	.truck.loaded rect {
		fill: var(--brand-emerald);
		stroke: var(--brand-emerald-hover);
	}
	.halo {
		fill: var(--brand-emerald);
		opacity: 0.12;
		animation: halo 2s ease-in-out infinite;
	}
	@keyframes halo {
		50% {
			opacity: 0.02;
			transform: scale(1.4);
		}
	}
	.legend {
		display: flex;
		gap: 16px;
		flex-wrap: wrap;
		font-size: 10.5px;
		color: var(--ink-secondary);
	}
	.legend .muted {
		margin-left: auto;
	}
	.k {
		display: inline-block;
		width: 14px;
		height: 2px;
		vertical-align: middle;
		margin-right: 6px;
	}
	.k-out {
		background: var(--ink-primary);
	}
	.k-ret {
		background: var(--brand-emerald);
	}
	.readout {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.stages {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 6px;
		list-style: none;
		padding: 0;
	}
	.stages button {
		width: 100%;
		height: 100%;
		min-height: 58px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: space-between;
		gap: 6px;
		padding: 9px 10px;
		text-align: left;
		font-size: 12px;
		line-height: 1.25;
		color: var(--ink-muted);
		background: var(--surface-card);
		border: var(--hairline);
		border-radius: var(--radius-sm);
		transition: all var(--dur-2) var(--ease-out);
	}
	.stages button .mono {
		font-size: 10px;
		color: var(--ink-faint);
	}
	.stages button:hover {
		border-color: var(--border-strong);
		color: var(--ink-primary);
	}
	.stages button.done {
		color: var(--ink-secondary);
		background: var(--surface-subtle);
	}
	.stages button.done .mono {
		color: var(--brand-emerald);
	}
	.stages button.active {
		background: var(--obsidian);
		border-color: var(--obsidian);
		color: var(--ink-inverse);
	}
	.stages button.active .mono {
		color: var(--vault-phosphor);
	}
	.detail {
		padding: 18px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		animation: fade 500ms var(--ease-expo);
	}
	@keyframes fade {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	.detail p {
		font-size: var(--fs-sm);
		color: var(--ink-primary);
		line-height: 1.55;
	}
	.logic {
		font-size: 11.5px;
		color: var(--accent-cobalt);
		background: var(--accent-cobalt-tint);
		padding: 8px 10px;
		border-radius: var(--radius-sm);
	}	.facts {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px 20px;
		padding: 4px 2px;
	}
	.facts > div {
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-size: var(--fs-xs);
		color: var(--ink-primary);
	}
	.calc {
		padding: 14px 16px;
	}
	.calc-row {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding: 7px 0;
		font-size: var(--fs-xs);
		border-bottom: 1px dashed var(--border-hairline);
	}
	.calc-row .num {
		color: var(--ink-primary);
	}
	.calc-row.total {
		border-bottom: 0;
		font-weight: 500;
		color: var(--ink-primary);
	}
	.calc-row.total .num {
		color: var(--brand-emerald);
	}
	.fine {
		margin-top: 6px;
		font-size: 11px;
		color: var(--ink-muted);
		line-height: 1.5;
	}
	@media (max-width: 1024px) {
		.fc-body {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 560px) {
		.stages {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		.stages button { padding: 8px 5px; font-size: 10px; min-height: 65px; }
		.fc-top :global(.seg) { width: 100%; }
		.fc-top :global(.seg button) { flex: 1; height: auto; min-height: 38px; padding: 4px 6px; font-size: 11px; }
		.fc-top {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
