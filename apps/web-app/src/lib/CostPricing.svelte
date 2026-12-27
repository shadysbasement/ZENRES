<script lang="ts">
	import Planner from './Planner.svelte';
	import { evaluateCostPricing } from './cost-pricing';

	let {
		saved,median,
		price,
		apply
	}: {
		saved?:{cost:number;fee:number;margin:number};
		median: number | undefined;
		price: number | undefined;
		apply: (value: number) => void;
	} = $props();

	let cost = $state<number>();
	let shipping = $state<number>();
	let feePct = $state<number>();
	let marginPct = $state<number>();

	$effect(()=>{
		if(saved){
			cost=saved.cost;feePct=saved.fee;marginPct=saved.margin;shipping=0;
		}
	});
	const money = (n: number) =>
		n.toLocaleString('en-IN', {
			style: 'currency',
			currency: 'INR',
			minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
			maximumFractionDigits: 2
		});

	const evaluation = $derived(
		evaluateCostPricing({ cost, shipping, feePct, marginPct, median, price })
	);
</script>

<section class="panel cost-pricing">
	<div>
		<h3>Cost floor &amp; margin (optional)</h3>
		<p class="fine">
			Arithmetic unit estimate only. Does not account for buyer demand, taxes, ad spend or returns.
		</p>
	</div>

	<div class="grid-inputs">
		<label>
			Unit cost (₹)
			<input type="number" min="0" step="0.01" placeholder="Optional" bind:value={cost} />
		</label>
		<label>
			Shipping (₹)
			<input type="number" min="0" step="0.01" placeholder="Optional" bind:value={shipping} />
		</label>
		<label>
			Fee (%)
			<input type="number" min="0" max="99.99" step="0.1" placeholder="0" bind:value={feePct} />
		</label>
		<label>
			Target margin (%)
			<input type="number" min="0" max="99.99" step="0.1" placeholder="0" bind:value={marginPct} />
		</label>
	</div>

	{#if !evaluation.ok}
		<p class="alert" role="alert">{evaluation.error}</p>
	{:else if !evaluation.result}
		<p class="fine">Enter unit cost or shipping to calculate a break-even floor and profit.</p>
	{:else}
		{@const r = evaluation.result}
		<Planner {r} {apply}/>
		<div class="summary">
			<div>
				<span class="label">Break-even floor</span>
				<strong>{money(r.floor)}</strong>
			</div>
			<div>
				<span class="label">Recommended</span>
				<strong>{money(r.recommended)}</strong>
			</div>
			<div>
				<span class="label">Est. profit at rec.</span>
				<strong class:loss={r.atRecommended.profit < 0}>
					{money(r.atRecommended.profit)} ({r.atRecommended.marginPct}%)
				</strong>
			</div>
		</div>

		<p class="fine">
			{#if r.medianBelowFloor}
				Comparable median ({money(median ?? 0)}) is below your break-even floor of {money(r.floor)}.
			{:else if r.recommendationBasis === 'median'}
				Comparable median meets your entered cost, fee and target margin inputs.
			{:else if r.marginPct > 0}
				Set from entered cost, shipping, fee and {r.marginPct}% target margin.
			{:else}
				Set to break-even floor from entered cost, shipping and fee.
			{/if}
			{#if r.atRecommended.vsMedian !== undefined && r.atRecommended.vsMedian !== 0}
				{money(Math.abs(r.atRecommended.vsMedian))}
				{r.atRecommended.vsMedian > 0 ? 'above' : 'below'} comparable median.
			{/if}
		</p>

		{#if r.atCurrent}
			<p class="fine" class:loss={r.atCurrent.belowFloor}>
				At {money(r.atCurrent.sellingPrice)}: estimated profit {money(r.atCurrent.profit)}
				({r.atCurrent.marginPct}%) after {money(r.atCurrent.feeAmount)} fee{#if r.atCurrent.belowFloor}
					· below break-even floor
				{/if}.
			</p>
		{/if}

		<div>
			<button class="btn" type="button" onclick={() => apply(r.recommended)}>
				Apply {money(r.recommended)}
			</button>
		</div>
	{/if}
</section>

<style>
	.cost-pricing {
		display: grid;
		gap: 14px;
		min-width: 0;
	}
	.grid-inputs {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}
	label {
		display: grid;
		gap: 6px;
		font-size: 13px;
		color: var(--text-2);
	}
	input {
		width: 100%;
		min-width: 0;
		padding: 9px 10px;
		border: 1px solid var(--border);
		border-radius: 8px;
		color: var(--text);
		background: transparent;
	}
	.summary {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
	}
	.summary > div {
		display: grid;
		gap: 2px;
		padding: 10px;
		border: 1px solid var(--border);
		border-radius: 10px;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.label {
		font-size: 12px;
		color: var(--muted);
	}
	strong {
		font-size: 15px;
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}
	.loss,
	.alert {
		color: var(--alert);
	}
	.alert {
		font-size: 13px;
	}
	@media (max-width: 720px) {
		.summary {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
