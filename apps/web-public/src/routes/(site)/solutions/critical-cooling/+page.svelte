<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import SplitText from '$design/components/SplitText.svelte';
	import { reveal } from '$design/motion';
	import SectionHead from '$lib/components/SectionHead.svelte';
	import { APP_URL } from '$lib/auth';
	import { pilotHref } from '$lib/content';

	const roles = [
		['Operations', 'See every work order’s stage and what is blocking it, without chasing the floor.'],
		['Quality', 'Test results against limits, rework and retest in one place, per serial.'],
		['Engineering', 'Know which drawing and BOM revision each unit was built to.'],
		['Supply chain', 'Material and lot references linked to the units they went into.'],
		['Service', 'Start installed-base work from the unit’s own record and handover pack.']
	];

	const equipment = ['Air handling units (AHU)', 'Fan wall units (FWU)', 'CRAH / CRAC units', 'Coolant distribution units (CDU)', 'Chilled-water coils', 'Close-control units'];

	const journey = [
		['Approved drawing and BOM revision', 'The work order points to the exact revision released by engineering.'],
		['Procurement', 'Bought-in items such as fans, coils and controllers are referenced by part and lot.'],
		['Fabrication', 'Casing and frame stages, with who moved the unit and when.'],
		['Assembly', 'Fans, coils, controls and wiring fitted against the revision.'],
		['Factory acceptance test', 'Airflow, pressure, leak, electrical safety and controls checks against agreed limits, with instrument and sign-off.'],
		['Serial passport', 'The serial is linked to revision, materials, test results and any deviations.'],
		['Dispatch', 'Packing, shipment and proof of delivery.'],
		['Installation and acceptance', 'Site assembly, commissioning record and customer acceptance close the handover pack.']
	];

	const evidence = ['Drawing and BOM revision', 'Material lot', 'Test result and limits', 'Instrument calibration reference', 'Operator and witness sign-off', 'Deviation and rework', 'Photos and documents', 'Dispatch record', 'Commissioning record'];

	const integrations: [string, string][] = [
		['ERP or Tally', 'CSV export first, set up in the pilot. A direct sync comes later.'],
		['Test benches', 'Results entered or imported from files at first. Direct bench capture is planned.'],
		['BMS, OPC UA, Modbus', 'Simulated in the sample workspace. Not connected to any real plant yet.'],
		['Document storage', 'Planned. The sample workspace does not store real files.'],
		['Service systems', 'Planned, after a pilot proves the handover pack is useful.']
	];
</script>

<Seo
	title="ZENRES for critical cooling equipment OEMs"
	description="For OEMs building AHUs, fan walls, CRAH/CRAC units, CDUs and coils: work orders, factory tests, serial records and handover packs. Sample demo and pilot."
	path="/solutions/critical-cooling"
/>

<section class="head container-wide">
	<span class="eyebrow" use:reveal>Solutions / Critical cooling equipment</span>
	<SplitText tag="h1" class="s-title" lines={[[{ text: 'Every unit,' }], [{ text: 'tested and traceable.', accent: true }]]} />
	<p class="lede" use:reveal={{ delay: 200 }}>
		For operations, quality, engineering, supply chain and service teams at OEMs building critical cooling equipment. ZENRES takes one order
		from approved engineering package to a tested, serialised unit with a handover pack your customer can accept.
	</p>
	<div class="ctas" use:reveal={{ delay: 260 }}>
		<a class="btn btn-primary btn-lg" href={pilotHref('cooling-hero', 'critical-cooling')}>Request a pilot conversation <span class="arrow">→</span></a>
		<a class="btn btn-lg" href="{APP_URL}/production">Explore the sample cooling order <span aria-hidden="true">↗</span></a>
	</div>
	<ul class="chips" aria-label="Equipment">
		{#each equipment as e (e)}<li>{e}</li>{/each}
	</ul>
</section>

<section class="section container-wide">
	<SectionHead index="01" label="Who it is for" title="One record," serif="five teams.">
		Missed build milestones, test results in scattered files, weak traceability and slow customer acceptance usually have the same cause:
		no single record per unit.
	</SectionHead>
	<div class="roles">
		{#each roles as [r, d], i (r)}
			<div class="card role" use:reveal={{ delay: i * 50 }}><h3>{r}</h3><p>{d}</p></div>
		{/each}
	</div>
</section>

<section class="section container-wide">
	<SectionHead index="02" label="One example order" title="Drawing to" serif="site acceptance.">
		The sample workspace follows a fictional order through these steps. A pilot uses your own fields, limits and sign-offs.
	</SectionHead>
	<ol class="journey">
		{#each journey as [t, d], i (t)}
			<li use:reveal={{ delay: i * 40 }}><span class="mono">{String(i + 1).padStart(2, '0')}</span><div><h3>{t}</h3><p>{d}</p></div></li>
		{/each}
	</ol>
</section>

<section class="section container-wide split">
	<div>
		<SectionHead index="03" label="Evidence" title="What the handover" serif="pack holds.">
			Each item is tied to the unit’s serial, so a customer or auditor can follow it back to the revision it was built to.
		</SectionHead>
		<ul class="evidence">
			{#each evidence as e (e)}<li>{e}</li>{/each}
		</ul>
	</div>
	<div>
		<SectionHead index="04" label="Integrations" title="Now versus" serif="later.">
			We don’t claim a live connector until it has been validated with a customer.
		</SectionHead>
		<dl class="integrations">
			{#each integrations as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}
		</dl>
	</div>
</section>

<section class="section container-wide pilot">
	<div class="card pilot-card" use:reveal>
		<span class="eyebrow">Pilot scope</span>
		<h2>One plant. One product family. One or two workflows.</h2>
		<p>
			A fixed number of historical or live work orders, named success measures, such as time from engineering release to test pack, test
			record completeness or rework closure time, and a decision date agreed with your sponsor before we start.
		</p>
		<div class="ctas">
			<a class="btn btn-primary btn-lg" href={pilotHref('cooling-pilot', 'critical-cooling')}>Request a pilot conversation <span class="arrow">→</span></a>
			<a class="btn btn-lg" href="/pricing">How pilots work</a>
		</div>
	</div>
	<p class="note">
		The sample workspace uses simulated data for a fictional manufacturer, inspired by public industry workflows. It does not represent or
		imply a relationship with any real company.
	</p>
</section>

<style>
	.head { padding-top: clamp(128px, 15vw, 180px); padding-bottom: 40px; display: flex; flex-direction: column; gap: 24px; }
	:global(.s-title) { font-size: var(--fs-display); letter-spacing: var(--tracking-display); line-height: 0.98; }
	.lede { max-width: 70ch; font-size: clamp(1rem, 2vw, 1.25rem); line-height: 1.55; }
	.ctas { display: flex; flex-wrap: wrap; gap: 10px; }
	.chips { list-style: none; padding: 0; margin: 8px 0 0; display: flex; flex-wrap: wrap; gap: 8px; }
	.chips li { padding: 6px 12px; border: var(--hairline); border-radius: 999px; font-size: var(--fs-xs); color: var(--ink-primary); }
	.section { padding-block: clamp(56px, 8vw, 110px); }
	.roles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--gap); }
	.role { padding: 22px; }
	.role h3 { font-size: 1.1rem; color: var(--ink-primary); }
	.role p { margin-top: 8px; font-size: var(--fs-sm); line-height: 1.55; }
	.journey { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: clamp(24px, 4vw, 64px); border-top: var(--hairline); }
	.journey li { display: flex; gap: 18px; padding: 20px 0; border-bottom: var(--hairline); }
	.journey .mono { font: 12px var(--font-mono); color: var(--brand-emerald); padding-top: 4px; }
	.journey h3 { font-size: 1.1rem; color: var(--ink-primary); }
	.journey p { margin-top: 4px; font-size: var(--fs-sm); line-height: 1.55; }
	.split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(32px, 5vw, 80px); }
	.evidence { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
	.evidence li { padding: 12px 14px; border: var(--hairline); border-radius: 10px; font-size: var(--fs-sm); color: var(--ink-primary); }
	.integrations { margin: 0; border-top: var(--hairline); }
	.integrations div { display: grid; grid-template-columns: 180px 1fr; gap: 16px; padding: 14px 0; border-bottom: var(--hairline); }
	.integrations dt { font-weight: 600; color: var(--ink-primary); }
	.integrations dd { margin: 0; font-size: var(--fs-sm); line-height: 1.55; }
	.pilot-card { padding: clamp(28px, 4vw, 56px); display: flex; flex-direction: column; gap: 16px; align-items: flex-start; }
	.pilot-card h2 { font-size: var(--fs-h1); letter-spacing: var(--tracking-display); color: var(--ink-primary); max-width: 22ch; }
	.pilot-card p { max-width: 70ch; line-height: 1.6; }
	.note { margin-top: 24px; font-size: var(--fs-xs); color: var(--ink-muted); max-width: 80ch; }
	@media (max-width: 1100px) { .roles { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
	@media (max-width: 800px) { .journey, .split, .evidence { grid-template-columns: 1fr; } .roles { grid-template-columns: repeat(2, minmax(0, 1fr)); } .integrations div { grid-template-columns: 1fr; gap: 4px; } }
	@media (max-width: 520px) { .roles { grid-template-columns: 1fr; } }
</style>
