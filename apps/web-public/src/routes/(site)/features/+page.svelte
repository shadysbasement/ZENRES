<script lang="ts">
	import Seo from '$lib/seo/Seo.svelte';
	import { reveal } from '$design/motion';
	import { APP_URL } from '$lib/auth';
	import { pilotHref } from '$lib/content';

	type Item = { title: string; detail: string; demo?: string };
	const groups: { label: string; state: string; intro: string; items: Item[] }[] = [
		{
			label: 'Try now',
			state: 'Sample workspace',
			intro: 'Simulated data for a fictional cooling manufacturer. Nothing you do there touches a real plant, and no account is needed.',
			items: [
				{ title: 'Work orders and build stages', detail: 'An engineering-to-dispatch board with unit counts and stage moves for sample cooling orders.', demo: '/production' },
				{ title: 'Factory test records', detail: 'Sample coil, fan, controls and casing tests with pass/fail and first-pass yield.', demo: '/quality' },
				{ title: 'Unit passport', detail: 'One sample serial linked to materials, tests and dispatch. Marked as a sample, not a real product record.', demo: '/carbon' },
				{ title: 'Dispatch and site handover', detail: 'Sample shipments and site assembly steps.', demo: '/dispatch' },
				{ title: 'Factory twin', detail: 'A 3D layout of a fictional plant driven by simulated readings.', demo: '/twin' },
				{ title: 'Export and carbon previews', detail: 'Sample CBAM comparisons, QR passports and export document maps on the public site.' }
			]
		},
		{
			label: 'Built, not yet pilot-ready',
			state: 'Code exists, not launched',
			intro: 'Pilot-ready means a real customer workspace can import, edit with permissions, keep, restore and export its data, with a named support owner. Nothing below meets that bar yet; a first pilot is how each one gets there.',
			items: [
				{ title: 'Sign-in and two-factor', detail: 'Email codes, Google sign-in and authenticator-app 2FA work on the live site. Customer workspaces behind them still show sample data.' },
				{ title: 'Tally CSV import', detail: 'Parsing and duplicate protection are written and tested. It has not been run against a customer’s books.' },
				{ title: 'Carbon and QR services', detail: 'Calculation, export and QR look-up services exist. Methods, factors and access rules still need review with a customer.' },
				{ title: 'Support tickets', detail: 'Account-based tickets and callback requests exist. Support is by email for now; there is no staffed chat or phone line.' }
			]
		},
		{
			label: 'Planned',
			state: 'Not built yet',
			intro: 'These need customer validation, partners or production infrastructure first. We only commit dates once a pilot depends on them.',
			items: [
				{ title: 'Revision-controlled BOM and routing', detail: 'Engineering revision, BOM control and approvals tied to each work order and serial.' },
				{ title: 'Customer test templates', detail: 'Your limits, instrument calibration references, operator sign-off, witness tests and rework disposition.' },
				{ title: 'Data import with reconciliation', detail: 'One agreed CSV or ERP path with mapping, validation, duplicate handling and a reconciliation report.' },
				{ title: 'Machine, BMS and test-bench connectors', detail: 'OPC UA, Modbus, BACnet or MQTT feeds. The sample workspace simulates these; none are connected to a real plant.' },
				{ title: 'Roles, audit log and recovery', detail: 'Per-role permissions, an audit history, tested backup and restore, and full data export.' },
				{ title: 'Export automation', detail: 'Costing, T&A plans, shipping documents, payment and incentive tracking. Only steps a customer validates will be built.' },
				{ title: 'Business verification and payments', detail: 'No GSTIN, PAN or IEC verification and no checkout. Pilot fees are invoiced under a written agreement.' },
				{ title: 'FreightLink network', detail: 'A concept preview only. No carriers are onboarded and nothing can be booked.' }
			]
		}
	];
</script>

<Seo title="ZENRES Feature status | What works today" description="What you can try in the ZENRES sample workspace, what is built but not yet pilot-ready, and what is planned. No feature is claimed as live before it is." path="/features" />

<div class="container-wide feature-page">
	<header class="intro">
		<span class="eyebrow" use:reveal>Product / Feature status</span>
		<h1 use:reveal={{ delay: 80 }}>What works today.<br /><span>And what doesn’t yet.</span></h1>
		<p use:reveal={{ delay: 160 }}>ZENRES is pre-launch. This page is the single source for what you can use, what is built but unproven, and what is still planned. If another page disagrees with this one, this one is right; tell us at support@zenres.in.</p>
		<div class="actions" use:reveal={{ delay: 220 }}>
			<a class="btn btn-primary btn-lg" href="{APP_URL}/dashboard">Explore the sample workspace <span aria-hidden="true">↗</span></a>
			<a class="btn btn-lg" href={pilotHref('features')}>Request a pilot conversation</a>
		</div>
	</header>

	<div class="groups">
		{#each groups as group, gi (group.label)}
			<section class="group" aria-labelledby={`group-${gi}`}>
				<div class="group-heading" use:reveal>
					<div><span class="eyebrow">0{gi + 1} / {group.label}</span><h2 id={`group-${gi}`}>{group.state}</h2></div>
					<p>{group.intro}</p>
				</div>
				<div class="grid">
					{#each group.items as item, i (item.title)}
						<article class="card feature" use:reveal={{ delay: i * 55 }}>
							<span class="number">0{i + 1}</span>
							<h3>{item.title}</h3>
							<p>{item.detail}</p>
							{#if item.demo}<a class="demo link-u" href="{APP_URL}{item.demo}">Open in sample workspace ↗</a>{/if}
						</article>
					{/each}
				</div>
			</section>
		{/each}
	</div>
	<p class="footnote">Updated as features move between stages. Sample records and illustrative estimates are not customer results.</p>
</div>

<style>
	.feature-page { padding-top: clamp(128px, 15vw, 190px); padding-bottom: 40px; }
	.intro { max-width: 1020px; }
	h1 { margin-top: 20px; font-size: var(--fs-display); letter-spacing: var(--tracking-display); line-height: .98; color: var(--ink-primary); }
	h1 span { color: var(--zr-steel); }
	.intro > p { max-width: 72ch; margin-top: 30px; font-size: clamp(1rem, 2vw, 1.25rem); line-height: 1.55; }
	.actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 30px; }
	.groups { margin-top: clamp(72px, 9vw, 120px); }
	.group { padding-block: 46px 58px; border-top: var(--hairline); }
	.group-heading { display: flex; justify-content: space-between; align-items: end; gap: 30px; margin-bottom: 28px; }
	.group-heading > div { flex: 1; }
	.group-heading h2 { margin-top: 12px; color: var(--ink-primary); font-size: var(--fs-h1); letter-spacing: var(--tracking-display); }
	.group-heading p { max-width: 50ch; font-size: var(--fs-sm); line-height: 1.6; }
	.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--gap); }
	.feature { min-height: 210px; padding: 22px; display: flex; flex-direction: column; align-items: flex-start; transition: transform 400ms var(--ease-expo), box-shadow 400ms var(--ease-out); }
	.feature:hover { transform: translateY(-5px); box-shadow: 0 14px 38px #53668a12; }
	.number { font: 12px var(--font-mono); color: var(--brand-emerald); }
	.feature h3 { margin-top: 30px; font-size: 1.2rem; color: var(--ink-primary); }
	.feature p { margin-top: 8px; font-size: var(--fs-sm); line-height: 1.55; }
	.demo { margin-top: auto; padding-top: 14px; font-size: var(--fs-xs); font-weight: 600; color: var(--ink-primary); }
	.footnote { border-top: var(--hairline); padding-top: 24px; font-size: var(--fs-xs); color: var(--ink-muted); }
	@media (max-width: 1000px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	@media (max-width: 650px) { .group-heading { display: block; } .group-heading p { margin-top: 12px; } .grid { grid-template-columns: 1fr; } .feature { min-height: 0; } }
</style>
