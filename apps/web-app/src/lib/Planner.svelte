<script lang="ts">
	import {simulate} from './plan';
	import type {CostPricingResult} from './cost-pricing';
	let {r,apply}:{r:CostPricingResult;apply:(price:number)=>void}=$props();
	let budget=$state<number>();
	let units=$state<number>();
	let alternative=$state<number>();
	let demand=$state<number>();
	const base=$derived(r.atCurrent?.sellingPrice ?? r.recommended);
	const plan=$derived(simulate(r,budget!,[{price:base,units:units!},
		...(alternative!=null || demand!=null?[{price:alternative!,units:demand!}]:[])]));
	const money=(v:number)=>v.toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0});
</script>
<details>
	<summary>Campaign budget &amp; price test</summary>
	<p>Estimate sales for the same period and spend at each price. These are your assumptions. No ads will run.</p>
	<label>Total ad budget (₹)<input type="number" min="0.01" step="0.01" bind:value={budget}/></label>
	<label>Expected units at {money(base)}<input type="number" min="0" max="10000" step="1" bind:value={units}/></label>
	<label>Alternative price (₹)<input type="number" min="0.01" step="0.01" bind:value={alternative}/></label>
	<label>Units at alternative price<input type="number" min="0" max="10000" step="1" bind:value={demand}/></label>
	{#if plan}
		{#each plan.cases as item}
			<div>
				<strong>{money(item.price)} × {item.units} units</strong>
				<p>After ads · {money(item.net)}</p>
				<p>Break-even · {item.needed===null?'Unreachable':item.needed+' units'}</p>
				<p>Spend limit at {r.marginPct}% margin · {money(item.ceiling)}</p>
			</div>
		{/each}
		{#if !plan.best}
			<p>Hold spending. No scenario produces a positive contribution after ads.</p>
		{:else}
			<strong>Highest estimated contribution · {money(plan.best.net)} at {money(plan.best.price)}</strong>
			{#if budget && budget>plan.best.ceiling}<p>This budget misses your margin target. Reduce spend or revise the offer.</p>{/if}
			{#if plan.best.price!==base}
				<button class="btn" onclick={()=>{if(plan?.best){apply(plan.best.price);units=demand;alternative=undefined;demand=undefined;}}}>Use alternative price</button>
			{/if}
		{/if}
	{:else if budget!=null}
		<p>Enter a positive budget and whole units from 0 to 10,000. Complete both alternative fields or leave both empty.</p>
	{/if}
</details>
<style>
	summary {cursor:pointer;font-weight:600}
	p,label {display:block;font-size:14px;margin:8px 0;color:var(--text-2)}
	input {display:block;box-sizing:border-box;width:100%;background:transparent;color:inherit;padding:8px;border-radius:8px;border:1px solid var(--border)}
	div {border-top:1px solid var(--border);padding:10px 0}
</style>
