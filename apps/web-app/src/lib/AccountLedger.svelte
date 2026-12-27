<script lang="ts">
	import {onMount} from 'svelte';
	import type {Campaign} from './campaign';
	import {purchaseHistory} from './campaign';
	let {rows,title,price}:{rows:Campaign[];title:string;price:number|undefined}=$props();
	type Entry={token:string;id:string;title:string;layout:string;price:number;gross:number;refunded:number;captures:number;retained:number;created:number};
	let entries=$state<Entry[]>([]);
	const history=$derived(purchaseHistory(title,entries));
	let note=$state('');
	let working=$state(false);
	const money=(paise:number)=>(paise/100).toLocaleString('en-IN',{style:'currency',currency:'INR'});
	async function refresh(c?:Campaign){
		if(working){
			if(c) note='Ledger is updating. Try saving again in a moment.';
			return;
		}
		working=true;
		try {
			const response=await fetch('/api/aspn/ledger',c?{method:'POST',headers:{'content-type':'application/json'},
				body:JSON.stringify({id:c.id,title:c.title,price:c.price,layout:c.layout??'Classic'})}:{});
			if(!response.ok){
				if(response.status===401) note='Sign in again to access the account ledger.';
				else if(response.status===503) note='Account ledger database is not configured on this server.';
				else if(response.status===400) note='Campaign snapshot could not be saved. Check title and price.';
				else note='Ledger unavailable. Check your session and local server.';
				return;
			}
			entries=await response.json();
			note=c?'Campaign snapshot saved to account ledger.':'';
		}catch{note='Ledger unavailable. Check your session and local server.';}
		finally{working=false;}
	}
	onMount(()=>{
		void refresh();
		const timer=setInterval(()=>{if(!document.hidden)void refresh()},30000);
		return ()=>clearInterval(timer);
	});
</script>
<section>
	<h3>Account ledger · local test mode</h3>
	<p>Save a campaign snapshot to this account across browsers. Photos, previews and manual sales stay in this browser. Deleting a browser draft keeps its ledger entry.</p>
	{#each rows.filter(c=>!entries.some(e=>e.id===c.id)) as c}
		<button class="btn" disabled={working} onclick={()=>refresh(c)}>Save {c.title} · {money(Math.round(c.price*100))}</button>
	{/each}
	{#if history}
		<p><strong>{history.count} unrefunded purchases · median {money(history.median)}</strong></p>
		<p>Matched by title only. Check the variant before comparing. Test payments count here.
			{#if price && price>0}
				Your price is {money(Math.abs(Math.round(price*100)-history.median))} {price*100>=history.median?'above or equal to':'below'} this median.
			{/if}
		</p>
	{/if}
	<p role="status">{note}</p>
	{#each entries as entry}
		<article>
			<strong>{entry.title} · {entry.layout} · {money(entry.price)}</strong>
			<p>{entry.captures} captured · {money(entry.refunded)} refunded · {money(entry.gross-entry.refunded)} net receipts</p>
			<details><summary>Payment reference</summary>aspn_campaign · {entry.token}</details>
		</article>
	{/each}
</section>
<style>
	section,article {border-top:1px solid var(--border);margin-top:16px;padding-top:16px;overflow-wrap:anywhere}
	p {margin:10px 0;color:var(--text-2);font-size:14px}
</style>
