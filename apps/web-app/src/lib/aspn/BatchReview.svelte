<script lang="ts">

 import {createReview,analyze,finalFigures,type Review} from './review';
 import type {ClientObjective} from './pricing';
 import type {Result} from './client-report';
 import Comparison from './Comparison.svelte';
 import {research,priceForMargin,ResearchAccessError} from './research';
 import {onMount} from 'svelte';
 import {parseIngestionCsv} from './ingestion';
 let minMarginPct=$state(5);
 let discountPct=$state(5);
 let scanned=$state(false);
 import {importPdf} from './import-pdf';
 let comparison=$state<Uint8Array>();
 let report=$state<Uint8Array>();
 let status=$state('');
 let invalidMargin=$state<boolean[]>([]);
 let generation=0;
 let signIn=$state(false);
 let needsRate=$state(false);
 let original:Blob|undefined;
 let archive=$state<{account:string;clients:{account:string;label:string;email:string}[];items:{id:string;title:string;created:string}[]}>();
 const endpoint='/api/aspn/analyses';
 function path(id='',file=''){
  return endpoint+'?'+new URLSearchParams({client:archive?.account??'',...(id?{id}:{}),...(file?{file}:{})});
 }
 async function refresh(client=''){
  const res=await fetch(endpoint+'?client='+encodeURIComponent(client));
  if(!res.ok)throw Error('History unavailable');
  archive=await res.json();
 }
 onMount(()=>{if(import.meta.env.VITE_ASPN_HISTORY==='1')void refresh().catch(()=>archive=undefined)});
 async function selectClient(client:string){
  busy=true;
  try{await refresh(client);reset()}catch{message='Could not switch clients.'}finally{busy=false}
 }
 async function remove(id:string){
  if(!confirm('Permanently delete this analysis and all three PDFs?'))return;
  busy=true;
  try{
   const res=await fetch(path(id),{method:'DELETE'});
   if(!res.ok)throw Error();
   await refresh(archive?.account);
  }catch{message='Could not confirm deletion. Reload history.'}finally{busy=false}
 }
 async function save(){
  if(!archive||!original||!comparison||!report){
   message='History unavailable. Download the report to keep a copy.';
   return;
  }
  const form=new FormData();
  form.set('snapshot',JSON.stringify({objective,items:results.map(({row,cost,price,expenses,desiredMargin})=>({row,cost,price,expenses,desiredMargin}))}));
  form.set('original',original);
  form.set('comparison',new Blob([new Uint8Array(comparison)]));
  form.set('final_pdf',new Blob([new Uint8Array(report)]));
  try{
   const res=await fetch(path(),{method:'POST',body:form});
   if(!res.ok)throw Error(res.status===413?'Combined PDFs and analysis exceed 4.4 MB. Download your report.':'Cannot save this revision. Download the PDF to keep a copy.');
   message='Saved to client history.';
   await refresh(archive.account).catch(()=>message='Saved. Reload to update history.');
  }catch(e){message=String(e)}
 }
 async function restore(id:string){
  busy=true;
  try{
   const [res,source,compared]=await Promise.all([fetch(path(id)),fetch(path(id,'original')),fetch(path(id,'comparison'))]);
   if(!source.ok||!compared.ok)throw Error();
   original=await source.blob();
   comparison=new Uint8Array(await compared.arrayBuffer());
   if(!res.ok)throw Error();
   const saved:{objective:ClientObjective;items:Omit<Result,'analysis'>[]}=await res.json();
   const restored=saved.items.map(item=>{
    item.row.market??='INR';
    return {...item,expenses:item.expenses??item.row.product.additionalExpenses??0,analysis:analyze(item.row,saved.objective)};
   });
   minMarginPct=restored[0]?.row.minMarginPct??5;
   discountPct=restored[0]?.row.discountPct??5;
   objective=saved.objective;
   results=restored;rows=results.map(r=>r.row);errors=[];invalidMargin=[];go(3);
  }catch{message='Unable to reopen this revision.'}finally{busy=false}
 }
 let rows=$state<Review[]>([]);
 let results=$state<Result[]>([]);
 let errors=$state<string[]>([]);
 let message=$state('');
 let busy=$state(false);
 let step=$state(0);
 let objective=$state<ClientObjective>();
 const steps=['Products','Market research','Objective','Recommendations','Report'];
 import {money as display,symbol,validRate,type Currency} from './currency';
 async function refreshRate(){
  try{
   const response=await fetch('/api/aspn/rate');
   if(response.status===401||response.status===403)throw new ResearchAccessError(response.status);
   if(!response.ok)throw Error();
   const fx=await response.json();
   if(!validRate(fx))throw Error();
   for(const row of rows)row.fx=fx;
   needsRate=false;
  }catch(error){
   if(error instanceof ResearchAccessError)throw error;
   needsRate=true;
   message='Exchange rate unavailable. Comparisons will use the product currency.';
  }
 }
 async function compare(batch:Review[],checkRate=false){
  busy=true;comparison=undefined;report=undefined;results=[];objective=undefined;invalidMargin=[];
  go(1);
  const id=++generation;
  signIn=false;
  let rendering=false;
  try{
   if(checkRate){
    status='Checking currency rates…';
    await refreshRate();
    if(id!==generation)return;
   }
   for(const [i,row] of batch.entries()){
    status='Finding market prices for '+row.product.name+' · '+(i+1)+' of '+batch.length;
    const data=await research(row);
    if(id!==generation)return;
    Object.assign(row,data);
   }
   rendering=true;
   status='Preparing your comparison PDF…';
   const {comparisonReport}=await import('./client-report');
   const bytes=await comparisonReport(rows);
   if(id!==generation)return;
   comparison=bytes;
   go(2);
  }catch(error){
   if(id!==generation)return;
   if(error instanceof ResearchAccessError){
    signIn=true;
    message=error.message;
   }else{
    console.error(rendering?'ASPN comparison PDF failed':'ASPN research failed',error instanceof Error?error.name:'Unknown error');
    message=rendering?'PDF creation failed. Retry to rebuild it using the current results.':'Market research stopped. Retry to resume from the unfinished product.';
   }
  }
  finally{if(id===generation){busy=false;status=''}}
 }
 function switchMarket(row:Review,select:HTMLSelectElement){
  row.market=select.value as Currency;
  row.offers=[];row.checkedAt='';
  void compare([row]);
 }
 function go(n:number){
  step=n;message='';
  document.getElementById('analysis')?.scrollIntoView({block:'start'});
 }
 async function load(input:HTMLInputElement){
  const file=input.files?.[0];
  if(!file)return;
  input.value='';busy=true;status='Reading your product file…';message='';errors=[];
  try{
   if(file.size>5000000)throw Error('Use a file smaller than 5 MB.');
   const csv=/\.csv$/i.test(file.name);
   if(!csv&&(!/\.pdf$/i.test(file.name)||await file.slice(0,5).text()!=='%PDF-'))throw Error('Choose a PDF or CSV file.');
   const data=csv?{...parseIngestionCsv(await file.text()),images:[],scanned:false}:await importPdf(file);
   scanned=!!data.scanned;
   original=csv?undefined:file;
   const photos=data.images;
   errors=data.errors.map(e=>'Row '+e.row+' · '+e.reason);
   if(data.products.length>250)throw Error('Split the file into batches of 250 or fewer.');
   rows=data.products.map((p,index)=>{
    const r=createReview(p);
    if(!r.photo&&photos.length===data.products.length&&!data.errors.length)r.photo=photos[index]??'';
    return r;
   });
   if(rows.length){
    await compare(rows,true);
   }
   status='';
   if(!rows.length&&!errors.length)message='No product records detected.';
  }catch(e){message=String(e)}finally{busy=false}
 }
 function calculate(goal:ClientObjective){
  try{
  if(!Number.isFinite(minMarginPct)||!Number.isFinite(discountPct))throw Error('Enter both pricing percentages.');
  invalidMargin=[];report=undefined;objective=goal;
  results=rows.map(row=>{
   row.minMarginPct=minMarginPct;row.discountPct=discountPct;
   const analysis=analyze(row,goal);
   return {row,analysis,expenses:analysis.additionalExpenses,cost:Math.min(analysis.manufacturingPrice,analysis.recommendedManufacturingPrice??analysis.manufacturingPrice),price:analysis.recommendedPrice};
  });
  go(3);
  }catch(e){message=String(e)}
 }
 function updateFinal(r:Result,i:number,field:'price'|'cost'|'expenses'|'desiredMargin',value:number){
  if(field==='price'){
   r.price=value;
   r.desiredMargin=undefined;
  }else if(field==='desiredMargin'&&Number.isNaN(value))r.desiredMargin=undefined;
  else r[field]=value;
  invalidMargin[i]=false;
  if(r.desiredMargin!==undefined){
   const price=priceForMargin(r.cost,r.desiredMargin,r.analysis.feePct,r.expenses);
   invalidMargin[i]=price===null;
   if(price!==null)r.price=price;
  }
 }
 async function finish(){
  busy=true;message='';status='Creating your final report…';
  try{
   const {clientReport}=await import('./client-report');
   report=await clientReport(results);
   go(4);if(import.meta.env.VITE_ASPN_HISTORY==='1')await save();
  }catch{message='Report could not be created. Check final values and retry.'}
  finally{busy=false;status=''}
 }
 function download(bytes:Uint8Array,name:string){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));
  link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),15000);
 }
 function reset(){
  minMarginPct=5;discountPct=5;
  generation++;signIn=false;needsRate=false;original=undefined;rows=[];results=[];objective=undefined;comparison=report=undefined;
  errors=[];status='';busy=false;go(0);
 }
</script>
<section id="analysis">
 <div class="row-bar">
  <div><small>ASPN / USD · INR</small><h2>Product analysis</h2></div>
  {#if rows.length}<button class="btn" disabled={busy&&step!==1} onclick={()=>{if(confirm('Discard this analysis and start over?'))reset()}}>Start over</button>{/if}
 </div>
 <ol>{#each steps as title,i}<li class:active={step===i} aria-current={i===step?'step':undefined}>0{i+1} · {title}</li>{/each}</ol>
 {#if rows[0]?.fx}
  {@const rate=rows[0].fx}
  <p>Frankfurter · USD 1 = INR {rate.rate} · Rate date {rate.date} · Retrieved {new Date(rate.fetchedAt).toLocaleString()}</p>
 {:else if rows.length&&step===2}
  <button class="btn" disabled={busy} onclick={async()=>{busy=true;try{await refreshRate()}catch(e){signIn=true;message=String(e)}finally{busy=false}}}>{busy?'Checking exchange rate…':'Retry exchange rate'}</button>
 {/if}
 {#if status}<p role="status">{status}</p>{/if}
 {#if errors.length}<article role="alert"><strong>{errors.length} rejected rows excluded</strong>{#each errors.slice(0,12) as error}<p>{error}</p>{/each}</article>{/if}
 {#if step===0}
   {#if archive?.clients.length}
    <label>Client<select value={archive.account} disabled={busy} onchange={e=>selectClient(e.currentTarget.value)}>
     {#each archive.clients as client}<option value={client.account}>{client.label} · {client.email}</option>{/each}
    </select></label>
   {/if}
   <article class="upload">
    <svg viewBox="0 0 40 40" width="44" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M8 2h16l8 8v28H8zM24 2v9h8M20 30V16m-6 6 6-6 6 6"/></svg>
    <h3>Upload a product PDF or CSV</h3>
    <label class="btn btn-primary">Upload PDF or CSV<input class="sr-only" type="file" accept=".pdf,application/pdf,.csv,text/csv" disabled={busy} onchange={e=>load(e.currentTarget)}/></label>
    <p>Up to 5 MB · 10 PDF pages · English scans supported. CSV reports are download-only.</p>
   </article>
   {#if archive?.items.length}
    <article><h3>Saved analyses</h3>
     {#each archive.items as item}<div class="row-bar"><span>{item.title} · {new Date(item.created).toLocaleString()}</span><a href={path(item.id,'original')} download>Original PDF</a>
      <a href={path(item.id,'comparison')} download>Comparison</a>
      <a href={path(item.id,'final_pdf')} download>Report</a>
      <button class="btn" disabled={busy} onclick={()=>restore(item.id)}>Reopen</button>
      <button class="btn" disabled={busy} onclick={()=>remove(item.id)}>Delete</button></div>{/each}
    </article>
   {/if}
 {:else if step===1}
  <h3>Comparing market prices</h3>
  {#if !busy}<button class="btn" onclick={()=>compare(rows.filter(row=>!row.checkedAt),signIn)}>Retry comparison</button>{/if}
 {:else if step===2}
  {#if needsRate}<p role="status">Exchange rate unavailable. Prices remain in the product currency.</p>{/if}
  {#if scanned}<p role="alert">Review the scanned names, costs and margins before continuing. Scanned pages do not include separate product photos.</p>{/if}
  {#if comparison}
   <article class="notice" role="status">
    <strong>{rows.some(r=>r.evidence.startsWith("Verification queued"))?"Preliminary comparison · verification queued":"Compared file created"}</strong>
    <p>{rows.length} products · {rows.filter(r=>r.offers.length<3).length} with limited market data. Automatic title and model matching can include different variants.</p>
    <button class="btn" onclick={()=>download(comparison!,'ASPN-comparison.pdf')}>Download comparison PDF</button>
   </article>
  {/if}
  {#each rows as row}
   <article>
    {#if row.photo}<img src={row.photo} alt={row.product.name}/>{/if}
    <strong>{row.product.name} · {row.product.sku??'Row '+row.product.row}</strong>
    <p>Cost {display(row.product.manufacturingPrice,row.product.currency??'INR',row.fx)} · Margin {row.product.profitMarginPct}% · Fees {row.product.feePct}%</p>
    <label>Target market<select disabled={busy||!row.fx} value={row.market} onchange={e=>switchMarket(row,e.currentTarget)}>
     <option value="USD">United States · USD</option><option value="INR">India · INR</option>
    </select></label>
    {#if row.evidence.startsWith('Search unavailable')}<button class="btn" disabled={busy} onclick={()=>{row.checkedAt='';void compare([row])}}>Retry search</button>{/if}
    {#if row.evidence.startsWith('Verification queued')}<button class="btn" disabled={busy} onclick={()=>compare([row])}>Check queued results</button>{/if}
    <Comparison {row}/>
   </article>
  {/each}
  <h3>What do you want to achieve?</h3><p>Choose one objective for this batch. You can return to compare another scenario.</p>
  <details>
   <summary>Pricing rules for this batch</summary>
   <div class="row-bar">
    <label>Minimum margin % (capped at target)<input type="number" min="0" max="99.99" step=".01" bind:value={minMarginPct}/></label>
    <label>Sales test discount %<input type="number" min="0" max="100" step=".01" bind:value={discountPct}/></label>
   </div>
  </details>
  <div class="choices">
   <button onclick={()=>calculate('sell_competitor')}><strong>Compete on price →</strong><p>Match the median of comparable offers where your cost floor allows it.</p></button>
   <button onclick={()=>calculate('increase_sales')}><strong>Increase existing sales →</strong><p>Test a lower price against the market median and viable floor. Sales growth is not guaranteed.</p></button>
  </div>
 {:else}
  <h3>{step===3?'Review your recommendations':'Your analysis is ready'}</h3>
  <p>{objective==='sell_competitor'?'Compete on price':'Increase existing sales'} · {results.length} products</p>
  {#if step===4}<article class="notice" role="status"><strong>Final report created</strong><button class="btn btn-primary" onclick={()=>download(report!,'ASPN-product-analysis.pdf')}>Download PDF</button></article>{/if}
  {#each results as r,i}
    {@const a=r.analysis}
   {@const base=a.currency??'INR'}
   {@const money=(n:number)=>display(n,base,r.row.fx)}
   {@const f=finalFigures(r.cost,r.price,a.feePct,r.expenses,a.targetMarginPct)}
   <article>
    <strong>{r.row.product.name}</strong>
    <p>Current {money(a.currentPrice)} {a.currentEstimated?'(estimated)':''} · {#if a.competitive}Market median {money(a.competitive.median)} · {a.competitive.count} offers {a.competitive.lowConfidence?'· Limited evidence':''}{:else}Cost-based estimate only{/if}</p>
    <div class="metrics">
     <span>Selling price<b>{money(a.recommendedPrice)}</b></span>
     <span>Margin at current cost<b>{a.suggestedMarginPct}%</b></span>
     <span>Maximum manufacturing cost<b>{a.recommendedManufacturingPrice===null?'Infeasible':money(a.recommendedManufacturingPrice)}</b></span>
    </div>
    <p>{a.note}</p>
    <p>Break-even {money(a.breakEvenFloor)} · Minimum viable {money(a.minViablePrice)} · Target {money(a.targetPrice)}</p>
    <p>Drop {money(a.priceDropAmount)} ({a.priceDropPct}%) · Increase {money(a.priceIncreaseAmount)} ({a.priceIncreasePct}%)</p>
    <p>Original total cost {money(a.totalCost)} including {money(a.additionalExpenses)} expenses · Fee {money(a.platformFee)} ({a.feePct}%) · Profit {money(a.unitProfit)}</p>
    <p>{#if a.costReductionAmount===null}No manufacturing cost can meet the target at this price.{:else}Cost reduction needed for {a.targetMarginPct}% margin · {money(a.costReductionAmount)} ({a.costReductionPct===null?'N/A':a.costReductionPct+'%'}){/if}</p>
    {#if step===3}
     <div class="row-bar">
      <label>Final unit cost {symbol(base)}<input type="number" min="0" step=".01" disabled={busy} value={r.cost} oninput={e=>updateFinal(r,i,'cost',e.currentTarget.valueAsNumber)}/></label>
      <label>Final expenses {symbol(base)}<input type="number" min="0" step=".01" disabled={busy} value={r.expenses} oninput={e=>updateFinal(r,i,'expenses',e.currentTarget.valueAsNumber)}/></label>
      <label>Final selling price {symbol(base)}<input type="number" min=".01" step=".01" disabled={busy} value={r.price} oninput={e=>updateFinal(r,i,'price',e.currentTarget.valueAsNumber)}/></label>
      <label>Final margin % (desired)<input type="number" min="0" step=".01" disabled={busy} value={r.desiredMargin} placeholder="Optional" oninput={e=>updateFinal(r,i,'desiredMargin',e.currentTarget.valueAsNumber)}/></label>
      {#if invalidMargin[i]}<p role="alert">Use non-negative costs and a desired margin below {100-a.feePct}%.</p>{/if}
     </div>
    {/if}
    {#if f&&!invalidMargin[i]}<strong>Cost {money(f.cost)} · Price {money(f.price)} · Unit profit {money(f.profit)} · Actual margin {f.margin}%</strong>
     <p>Expenses {money(f.expenses)} · Total cost {money(f.total)} · Platform fee {money(f.platformFee)}</p>
     {#if f.profit<0}<p role="alert">This scenario loses money per unit.</p>{:else if !f.meetsTarget}<p role="alert">Actual margin is below the original target.</p>{/if}
    {:else if !invalidMargin[i]}<p role="alert">Use non-negative costs and a positive selling price with at most two decimal places.</p>{/if}
   </article>
  {/each}
 {/if}
 {#if message}<p role="alert">{message} {#if signIn}<a target="_blank" rel="noopener" href="https://www.zenres.in/login?next=%2Faspn">Sign in to Zenres</a>{/if}</p>{/if}
 <div class="row-bar">
  {#if step===3&&comparison}<button class="btn" disabled={busy} onclick={()=>go(2)}>Back</button>{/if}
  {#if step===3}<button class="btn btn-primary" disabled={busy||invalidMargin.some(Boolean)||results.some(r=>!finalFigures(r.cost,r.price,r.analysis.feePct,r.expenses,r.analysis.targetMarginPct))} onclick={finish}>Create final report</button>
  {:else if step===4}
   <button class="btn" disabled={busy} onclick={()=>{report=undefined;go(3)}}>Edit final figures</button>
  {/if}
 </div>
</section>
<style>
 .notice{background:var(--accent-soft);border-color:var(--text-2)}
 section{max-width:1080px;margin:auto;display:grid;gap:18px;grid-template-columns:minmax(0,1fr);overflow-wrap:anywhere}
 h2{font-size:clamp(28px,4vw,42px);letter-spacing:-.045em;margin:3px 0}
 h3{font-size:22px;letter-spacing:-.03em;margin:0}
 small{font:12px monospace;letter-spacing:.09em}
 ol{padding:0;display:flex;list-style:none;gap:6px;flex-wrap:wrap}
 li{flex:1;padding:12px 0;border-top:2px solid var(--border);color:var(--text-2);font-size:13px}
 li.active{border-color:var(--text);color:var(--text);font-weight:650}
 article,.choices button{padding:clamp(16px,3vw,32px);border:1px solid var(--border);border-radius:18px;background:var(--surface);display:grid;gap:14px;grid-template-columns:minmax(0,1fr);text-align:left}
 .choices button:hover{background:var(--accent-soft)}
 .upload{justify-items:center;text-align:center;padding:48px 18px;background:linear-gradient(135deg,var(--surface),var(--accent-soft))}
 .upload label{display:inline-flex;align-items:center;cursor:pointer}
 .upload label:focus-within{outline:2px solid}
 section :global(p),.metrics span{font-size:14px;color:var(--text-2);line-height:1.55;margin:0}
 .row-bar,section :global(form){display:flex;align-items:end;justify-content:space-between;gap:12px;flex-wrap:wrap}
 section :global(label:not(.btn)){display:grid;gap:6px;min-width:0;font-size:13px;flex:1 1 160px}
 section :global(select),section :global(input:not(.sr-only)){min-width:0;width:100%;background:var(--surface);color:inherit;border:1px solid var(--border);border-radius:9px;padding:11px}
 section :global(button:disabled){opacity:.5;cursor:not-allowed}
 .choices,.metrics{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr))}
 .metrics span{padding:14px;background:var(--accent-soft);border-radius:10px}
 b{display:block;font-size:22px;color:var(--text)}
 img{max-width:120px;max-height:120px;border-radius:10px}
 article,.row-bar,.row-bar>*{min-width:0}
 .row-bar:empty{display:none}
 @media(max-width:650px){.row-bar>button,.row-bar>label{flex-basis:100%}.row-bar>button{white-space:normal;height:auto;min-height:44px}li:not(.active){display:none}}
</style>
