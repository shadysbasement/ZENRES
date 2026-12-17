<script lang="ts">
	import { onMount } from 'svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import ThemeToggle from '$lib/components/ThemeToggle.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { plant } from '$lib/demo/store.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { ORG, TEAM } from '$lib/demo/data';

	let lowPower = $state(false);
	let confirmReset = $state(false);
	onMount(() => (lowPower = localStorage.getItem('zr-twin-lowpower') === '1'));
	function setLow(v: boolean) {
		lowPower = v;
		localStorage.setItem('zr-twin-lowpower', v ? '1' : '0');
		plant.toast(v ? 'Twin will open as the 2D plan' : 'Twin will open in 3D');
	}
	function exportData() {
		plant.save();
		const sample = JSON.parse(localStorage.getItem('zenres-sample-oem-v1') ?? '{}');
		const blob = new Blob([JSON.stringify({ ...sample, sampleDisclosure: 'Simulated sample data — fictional company, not a live plant. Inspired by public industry workflows; no endorsement implied.' }, null, 2)], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `zenres-sample-oem-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(a.href);
	}
	const INTEGRATIONS = [
		{ name: 'BACnet IP / MS/TP gateway', what: 'sample AHU controllers, CCU lab chamber, office BMS', status: 'Simulated', tone: 'pill-violet' },
		{ name: 'Modbus TCP / RTU', what: 'Press brakes, fin press, hairpin bender, leak-test tank, energy meters', status: 'Simulated', tone: 'pill-violet' },
		{ name: 'OPC UA', what: 'Amada AE 2510 NT turret punch', status: 'Simulated', tone: 'pill-violet' },
		{ name: 'MQTT edge broker', what: 'Shop-floor PM2.5 and wireless sensors', status: 'Simulated', tone: 'pill-violet' },
		{ name: 'Sample telemetry cloud', what: 'Fleet telemetry for installed units', status: 'Needs credentials', tone: '' },
		{ name: 'ERP (orders, stock, GRN)', what: 'Work orders, BOMs, purchase requests', status: 'Needs credentials', tone: '' },
		{ name: 'Email & WhatsApp alerts', what: 'Breakdowns, failed tests, safety observations', status: 'Not configured', tone: '' }
	];
	const ACCESS = { admin: 'pill-accent', supervisor: 'pill-violet', operator: 'pill-cyan', viewer: '' } as const;
</script>

<PageHeader title="Settings" sub="Appearance, twin performance, integrations, team access and the sample data behind this workspace." />

<div class="g2">
	<div class="panel">
		<div class="panel-head"><div><h3>Appearance</h3><p>Light, dark, or follow your device</p></div></div>
		<ThemeToggle full />
		<div class="swatches">
			<div class="sw light" class:on={theme.resolved === 'light'}><span></span><span></span><span></span><b>Light</b></div>
			<div class="sw dark" class:on={theme.resolved === 'dark'}><span></span><span></span><span></span><b>Dark</b></div>
		</div>
		<p class="fine">The digital twin switches to a night-shift look in the dark theme — emissive bay lights, lit façade glazing and glowing andons.</p>
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>Digital twin</h3><p>Performance on this device</p></div></div>
		<label class="toggle"><input type="checkbox" checked={lowPower} onchange={(e) => setLow(e.currentTarget.checked)} /><span><b>Low-power mode</b><small>Open the twin as the 2D sample plan instead of WebGL. Useful on shop-floor tablets.</small></span></label>
		<label class="toggle"><input type="checkbox" checked={theme.reducedMotion} disabled /><span><b>Reduced motion</b><small>Follows your device setting — freezes cranes, fans and vehicles in the twin.</small></span></label>
	</div>
</div>

<div class="panel flush" style="margin-top:16px">
	<div class="panel-head pad"><div><h3>Integrations</h3><p>These connector feeds are simulated examples; no plant systems are connected.</p></div></div>
	<div class="table-wrap">
		<table class="table">
			<thead><tr><th>Connector</th><th>Carries</th><th>Status</th></tr></thead>
			<tbody>
				{#each INTEGRATIONS as i (i.name)}
					<tr><td><strong>{i.name}</strong></td><td>{i.what}</td><td><span class="pill {i.tone}">{i.status}</span></td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<div class="split" style="margin-top:16px">
	<div class="panel flush">
		<div class="panel-head pad"><div><h3>Team & access</h3><p>Sample team roles for {ORG.name} {ORG.parent}</p></div></div>
		<div class="table-wrap">
			<table class="table">
				<thead><tr><th>Person</th><th>Role</th><th>Area</th><th>Shift</th><th>Access</th></tr></thead>
				<tbody>
					{#each TEAM as p (p.id)}
						<tr>
							<td><div class="row"><span class="av">{p.initials}</span><strong>{p.name}</strong></div></td>
							<td>{p.role}</td>
							<td class="fine">{p.area}</td>
							<td>{p.shift === 'G' ? 'General' : `Shift ${p.shift}`}</td>
							<td><span class="pill {ACCESS[p.access]}">{p.access}</span></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="fine pad2">All people and roles are fictional examples.</p>
	</div>
	<div class="panel">
		<div class="panel-head"><div><h3>Sample data</h3><p>Everything you change is saved in this browser</p></div></div>
		<div class="stack">
			<button class="btn" onclick={exportData}><Icon name="download" size={14} /> Export workspace data (JSON)</button>
			{#if confirmReset}
				<div class="confirm">
					<p>Restore the original sample seed? Orders, tests, tickets and observations you added in this browser will be removed.</p>
					<div class="row"><button class="btn btn-danger" onclick={() => { plant.reset(); confirmReset = false; }}>Yes, restore seed</button><button class="btn" onclick={() => (confirmReset = false)}>Cancel</button></div>
				</div>
			{:else}
				<button class="btn btn-danger" onclick={() => (confirmReset = true)}><Icon name="x" size={14} /> Reset demo data</button>
			{/if}
			<p class="fine">Sites, geometry, equipment, credentials, standards, orders, readings, tests, and people are fictional sample data.</p>
		</div>
	</div>
</div>

<style>
	.pad {
		padding: 18px 20px 0;
	}
	.pad2 {
		padding: 12px 20px 16px;
	}
	.swatches {
		display: flex;
		gap: 12px;
		margin: 16px 0 12px;
	}
	.sw {
		width: 150px;
		padding: 10px;
		border-radius: 12px;
		border: 2px solid var(--border);
		display: grid;
		grid-template-columns: 1fr 2fr;
		grid-template-rows: 12px 12px 16px;
		gap: 5px;
	}
	.sw.on {
		border-color: var(--accent);
	}
	.sw span:nth-child(1) {
		grid-row: 1 / 3;
		border-radius: 5px;
	}
	.sw span {
		border-radius: 4px;
	}
	.sw b {
		grid-column: 1 / 3;
		font-size: 12px;
	}
	.sw.light {
		background: #eef1f5;
		color: #0f1b2d;
	}
	.sw.light span:nth-child(1) {
		background: #0f1b2d;
	}
	.sw.light span:nth-child(2),
	.sw.light span:nth-child(3) {
		background: #fff;
	}
	.sw.dark {
		background: #0a1018;
		color: #e9eff7;
	}
	.sw.dark span:nth-child(1) {
		background: #070c13;
	}
	.sw.dark span:nth-child(2),
	.sw.dark span:nth-child(3) {
		background: #142030;
	}
	.toggle {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		padding: 12px 0;
		border-bottom: 1px solid var(--border);
		cursor: pointer;
	}
	.toggle:last-child {
		border-bottom: 0;
	}
	.toggle input {
		margin-top: 3px;
		accent-color: var(--accent);
	}
	.toggle span {
		display: flex;
		flex-direction: column;
	}
	.toggle b {
		color: var(--text);
		font-size: 13px;
	}
	.toggle small {
		color: var(--muted);
		font-size: 12px;
	}
	.av {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font-size: 10.5px;
		font-weight: 700;
		color: #fff;
		background: linear-gradient(135deg, #2a6fe0, #0f9db3);
	}
	.confirm {
		padding: 12px;
		border-radius: 12px;
		background: var(--alert-soft);
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-size: 12.5px;
		color: var(--text);
	}
</style>
