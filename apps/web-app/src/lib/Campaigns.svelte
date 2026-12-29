<script lang="ts">
	import {hosted} from './hosted-catalogue';
	import AccountLedger from './AccountLedger.svelte';
	import CampaignAnalytics from './CampaignAnalytics.svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { campaigns,status,campaignTip,paidOrders,type Campaign } from './campaign';
	import { campaignMetrics, isNonNegFinite, isValidFeePct } from './campaign-analytics';
	import { validPrice } from './aspn';

	let { ad,title,price,comparison,layout,productId,record,saved }:{saved?:{price:number;stock:number;cost:number;fee:number};productId?:string;record:(id:string,orders:string[],price:number,campaignId:string)=>Promise<string[]>;comparison:Campaign["comparison"];layout:string;ad:Blob|undefined;title:string;price:number|undefined} = $props();
	const mismatch=$derived(Boolean(productId && (!saved||saved.price!==price||saved.stock<=0)));
	const owner = $derived(page.data.user?.id ?? 'local-demo');
	let rows = $state.raw<Campaign[]>([]);
	let now = $state(Date.now());
	let start = $state('');
	let days = $state(7);
	let message = $state('');
	let busy = $state(false);
	let show = $state(false);
	let current = $state('');
	let until = 0;
	let interested = $state(false);
	const active = $derived(rows.find(c=>c.id===current && status(c,now)==='Active'));
	const totals=$derived(rows.reduce((sum,c)=>({
		views:sum.views+c.views,interest:sum.interest+c.interest,orders:sum.orders+c.orders.length,
		paise:sum.paise+Math.round(c.price*100)*c.orders.length
	}),{views:0,interest:0,orders:0,paise:0}));
	const money = (v:number)=>v.toLocaleString('en-IN',{style:'currency',currency:'INR'});

	async function sync(change?:(items:Campaign[])=>void) {
		try {
			rows = await campaigns(owner,change);
			now = Date.now();
			return true;
		} catch (e) {
			if(e instanceof Error && e.message==='Invalid order export') {message='Invalid CSV. Check the header, order IDs and amounts.';return false;}
			message = e instanceof Error && e.message==='Duplicate order' ? 'Order already recorded.' : 'Could not access browser storage. Check available space.';
			return false;
		}
	}
	async function schedule() {
		if (!price || !validPrice(price) || !ad || busy || mismatch) return;
		const begin = start ? new Date(start).getTime() : Date.now();
		if (!Number.isFinite(begin) || !Number.isInteger(days) || days<1 || days>365 || begin+days*86400000<=Date.now()) {
			message='Choose a valid schedule ending in the future.'; return;
		}
		busy=true;
		try {
			const item:Campaign = {productId,id:crypto.randomUUID(),title,price,unitCost:saved?.cost,feePct:saved?.fee,start:begin,end:begin+days*86400000,
				comparison:comparison?{...comparison}:undefined,layout,paused:false,views:0,interest:0,orders:[],image:ad};
			if (await sync(list=>list.unshift(item))) message='Campaign saved in this browser.';
		} catch { message='Create the ad again before scheduling.'; }
		finally {busy=false;}
	}
	async function rotate() {
		if (!show || document.hidden || (active && Date.now()<until)) return;
		const options=rows.filter(c=>status(c,Date.now())==='Active');
		if (!options.length) {current="";return;}
		const next=options[(options.findIndex(c=>c.id===current)+1)%options.length];
		if (!next || next.id===current) return;
		current=next.id;
		until=Date.now()+10000;
		interested=false;
		await sync(list=>{const c=list.find(x=>x.id===next.id);if(c)c.views++;});
	}
	function preview(node:HTMLImageElement,blob:Blob) {
		const url=URL.createObjectURL(blob);
		node.src=url;
		return {destroy:()=>URL.revokeObjectURL(url)};
	}
	$effect(()=>{
		void owner;
		current='';
		interested=false;
		void sync();
	});
	onMount(()=>{
		const timer=setInterval(async()=>{if(!document.hidden && await sync()) await rotate();},3000);
		return ()=>clearInterval(timer);
	});
	function parseOptionalNumber(raw: FormDataEntryValue | null): number | undefined | 'invalid' {
		const text = String(raw ?? '').trim();
		if (!text) return undefined;
		const val = Number(text);
		return Number.isFinite(val) ? val : 'invalid';
	}
	function saveEconomics(id:string,form:HTMLFormElement) {
		const fd = new FormData(form);
		const spend = parseOptionalNumber(fd.get('spend'));
		const unitCost = parseOptionalNumber(fd.get('unitCost'));
		const feePct = parseOptionalNumber(fd.get('feePct'));
		if (spend === 'invalid' || (spend !== undefined && !isNonNegFinite(spend))) {
			message = 'Ad spend must be zero or a positive number.';
			return;
		}
		if (unitCost === 'invalid' || (unitCost !== undefined && !isNonNegFinite(unitCost))) {
			message = 'Unit cost must be zero or a positive number.';
			return;
		}
		if (feePct === 'invalid' || (feePct !== undefined && !isValidFeePct(feePct))) {
			message = 'Fee % must be between 0 and less than 100.';
			return;
		}
		void sync(list=>{
			const c = list.find(x=>x.id===id);
			if (!c) return;
			c.spend = spend;
			c.unitCost = unitCost;
			c.feePct = feePct;
		}).then(ok=>{ if (ok) message = 'Campaign cost and spend saved.'; });
	}
	async function sale(id:string,form:HTMLFormElement) {
		const order=String(new FormData(form).get('order')).trim().toUpperCase();
		if(!/^[a-z0-9._-]{1,80}$/i.test(order)) {
			message='Order ID must be 1–80 characters (letters, numbers, ., _, -).';
			return;
		}
		try {
			const c=rows.find(x=>x.id===id);
			if(!c)return;
			if(rows.some(x=>x.orders.includes(order))){message='Order already recorded.';return;}
			if(c.productId && !(await record(c.productId,[order],c.price,c.id)).length){message='Order already recorded.';return;}
			const saved=await sync(list=>{
				if(list.some(x=>x.orders.includes(order)))throw Error('Duplicate order');
				list.find(x=>x.id===id)?.orders.push(order);
			});
			if(saved){message='Sale recorded.';form.reset();}
			else if(c.productId)message='Stock recorded. Retry order '+order+' to restore the local sales entry.';
		}catch(e){message=e instanceof Error?e.message:'Stock unavailable.';}
	}
	async function importOrders(input:HTMLInputElement,id:string) {
		const file=input.files?.[0];
		input.value='';
		if(!file) return;
		if(file.size>1000000) {
			message='CSV must be under 1 MB.';
			return;
		}
		try {
			const csv=await file.text();
			const campaign=rows.find(c=>c.id===id);
			if(!campaign)return;
			const batch=paidOrders(csv,campaign.price,rows.flatMap(x=>x.orders));
			let added=batch.added;
			if(campaign.productId && added.length){
				const result=await record(campaign.productId,added,campaign.price,campaign.id);
				added=added.filter(ref=>result.includes(ref));
			}
			let count=0;
			const saved=await sync(list=>{
				const c=list.find(x=>x.id===id);
				if(!c)return;
				const existing=new Set(list.flatMap(x=>x.orders));
				const fresh=added.filter(ref=>!existing.has(ref));
				c.orders.push(...fresh);count=fresh.length;
			});
			if(saved)message=count+' sales added · '+(batch.skipped+batch.added.length-count)+' skipped.';
			else if(campaign.productId)message='Stock recorded. Retry the same CSV to restore local sales entries.';
		}catch(e){message=e instanceof Error?e.message:'Could not import orders.';}
	}
	function download(c:Campaign,channel:string) {
		const headline=Array.from(c.title).slice(0,30).join('');
		const draft={
			channel,status:'DRAFT',campaign:c.id,product:c.title,priceINR:c.price,
			start:new Date(c.start).toISOString(),end:new Date(c.end).toISOString(),
			headline,description:money(c.price)+' · Enquire for details',
			previewPng:c.id+'.png',landingPage:null,budget:null,audience:null
		};
		const file=channel==='PNG'?c.image:new Blob([JSON.stringify(draft,null,2)],{type:'application/json'});
		const url=URL.createObjectURL(file);
		const link=document.createElement('a');
		link.href=url;
		link.download=channel==='PNG'?draft.previewPng:c.id+'-'+channel+'.json';
		link.click();
		setTimeout(()=>URL.revokeObjectURL(url),10000);
	}
</script>
<section class="panel">
	<h3>04 · Local campaigns</h3>
	{#if mismatch && ad}<p role="alert">Update the saved product to match this price and ensure stock is available before scheduling.</p>{/if}
	{#if ad}<p>{productId?'Linked to inventory. Save price changes before recording sales.':'Unlinked draft. Save the product first for automatic stock updates.'}</p>{/if}
	<p>Saved in this browser. Open the showcase to rotate active ads. Each appearance counts as a view, including previews. Interest clicks stay local. Record one paid unit per unique order ID.</p>
	{#if ad}
		<div class="controls">
			<label>Start (blank for now)<input type="datetime-local" bind:value={start}/></label>
			<label>Days<input type="number" min="1" max="365" bind:value={days}/></label>
			<button class="btn btn-primary" disabled={busy||mismatch} onclick={schedule}>Schedule locally</button>
		</div>
	{/if}
	<p role="status">{message}</p>
	{#if rows.length}
		<div class="metrics" aria-label="Local campaign totals">
			<div>Active now<strong>{rows.filter(c=>status(c,now)==='Active').length} / {rows.length}</strong></div>
			<div>Showcase views<strong>{totals.views}</strong></div>
			<div>Interest per view<strong>{totals.views?(100*totals.interest/totals.views).toFixed(1)+'%':'—'}</strong></div>
			<div>Recorded units<strong>{totals.orders}</strong></div>
			<div>Recorded revenue<strong>{money(totals.paise/100)}</strong></div>
		</div>
		<p>Browser totals include previews and manually recorded or imported sales. Account payments are separate.</p>
		<CampaignAnalytics {rows} {now} />
		<button class="btn" onclick={()=>{show=!show;current='';void rotate();}}>{show?'Close showcase':'Open showcase'}</button>
		{#if show}
			{#if active}
				{#key active.id}
					<img use:preview={active.image} alt={active.title} />
					<button class="btn btn-primary" disabled={interested} onclick={async ()=>{
						const ok = await sync(list=>{const item=list.find(c=>c.id===current);if(item)item.interest++;});
						if (ok) interested = true;
					}}>{interested?'Interest recorded':'I’m interested'}</button>
				{/key}
			{:else}<p>No active campaigns.</p>{/if}
		{/if}
	{/if}
	{#each rows as c (c.id)}
		{@const m = campaignMetrics(c)}
		<article>
			<strong>{c.productId?"Stock linked · ":""}{c.title} · {money(c.price)} · {status(c,now)}</strong>
			<p>{new Date(c.start).toLocaleString()} – {new Date(c.end).toLocaleString()}</p>
			<p>{c.views} views · {c.interest} interested · {c.orders.length} sales · {money(c.orders.length*c.price)} revenue</p>
			<p>
				CTR {m.ctrPct === null ? '—' : `${m.ctrPct.toFixed(1)}%`}
				· CVR {m.cvrPct === null ? '—' : `${m.cvrPct.toFixed(1)}%`}
				· ROAS {m.roas === null ? '—' : `${m.roas.toFixed(2)}×`}
				· ROI {m.roiPct === null ? '—' : `${m.roiPct.toFixed(1)}%`}
				· Profit {m.netProfit === null ? 'add unit cost' : money(m.netProfit)}
				{#if m.cpa !== null} · CPA {money(m.cpa)}{/if}
			</p>
			{#if c.comparison}
				<p>At scheduling · {money(c.comparison.low)} – {money(c.comparison.high)} · median {money(c.comparison.median)}</p>
			{/if}
			<p>{c.layout ?? 'Classic'} · {campaignTip(c)}</p>
			<details>
				<summary>Cost &amp; ad spend (for ROI)</summary>
				<p>Optional local inputs used to calculate unit profit, break-even units, ROI and CSV exports.</p>
				<form class="controls" onsubmit={e=>{e.preventDefault();saveEconomics(c.id,e.currentTarget)}}>
					<label>Ad spend (₹)<input name="spend" type="number" min="0" step="0.01" placeholder="Optional" value={c.spend ?? ''}/></label>
					<label>Unit cost incl. shipping (₹)<input name="unitCost" type="number" min="0" step="0.01" placeholder="Optional" value={c.unitCost ?? ''}/></label>
					<label>Campaign fee (%)<input name="feePct" type="number" min="0" max="99.99" step="0.1" placeholder="0" value={c.feePct ?? ''}/></label>
					<button class="btn" type="submit">Save costs</button>
				</form>
			</details>
			<details>
				<summary>Export ad drafts</summary>
				<p>JSON briefs for manual review. Add a destination, audience and budget separately. No account connection or publishing.</p>
				<div class="controls">
					{#each ['Facebook','Instagram','Google Ads','PNG'] as channel}
						<button class="btn" onclick={()=>download(c,channel)}>{channel}</button>
					{/each}
				</div>
			</details>
			<details>
				<summary>Import paid orders</summary>
				<p>Use a CSV for this campaign only. Header <code>order_id,status,amount_inr</code> then one unit per line, e.g. <code>A001,paid,300</code>. Only new paid IDs at the listed price are added. Refunds are not reconciled.</p>
				<label>Order CSV<input type="file" accept=".csv" onchange={e=>importOrders(e.currentTarget,c.id)}/></label>
			</details>
			<form class="controls" onsubmit={e=>{e.preventDefault();sale(c.id,e.currentTarget)}}>
				<input name="order" aria-label="Order ID" placeholder="Order ID" required maxlength="80"/>
				<button class="btn">Record sale</button>
				{#if c.end>now}
					<button class="btn" type="button" onclick={()=>sync(list=>{const item=list.find(x=>x.id===c.id);if(item)item.paused=!item.paused;})}>{c.paused?'Resume':'Pause'}</button>
				{/if}
				<button class="btn" type="button" onclick={()=>{if(confirm('Delete this local campaign and its sales history?')) { if (current===c.id) { current=''; interested=false; } void sync(list=>{const i=list.findIndex(x=>x.id===c.id);if(i>=0)list.splice(i,1);}); }}}>Delete</button>
			</form>
		</article>
	{/each}
	{#if !hosted && page.data.user?.id}
		{#key owner}<AccountLedger {rows} {title} {price}/>{/key}
	{:else if !hosted}
		<p>Sign in to save campaign snapshots to the local account ledger.</p>
	{/if}
</section>
<style>
	.metrics {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:10px}
	.metrics div {padding:12px;border:1px solid var(--border);border-radius:10px;font-size:13px;color:var(--text-2)}
	.metrics strong {display:block;font-size:20px;color:var(--text);margin-top:6px;font-variant-numeric:tabular-nums}
	section {margin-top:16px;overflow-wrap:anywhere}
	p,label {font-size:14px;color:var(--text-2);margin:10px 0}
	.controls {display:flex;align-items:end;gap:10px;flex-wrap:wrap}
	label {margin:0;max-width:100%}
	input {display:block;max-width:100%;min-width:0;background:transparent;color:inherit;padding:8px;border:1px solid var(--border);border-radius:8px}
	details {margin:12px 0} summary {cursor:pointer}
	article {border-top:1px solid var(--border);padding-top:16px;margin-top:16px}
	img {display:block;width:min(420px,100%);margin:12px 0}
</style>
