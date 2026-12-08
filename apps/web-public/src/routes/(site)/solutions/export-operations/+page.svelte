<script lang="ts">
	import { onMount } from 'svelte';
	import Seo from '$lib/seo/Seo.svelte';
	import SplitText from '$design/components/SplitText.svelte';
	import { reveal } from '$design/motion';
	import DocChaos from '$lib/components/DocChaos.svelte';
	import Journey3D from '$lib/components/Journey3D.svelte';
	import ExportFlow from '$lib/components/ExportFlow.svelte';
	import DomesticFlow from '$lib/components/DomesticFlow.svelte';
	import PillarTabs from '$lib/components/PillarTabs.svelte';
	import FreightCorridor from '$lib/components/FreightCorridor.svelte';
	import QrPassportDemo from '$lib/components/QrPassportDemo.svelte';
	import SectionHead from '$lib/components/SectionHead.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { DISCLAIMERS, pilotHref } from '$lib/content';

	const domestic = $derived(ui.mode === 'domestic');

	onMount(() => {
		ui.initMode(new URLSearchParams(location.search));
		ui.ready = true;
	});

	const status = [
		['Try now', 'Sample previews on this page: document map, carbon and CBAM comparisons, QR passports. All on sample data.'],
		['In a pilot', 'A document checklist and handoff view for the export orders in your pilot, set up with your team.'],
		['Roadmap', 'Automated shipping documents, bank and customs integration, payment and incentive tracking. Built only once customers validate each step.']
	];
</script>

<Seo
	title="ZENRES Export operations | Checklist and previews"
	description="Export workflows for Indian manufacturers: a document checklist and handoff view in pilots, plus carbon and QR previews. Automation is on the roadmap."
	path="/solutions/export-operations"
/>

<section class="head container-wide">
	<span class="eyebrow" use:reveal>Solutions / Export operations</span>
	<SplitText tag="h1" class="s-title" lines={[[{ text: 'Orders that' }], [{ text: 'cross a border.', accent: true }]]} />
	<p class="lede" use:reveal={{ delay: 200 }}>
		Export is a workflow on top of the plant record, not a separate product. Here is what you can try today, what a pilot covers and what is
		still on the roadmap.
	</p>
	<div class="ctas" use:reveal={{ delay: 260 }}>
		<a class="btn btn-primary btn-lg" href={pilotHref('export-hero', 'export')}>Request a pilot conversation <span class="arrow">→</span></a>
		<a class="btn btn-lg" href="/features">Feature status</a>
	</div>
	<div class="status">
		{#each status as [k, v], i (k)}
			<div class="card" use:reveal={{ delay: 300 + i * 60 }}><span class="eyebrow">{k}</span><p>{v}</p></div>
		{/each}
	</div>
	<div class="mode" role="group" aria-label="Where the order ships">
		<span>Order ships</span>
		<button type="button" class:active={!domestic} aria-pressed={!domestic} onclick={() => ui.setMode('international')}>Abroad</button>
		<button type="button" class:active={domestic} aria-pressed={domestic} onclick={() => ui.setMode('domestic')}>Within India</button>
	</div>
</section>

{#if domestic}
	<DomesticFlow />
{:else}
	<DocChaos />
	<Journey3D />
	<ExportFlow />
{/if}

<section class="section container-wide" id="platform">
	<SectionHead index="03" label="Previews" title="Carbon, records" serif="and passports.">
		Interactive previews on sample data. Calculations are illustrative and are not independent verification.
	</SectionHead>
	<PillarTabs mode={ui.mode} />
</section>

<section class="section container-wide" id="traceability">
	<SectionHead index="04" label="Batch passport preview" title="One container." serif="Every batch inside it.">
		Interactive demo: sample container ZV-001 links to production batches A-101, A-102 and A-103. Each scanner view previews role-based visibility.
	</SectionHead>
	<QrPassportDemo />
</section>

<section class="section container-wide" id="freightlink">
	<SectionHead index="05" label="FreightLink · concept" title="No empty" serif="kilometres.">
		A concept preview, not an operating network: no carriers are onboarded and nothing can be booked.
		<a class="link-u" href="/freightlink">Read about the concept</a>.
	</SectionHead>
	<FreightCorridor />
	<p class="section-note">{DISCLAIMERS.reporting}</p>
</section>

<style>
	.head { padding-top: clamp(128px, 15vw, 180px); padding-bottom: 40px; display: flex; flex-direction: column; gap: 24px; }
	:global(.s-title) { font-size: var(--fs-display); letter-spacing: var(--tracking-display); line-height: 0.98; }
	.lede { max-width: 70ch; font-size: clamp(1rem, 2vw, 1.25rem); line-height: 1.55; }
	.ctas { display: flex; flex-wrap: wrap; gap: 10px; }
	.status { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--gap); margin-top: 16px; }
	.status .card { padding: 20px; }
	.status p { margin-top: 8px; font-size: var(--fs-sm); line-height: 1.55; }
	.mode { display: inline-flex; align-items: center; gap: 4px; align-self: flex-start; padding: 4px 4px 4px 14px; border-radius: 999px; background: var(--surface-subtle); border: 1px solid var(--border-hairline); font-size: var(--fs-xs); }
	.mode span { margin-right: 8px; color: var(--ink-muted); }
	.mode button { height: 30px; padding: 0 14px; border-radius: 999px; font-weight: 600; color: var(--ink-muted); }
	.mode button.active { background: #111111; color: #f5f5f6; }
	.section { padding-block: clamp(56px, 8vw, 110px); }
	.section-note { margin-top: 24px; font-size: var(--fs-xs); color: var(--ink-muted); }
	@media (max-width: 800px) { .status { grid-template-columns: 1fr; } }
</style>
