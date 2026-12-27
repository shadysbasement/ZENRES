<script lang="ts">
	import type { Campaign } from './campaign';
	import {
		campaignsCsv,
		optimizeCampaigns,
		portfolioSummary,
		simulateOptimization
	} from './campaign-analytics';

	let { rows, now }: { rows: Campaign[]; now: number } = $props();

	let totalBudget = $state<number>(5000);
	let maxSharePct = $state<number>(70);
	let includeEnded = $state(false);

	let simCampaignId = $state('');
	let simSpend = $state<number>(1000);
	let simViews = $state<number>(500);
	let simCvrPct = $state<number>(2);

	const money = (v: number) =>
		v.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
	const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)}%`);

	const summary = $derived(portfolioSummary(rows, now));
	const allocation = $derived(
		Number.isFinite(totalBudget) && totalBudget > 0
			? optimizeCampaigns(rows, totalBudget, {
					includeInactive: includeEnded,
					maxSharePct: Number.isFinite(maxSharePct) ? maxSharePct : 100,
					now
				})
			: null
	);
	const shareCapNote = $derived(
		Number.isFinite(maxSharePct) && (maxSharePct < 10 || maxSharePct > 100)
			? 'Max share per campaign is clamped between 10% and 100%.'
			: ''
	);

	const selectedCampaign = $derived(
		rows.find((c) => c.id === simCampaignId) ?? rows[0] ?? null
	);

	const simulation = $derived(
		selectedCampaign &&
			Number.isFinite(simSpend) &&
			Number.isFinite(simViews) &&
			Number.isInteger(simViews) &&
			Number.isFinite(simCvrPct)
			? simulateOptimization(selectedCampaign, simSpend, simViews, simCvrPct)
			: null
	);

	function exportCsv() {
		if (!rows.length) return;
		const csv = campaignsCsv(rows, now);
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = 'zenres-campaigns-report.csv';
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 10000);
	}
</script>

<section class="analytics">
	<div class="head">
		<div>
			<h4>Sales analytics &amp; ROI</h4>
			<p class="fine">
				Computed locally from recorded sales and your entered spend/costs. Preview views are included.
			</p>
		</div>
		<button class="btn" type="button" onclick={exportCsv}>Export CSV report</button>
	</div>

	<div class="kpis">
		<div><span>CTR (interest / view)</span><strong>{pct(summary.ctrPct)}</strong></div>
		<div><span>CVR (sales / view)</span><strong>{pct(summary.cvrPct)}</strong></div>
		<div><span>Entered spend</span><strong>{summary.campaignsWithSpend ? money(summary.spend) : '—'}</strong></div>
		<div><span>ROAS</span><strong>{summary.roas === null ? '—' : `${summary.roas.toFixed(2)}×`}</strong></div>
		<div><span>CPA</span><strong>{summary.cpa === null ? '—' : money(summary.cpa)}</strong></div>
		<div>
			<span>Known net profit</span>
			<strong class:neg={summary.netProfitKnown !== null && summary.netProfitKnown < 0}>
				{summary.netProfitKnown === null ? '—' : money(summary.netProfitKnown)}
			</strong>
		</div>
		<div>
			<span>Portfolio ROI</span>
			<strong class:neg={summary.roiPct !== null && summary.roiPct < 0}>
				{pct(summary.roiPct)}
			</strong>
		</div>
	</div>

	{#if summary.campaignsWithCost < summary.totalCampaigns}
		<p class="fine">
			{summary.campaignsWithCost} of {summary.totalCampaigns} campaigns have unit cost entered.
			Portfolio ROI stays hidden until every campaign has cost data.
		</p>
	{/if}

	<details>
		<summary>Budget allocation simulation (offline)</summary>
		<p class="fine">
			Assumption-based local guide using entered margins, spend and engagement. Does not guarantee future sales.
		</p>
		<div class="controls">
			<label>
				Total budget (₹)
				<input type="number" min="1" step="0.01" bind:value={totalBudget} />
			</label>
			<label>
				Max share per campaign (%)
				<input type="number" min="10" max="100" step="5" bind:value={maxSharePct} />
			</label>
			<label class="inline">
				<input type="checkbox" bind:checked={includeEnded} />
				Include inactive
			</label>
		</div>

		{#if shareCapNote}
			<p class="fine">{shareCapNote}</p>
		{/if}
		{#if allocation}
			<div class="table-wrap">
				<table class="table">
					<thead>
						<tr>
							<th>Campaign</th>
							<th>Bucket</th>
							<th class="r">Allocated</th>
							<th class="r">Share</th>
							<th>Reason</th>
						</tr>
					</thead>
					<tbody>
						{#each allocation.rows as row (row.id)}
							<tr>
								<td><strong>{row.title}</strong></td>
								<td><span class="pill">{row.bucket.replace('_', ' ')}</span></td>
								<td class="r num">{money(row.allocated)}</td>
								<td class="r num">{row.sharePct.toFixed(1)}%</td>
								<td class="fine">{row.reason}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			{#if allocation.unallocated > 0}
				<p class="fine">
					Unallocated reserve: <strong>{money(allocation.unallocated)}</strong> (due to share cap or ineligible campaigns).
				</p>
			{/if}
		{:else}
			<p class="fine">Enter a positive total budget in INR to simulate allocation.</p>
		{/if}
	</details>

	<details>
		<summary>What-if campaign simulator</summary>
		<p class="fine">
			Test hypothetical spend, views and conversion rate against a campaign’s price and entered unit cost.
		</p>
		<div class="controls">
			<label>
				Campaign
				<select
					class="select"
					value={selectedCampaign?.id ?? ''}
					onchange={(e) => (simCampaignId = e.currentTarget.value)}
				>
					{#each rows as c (c.id)}
						<option value={c.id}>{c.title} ({money(c.price)})</option>
					{/each}
				</select>
			</label>
			<label>
				Hypothetical spend (₹)
				<input type="number" min="0" step="50" bind:value={simSpend} />
			</label>
			<label>
				Expected views
				<input type="number" min="0" max="10000000" step="1" bind:value={simViews} />
			</label>
			<label>
				Expected CVR (%)
				<input type="number" min="0" max="100" step="0.1" bind:value={simCvrPct} />
			</label>
		</div>

		{#if simulation}
			<div class="kpis">
				<div><span>Projected units</span><strong>{simulation.expectedUnits} ({simulation.expectedUnitsExact})</strong></div>
				<div><span>Projected revenue</span><strong>{money(simulation.expectedRevenue)}</strong></div>
				<div>
					<span>Projected net profit</span>
					<strong class:neg={simulation.expectedNetProfit !== null && simulation.expectedNetProfit < 0}>
						{simulation.expectedNetProfit === null ? 'Add unit cost' : money(simulation.expectedNetProfit)}
					</strong>
				</div>
				<div><span>Projected ROAS</span><strong>{simulation.expectedRoas === null ? '—' : `${simulation.expectedRoas.toFixed(2)}×`}</strong></div>
				<div><span>Projected ROI</span><strong>{pct(simulation.expectedRoiPct)}</strong></div>
				<div>
					<span>Break-even CVR</span>
					<strong>{simulation.breakEvenCvrPct === null ? 'Unreachable' : `${simulation.breakEvenCvrPct.toFixed(2)}%`}</strong>
				</div>
			</div>
		{:else}
			<p class="fine">Enter non-negative spend, whole expected views, and CVR between 0% and 100%.</p>
		{/if}
	</details>
</section>

<style>
	.analytics {
		grid-template-columns:minmax(0,1fr);min-width:0;
		display: grid;
		gap: 14px;
		margin-top: 16px;
		padding-top: 16px;
		border-top: 1px solid var(--border);
	}
	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	h4 {
		font-size: 16px;
		font-weight: 600;
		color: var(--text);
	}
	.kpis {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(135px, 100%), 1fr));
		gap: 10px;
	}
	.kpis div {
		padding: 10px 12px;
		border: 1px solid var(--border);
		border-radius: 10px;
		min-width: 0;
	}
	.kpis span {
		display: block;
		font-size: 12px;
		color: var(--muted);
	}
	.kpis strong {
		display: block;
		margin-top: 4px;
		font-size: 16px;
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}
	.kpis strong.neg {
		color: var(--alert);
	}
	.controls {
		display: flex;
		align-items: flex-end;
		gap: 12px;
		flex-wrap: wrap;
		margin: 10px 0;
	}
	label {
		display: grid;
		gap: 6px;
		font-size: 13px;
		color: var(--text-2);
	}
	label.inline {
		display: flex;
		align-items: center;
		gap: 6px;
		padding-bottom: 10px;
	}
	input:not([type='checkbox']) {
		padding: 8px 10px;
		border: 1px solid var(--border);
		border-radius: 8px;
		color: inherit;
		background: transparent;
		min-width: 120px;
	}
	.table-wrap {max-width:100%;overflow:auto}
	select,label,input {min-width:0;max-width:100%;box-sizing:border-box}
	details {
		min-width:0;
		border-top: 1px solid var(--border);
		padding-top: 12px;
	}
	summary {
		cursor: pointer;
		font-weight: 500;
		color: var(--text);
	}
</style>
