<script lang="ts">
	import {hosted,browserCatalogue} from './hosted-catalogue';
	import {onMount} from 'svelte';
	import {page} from '$app/state';
	import {outlook,type Product,type Snapshot} from './catalogue';
	import {validPrice} from './aspn';

	let {image,title,price,comparison,selected=$bindable(),open,apply,locked,saved,removed}:{
		image?:HTMLImageElement;title:string;price?:number;comparison:Omit<Snapshot,'time'>|null;
		selected?:string;open:(p:Product)=>Promise<void>;apply:(n:number)=>void;locked:boolean;saved:(p:Product|undefined)=>void;removed:()=>void
	}=$props();
	let products=$state<Product[]>([]);
	let working=$state(false);
	let message=$state('');
	let stock=$state(0),minimum=$state(2),cost=$state<number>(),fee=$state(0),margin=$state(20);
	let name=$state('');
	let order=$state('');
	let revision=$state(0);
	let query=$state('');
	let draftId=$state('');
	const item=$derived(products.find(p=>p.id===selected));
	const money=(n:number)=>n.toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0});
	async function request(data?:object){
		if(hosted)return browserCatalogue(page.data.user?.id??'guest',data);
		const response=await fetch('/api/aspn/products',data?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{});
		const result=await response.json();
		if(!response.ok)throw Error(result.message||'Catalogue unavailable');
		return result;
	}
	async function reload(){
		products=await request();
		if(selected)saved(products.find(p=>p.id===selected));
	}
	function requireItem(id:string){
		const p=products.find(p=>p.id===id);
		if(!p)throw Error('Product was removed. Refresh the catalogue.');
		return p;
	}
	function reset(){
		draftId=crypto.randomUUID();
		name='';stock=0;minimum=2;cost=undefined;fee=0;margin=20;order='';revision=0;
	}
	export function fresh(){reset();selected=undefined;saved(undefined);message='';}
	onMount(()=>{reset();void reload().catch(()=>message='Catalogue unavailable. Try refresh.');});
	async function action(fn:()=>Promise<void>){
		if(working)return;
		working=true;message='';
		try{await fn();}catch(e){message=e instanceof Error?e.message:'Catalogue unavailable';}
		finally{working=false;}
	}
	function edit(p:Product){
		saved(p);selected=p.id;name=p.name;stock=p.stock;minimum=p.minimum;cost=p.cost;fee=p.fee;margin=p.margin;revision=p.revision;order='';
	}
	function photo(img:HTMLImageElement){
		const canvas=document.createElement('canvas');
		const scale=Math.min(1,720/Math.max(img.naturalWidth,img.naturalHeight));
		canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
		canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
		const ctx=canvas.getContext('2d')!;
		ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
		ctx.drawImage(img,0,0,canvas.width,canvas.height);
		for(const quality of [.87,.7,.5,.3]){
			const url=canvas.toDataURL('image/jpeg',quality);
			if(url.length<=300000)return url;
		}
		throw Error('Use a smaller product photo.');
	}
	async function save(){
		if(fee+margin>=100)throw Error('Fee and desired margin must add up to less than 100%.');
		if(!image||!price||!validPrice(price))throw Error('Add a photo and a valid selling price.');
		const result=await request({action:selected?'edit':'create',id:selected??draftId,revision,
			name:name.trim()||title,stock,minimum,cost,fee,margin,price,photo:item?.photo??photo(image),comparison});
		await reload();
		edit(requireItem(result.id));
		message='Product saved.';
	}
	async function importDaily(input:HTMLInputElement){
		const file=input.files?.[0];input.value='';
		if(!file||!item)return;
		if(file.size>2048)throw Error('Use a daily CSV under 2 KB.');
		const id=item.id;
		await request({action:'prior',id,revision,csv:await file.text()});
		await reload();
		revision=requireItem(id).revision;
		message='Previous sales updated. Stock unchanged.';
	}
	export async function record(id:string,orders:string[],at:number,campaignId?:string){
		const result=await request({action:'sale',id,orders,price:at,campaignId});
		try{await reload();}catch{message='Order saved. Refresh to update stock.';}
		if(item && item.id===id && stock===item.stock+result.added && revision===item.revision-(result.added?1:0)){
			stock=item.stock;revision=item.revision;
		}
		return result.orders as string[];
	}

</script>
<section class="panel">
	<header><h3>Product catalogue · {products.length}</h3>
		<button class="btn btn-sm" disabled={working} onclick={()=>action(reload)}>Refresh catalogue</button>
	</header>
	<p>{hosted?'Saved only in this browser. Clearing site data removes the catalogue.':page.data.user?'Saved to your local account.':'Guest catalogue linked to this browser cookie. Sign in for a separate account catalogue.'} Photos are saved as compressed copies.</p>
	{#if products.length}
		<label>Find product<input type="search" bind:value={query}/></label>
		<div class="cards">
		{#each products.filter(p=>p.name.toLowerCase().includes(query.trim().toLowerCase())) as p (p.id)}
			<button class:chosen={selected===p.id} disabled={working||locked} onclick={()=>action(async()=>{await open(p);edit(p);})}>
				<img src={p.photo} alt="" loading="lazy"/>
				<span><strong>{p.name}</strong><br/>{money(p.price)} · {p.stock} left<br/>{outlook(p).pressure}</span>
			</button>
		{:else}<p>No matching products.</p>{/each}
		</div>
	{/if}
	{#if image}
		<form onsubmit={e=>{e.preventDefault();void action(save)}}>
			<label>Product name<input maxlength="100" required={!title.trim()} placeholder={title || 'Catalogue name'} bind:value={name}/></label>
			<label>Available stock<input type="number" required min="0" step="1" bind:value={stock}/></label>
			<label>Low stock at<input type="number" required min="0" step="1" bind:value={minimum}/></label>
			<label>Landed cost (₹)<input type="number" required min="0" step=".01" bind:value={cost}/></label>
			<label>Catalogue fee %<input type="number" required min="0" step=".01" max="99.99" bind:value={fee}/></label>
			<label>Desired margin %<input type="number" required min="0" step=".01" max="99.99" bind:value={margin}/></label>
			<button class="btn btn-primary" disabled={working||locked}>{selected?'Update product':'Save product'}</button>
		</form>
		<p>Uses the studio selling price{price?' · '+money(price):''}. Each save with three or more confirmed comparisons adds a price snapshot.</p>
	{:else}<p>Upload a photo below to start, or open a saved product.</p>{/if}
	{#if item}
		{@const info=outlook(item)}
		<div class="columns">
		<div><strong>{item.name} · {item.stock} available</strong>
		<p>{info.recent} units sold over the last seven days · {info.pressure}</p>
		<p>{info.demand===null?'Weekly forecast needs seven days of history and three recent sales.':'Next seven days: about '+info.demand+' units, based on recent sales and the 28-day average.'}</p>
		{#if info.suggested && validPrice(info.suggested)}
			<button class="btn" disabled={locked} onclick={()=>apply(info.suggested!)}>Try {money(info.suggested)}</button>
			<p>Saved target floor {money(info.floor)} · {info.benchmark?'last median '+money(info.benchmark):'saved price'}{info.factor!==1?(info.factor>1?' +5% low supply test':' −5% high supply test'):''}. Review before saving.</p>
		{/if}
		<form onsubmit={e=>{e.preventDefault();void action(async()=>{
			const count=await record(item!.id,[order.trim().toUpperCase()],item!.price);
			message=count.length?'Stock reduced by one.':'Order already recorded.';order='';
		})}}>
			<label>Stock sale reference<input required maxlength="80" pattern="[a-zA-Z0-9._\-]+" bind:value={order}/></label>
			<button class="btn" disabled={working||!item.stock}>Sell one</button>
		</form>
		<details>
			<summary>Import previous sales</summary>
			<p>CSV header <code>date,units</code> with one YYYY-MM-DD row per day in the 28 days before {new Date(item.created).toISOString().slice(0,10)} UTC. Missing days since the first entry count as zero. Replaces prior totals for forecasting only. Current stock and orders stay unchanged.</p>
			<label>Daily sales CSV<input type="file" accept=".csv" disabled={working||locked} onchange={e=>{const input=e.currentTarget;void action(()=>importDaily(input));}}/></label>
		</details>
		</div>
		<div><strong>Competitor price history</strong>
			{#each item.history.slice(-8).reverse() as h}
				<p>{new Date(h.time).toLocaleString()} · {money(h.low)} – {money(h.high)}</p>
				<div class="bar"><span style:width={100*h.median/Math.max(...item.history.map(s=>s.median))+'%'}></span><b>{money(h.median)}</b></div>
			{:else}<p>No comparison snapshots yet.</p>{/each}
			<button class="btn" disabled={working||locked} onclick={()=>{if(confirm('Delete this product, stock sales and price history? Linked campaigns will no longer accept orders.'))void action(async()=>{
				await request({action:'delete',id:selected,revision});fresh();removed();await reload();message='Product deleted.';
			});}}>Delete product</button>
		</div>
		</div>
	{/if}
	<p role="status">{message}</p>
</section>
<style>
	section{margin:0 0 16px;overflow-wrap:anywhere}
	header,form,.bar{display:flex;align-items:end;gap:10px;flex-wrap:wrap}
	header{justify-content:space-between;align-items:center}
	p,label{font-size:14px;color:var(--text-2);margin:8px 0}
	label{display:block;max-width:100%;margin-bottom:0;flex:1 1 125px}
	input{display:block;box-sizing:border-box;background:transparent;color:inherit;border:1px solid var(--border);padding:9px;border-radius:8px;width:100%;max-width:100%;margin-top:5px}
	.cards,.columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:12px;margin:14px 0}
	.cards{max-height:280px;overflow:auto}
	summary{cursor:pointer;margin:12px 0}
	.cards button{display:flex;align-items:center;text-align:left;gap:12px;padding:10px;border:1px solid var(--border);border-radius:10px;background:transparent;color:inherit;cursor:pointer;overflow-wrap:anywhere}
	.cards button.chosen{border-color:currentColor}
	img{width:60px;height:60px;object-fit:contain;border-radius:6px}
	.bar{align-items:center;flex-wrap:nowrap;margin-bottom:12px}
	.bar span{background:var(--text-2);height:7px;border-radius:8px}
</style>
