<script lang="ts">
	/**
	 * Graphite-and-silver product illustrations for the spotlight card and table thumbnails.
	 * Stylised, not to scale — one per FläktGroup product family built in Greater Noida.
	 */
	let { kind, size = 220 }: { kind: string; size?: number } = $props();
	const uid = $props.id();
	const g = (n: string) => `${uid}-${n}`;
	const family = $derived(kind === 'eqm' || kind === 'cair' ? 'ahu' : kind === 'denco' ? 'denco' : kind === 'jm' ? 'fan' : kind === 'jt' ? 'jet' : kind === 'coil' ? 'coil' : kind);
	const blades = Array.from({ length: 9 }, (_, i) => (i / 9) * 360);
	const fins = Array.from({ length: 34 }, (_, i) => i);
</script>

<svg viewBox="0 0 240 170" width={size} height={size * (170 / 240)} aria-hidden="true" class="art">
	<defs>
		<linearGradient id={g('metal')} x1="0" y1="0" x2="1" y2="1">
			<stop offset="0" stop-color="#f4f4f2" />
			<stop offset="0.45" stop-color="#b9b8b4" />
			<stop offset="1" stop-color="#5c5b58" />
		</linearGradient>
		<linearGradient id={g('side')} x1="0" y1="0" x2="1" y2="0">
			<stop offset="0" stop-color="#6d6c69" />
			<stop offset="1" stop-color="#2b2a28" />
		</linearGradient>
		<linearGradient id={g('top')} x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#ffffff" />
			<stop offset="1" stop-color="#cfcecb" />
		</linearGradient>
		<radialGradient id={g('hole')} cx="0.5" cy="0.5" r="0.5">
			<stop offset="0" stop-color="#3a3937" />
			<stop offset="0.75" stop-color="#121110" />
			<stop offset="1" stop-color="#000" />
		</radialGradient>
		<linearGradient id={g('copper')} x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#f0b48a" />
			<stop offset="1" stop-color="#9a5a32" />
		</linearGradient>
		<radialGradient id={g('glow')} cx="0.5" cy="0.9" r="0.6">
			<stop offset="0" stop-color="#ffffff" stop-opacity="0.16" />
			<stop offset="1" stop-color="#ffffff" stop-opacity="0" />
		</radialGradient>
	</defs>
	<ellipse cx="120" cy="156" rx="96" ry="10" fill="#000" opacity="0.35" />

	{#if family === 'ahu'}
		<!-- modular air-handling unit: sections, access doors, fan inlet -->
		<polygon points="30,58 62,38 222,38 190,58" fill="url(#{g('top')})" />
		<polygon points="190,58 222,38 222,118 190,138" fill="url(#{g('side')})" />
		<rect x="30" y="58" width="160" height="80" rx="3" fill="url(#{g('metal')})" />
		{#each [70, 112, 150] as x (x)}<line x1={x} y1="58" x2={x} y2="138" stroke="#4a4946" stroke-width="2" />{/each}
		{#each [[34, 32], [74, 34], [116, 30], [154, 32]] as [x, w] (x)}
			<rect x={x} y="66" width={w} height="64" rx="2" fill="none" stroke="#8a8985" stroke-width="1.2" />
			<rect x={x + w - 7} y="92" width="3" height="12" rx="1.5" fill="#2b2a28" />
		{/each}
		<circle cx="131" cy="98" r="17" fill="url(#{g('hole')})" stroke="#2b2a28" stroke-width="2" />
		{#each blades as a (a)}<path d="M131 98 l14 -4" stroke="#8d8c88" stroke-width="2.4" stroke-linecap="round" transform="rotate({a} 131 98)" />{/each}
		<circle cx="131" cy="98" r="4" fill="#d9d8d4" />
		<rect x="30" y="136" width="160" height="6" fill="#1d1c1a" />
		<rect x="40" y="62" width="22" height="3" rx="1.5" style="fill: var(--lemon)" />
	{:else if family === 'denco'}
		<!-- precision close-control cabinet with HMI -->
		<polygon points="70,22 96,10 186,10 160,22" fill="url(#{g('top')})" />
		<polygon points="160,22 186,10 186,136 160,148" fill="url(#{g('side')})" />
		<rect x="70" y="22" width="90" height="126" rx="3" fill="url(#{g('metal')})" />
		<line x1="115" y1="22" x2="115" y2="148" stroke="#4a4946" stroke-width="2" />
		{#each Array.from({ length: 7 }, (_, i) => i) as i (i)}<line x1="76" y1={30 + i * 4} x2="154" y2={30 + i * 4} stroke="#5d5c59" stroke-width="1.4" />{/each}
		<rect x="124" y="66" width="26" height="17" rx="2" fill="#0d0c0b" />
		<rect x="127" y="69" width="20" height="11" rx="1" style="fill: var(--lemon)" opacity="0.9" />
		{#each [80, 122] as x (x)}<rect x={x + 26} y="96" width="3" height="16" rx="1.5" fill="#2b2a28" />{/each}
		<rect x="70" y="144" width="90" height="6" fill="#1d1c1a" />
	{:else if family === 'fan'}
		<!-- axial aerofoil fan: casing, guard, impeller -->
		<path d="M120 40 h70 a26 58 0 0 1 0 116 h-70 z" fill="url(#{g('side')})" />
		<ellipse cx="190" cy="98" rx="26" ry="58" fill="#3d3c3a" />
		<ellipse cx="120" cy="98" rx="62" ry="58" fill="url(#{g('metal')})" />
		<ellipse cx="120" cy="98" rx="52" ry="49" fill="url(#{g('hole')})" />
		{#each blades as a (a)}
			<path d="M120 98 C 130 80, 150 70, 160 74 C 150 84, 138 92, 120 98 z" fill="#c9c8c4" opacity="0.92" transform="rotate({a} 120 98)" />
		{/each}
		<circle cx="120" cy="98" r="11" fill="#e8e7e3" stroke="#2b2a28" stroke-width="2" />
		<ellipse cx="120" cy="98" rx="62" ry="58" fill="none" stroke="#e9e8e4" stroke-width="3" />
		<rect x="110" y="150" width="90" height="8" rx="2" fill="#1d1c1a" />
	{:else if family === 'jet'}
		<!-- reversible jet fan with silencers -->
		<rect x="40" y="70" width="160" height="56" rx="6" fill="url(#{g('metal')})" />
		{#each [70, 170] as x (x)}<rect x={x - 3} y="70" width="6" height="56" fill="#5d5c59" />{/each}
		<ellipse cx="40" cy="98" rx="14" ry="28" fill="#2b2a28" />
		<ellipse cx="40" cy="98" rx="10" ry="22" fill="url(#{g('hole')})" />
		<ellipse cx="200" cy="98" rx="14" ry="28" fill="url(#{g('side')})" />
		<rect x="96" y="54" width="48" height="16" rx="3" fill="#2b2a28" />
		<rect x="104" y="58" width="12" height="4" rx="2" style="fill: var(--lemon)" />
	{:else}
		<!-- fin-and-tube coil with copper return bends -->
		<polygon points="40,40 62,26 202,26 180,40" fill="url(#{g('top')})" />
		<rect x="40" y="40" width="140" height="100" fill="url(#{g('metal')})" />
		{#each fins as i (i)}<line x1={44 + i * 4} y1="42" x2={44 + i * 4} y2="138" stroke="#8a8985" stroke-width="1" />{/each}
		<polygon points="180,40 202,26 202,126 180,140" fill="url(#{g('side')})" />
		{#each Array.from({ length: 6 }, (_, i) => i) as i (i)}
			<path d="M184 {48 + i * 15} q14 0 14 7 q0 7 -14 7" fill="none" stroke="url(#{g('copper')})" stroke-width="4" stroke-linecap="round" />
		{/each}
		<rect x="30" y="46" width="10" height="88" rx="3" fill="url(#{g('copper')})" />
		<rect x="40" y="138" width="140" height="6" fill="#1d1c1a" />
	{/if}
</svg>

<style>
	.art {
		display: block;
		overflow: visible;
	}
</style>
