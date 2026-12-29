<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { parseMarket } from './aspn-market';
	import { validPrice } from './aspn';

	type Offer = {name:string; price:number; url:string; source:string};
	type Folder = { values(): AsyncIterable<FileSystemHandle> };
	let { update, locked=false, pending=$bindable(false) }: { locked?:boolean;pending?:boolean;update:(rows:Offer[])=>void } = $props();
	type Result = {name:string;price:number;currency:string;amount:string;approx:number|null;date?:string};
	let query = $state('');
	let international = $state(false);
	let searching = $state(false);
	let foreign = $state<Result[]>([]);
	let local = $state(false);
	onMount(()=>{local=['localhost','127.0.0.1'].includes(location.hostname) && location.port==='5174';});
	export function suggest(text:string, automatic:boolean) {
		query=text;
		if(!text.trim()) {
			foreign=[];
			message='';
		}
		if(automatic) void lookup();
	}
	async function lookup() {
		if(searching || !query.trim()) return;
		stop();
		searching=true;pending=true;
		foreign=[];
		update([]);
		message='Searching Google Shopping…';
		try {
			const response = await fetch('http://127.0.0.1:5186/search',{
				method:'POST', headers:{'Content-Type':'application/json'},
				body:JSON.stringify({query,global:international}),signal:AbortSignal.timeout(145000)
			});
			if(!response.ok) throw Error();
			const {rows,time}:{rows:Result[];time:number}=await response.json();
			const india=rows.filter(r=>r.currency==='INR' && validPrice(r.price));
			foreign=rows.filter(r=>r.currency!=='INR');
			update(india.map(r=>({...r,url:'',source:'Google Shopping India'})));
			message=india.length+' Indian listings · '+new Date(time).toLocaleString();
		} catch {message='Search unavailable. Check the local ASPN service, network and free quota.';}
		finally {searching=false;pending=false;}
	}
	let message = $state('');
	let watching = $state(false);
	let reading = $state(false);
	let timer: ReturnType<typeof setInterval>;
	let generation = 0;

	function stop() {
		clearInterval(timer);
		generation++;
		watching = false;
		reading = false;
	}
	onDestroy(stop);

	async function scan(files:File[] | Folder) {
		if (reading) return;
		foreign=[];
		reading = true;
		const current = generation;
		try {
			const pages:File[] = [];
			if (Array.isArray(files)) pages.push(...files);
			else for await (const handle of files.values()) {
				if (handle.kind === 'file' && /\.html?$/i.test(handle.name))
					pages.push(await (handle as FileSystemFileHandle).getFile());
				if (pages.length > 100) break;
			}
			if (pages.length > 100 || pages.reduce((n,f)=>n+f.size,0)>50000000) throw Error('limit');
			const rows = new Map<string,Offer>();
			let capped = false;
			for (const file of pages.sort((a,b)=>a.lastModified-b.lastModified)) {
				for (const entry of parseMarket(await file.text())) {
					if (!validPrice(entry.price)) continue;
					const key = entry.url || `${file.name}:${entry.name.toLowerCase()}:${entry.price}`;
					if (!rows.has(key) && rows.size >= 500) {
						capped = true;
						break;
					}
					rows.set(key,{...entry,source:file.name});
				}
				if (capped) break;
			}
			if (current !== generation) return;
			update([...rows.values()]);
			message = rows.size + ' INR offers' + (capped ? ' (capped at 500)' : '') + ' · checked ' + new Date().toLocaleTimeString();
		} catch {
			if (current !== generation) return;
			update([]);
			message = 'Import failed. Check access and use up to 100 pages, 50 MB total and 500 offers.';
			stop();
		} finally {
			if (current === generation) reading = false;
		}
	}
	async function watch() {
		const picker = window as Window & {showDirectoryPicker?:()=>Promise<Folder>};
		if (!picker.showDirectoryPicker) {
			message = 'Folder watching needs a supported Chromium browser. Choose HTML files instead.';
			return;
		}
		try {
			const folder = await picker.showDirectoryPicker();
			stop();
			watching = true;
			timer = setInterval(()=>scan(folder),30000);
			await scan(folder);
		} catch { message = 'Folder access cancelled.'; }
	}
</script>
{#if local}
	<form onsubmit={e=>{e.preventDefault();void lookup();}}>
		<label>Product name or model<input required maxlength="120" bind:value={query} disabled={searching || locked} placeholder="e.g. Logitech M170 wireless mouse"/></label>
		<label><input type="checkbox" bind:checked={international} disabled={searching || locked}/> Include US, UK and Australia</label>
		<p>Only the search text and region go to SerpApi. Replaces imported offers. Results cached for one hour.</p>
		<button class="btn" disabled={locked || searching || !query.trim()}>Search · {international?'4 searches':'1 search'}</button>
	</form>
{/if}
<p aria-live="polite">{message}</p>
{#if foreign.length}
	<details>
		<summary>International prices ({foreign.length})</summary>
		<p>Frankfurter conversions are approximate and excluded from the Indian median.</p>
		<div class="results">
			{#each foreign as row}
				<p>{row.name}<br/><strong>{row.amount}</strong>{#if row.approx} · ≈ ₹{row.approx.toLocaleString('en-IN')} ({row.date}){/if}</p>
			{/each}
		</div>
	</details>
{/if}
{#if !searching}
<details>
	<summary>Import marketplace prices</summary>
	<p>Choose saved product pages with INR offers in JSON-LD. Each import replaces the last. Folder watch rereads local HTML every 30 seconds while this page is open.</p>
	<label>Saved marketplace pages<input type="file" accept=".html,.htm" multiple disabled={locked} onchange={e=>{
		const files = Array.from(e.currentTarget.files ?? []);
		if (files.length) { stop(); void scan(files); }
		e.currentTarget.value='';
	}} /></label>
	{#if watching}
		<button class="btn" onclick={()=>{stop();message='Watch stopped. Last snapshot retained.'}}>Stop watching</button>
	{:else}
		<button class="btn" disabled={locked} onclick={watch}>Watch local folder</button>
	{/if}
</details>
{/if}
<style>
	summary {cursor:pointer}
	p,label {display:block;font-size:14px;margin:10px 0;color:var(--text-2)}
	.results {max-height:320px;overflow:auto}
	input:not([type=checkbox]) {display:block;width:100%;margin-top:8px}
input:not([type]) {padding:9px;color:inherit;background:transparent;border:1px solid var(--border);border-radius:8px}
</style>
