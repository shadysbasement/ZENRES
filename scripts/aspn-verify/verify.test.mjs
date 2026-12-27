import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {verify} from './verify.mjs';
import worker,{providers,processJob} from './worker.mjs';
import {route} from './bridge.mjs';

const rows=[{name:'Office table — Store',price:52},{name:'Chair — Vendor',price:12}];
test('negative decisions are valid and never invoke a second model',async()=>{
 let calls=0;
 const result=await verify('office table',rows,[['9b',async()=> '00'],['4b',()=>calls++]]);
 assert.deepEqual(result,{provider:'9b',rows:[]});
 assert.equal(calls,0);
});
test('invalid or missing output falls back, deduplicates and omits prices',async()=>{
 const result=await verify('office table',[...rows,rows[0]],[['9b',()=> '1'],['4b',text=>{
  assert.doesNotMatch(text,/52|Store/);
  return '1\n0';
 }]]);
 assert.equal(result.provider,'4b');
 assert.equal(result.rows.length,2);
});
test('failed local checks use cloud and successful ones cancel the reservation',async()=>{
 const actions=[];
 const cloud=async(q,m,a)=>{actions.push(a);return a==='run'?{rows}: {pending:true}};
 await route('office table','in',async()=>rows,async()=>({rows}),cloud);
 await route('office table','in',async()=>rows,async()=>{throw Error()},cloud);
 assert.deepEqual(actions,['reserve','cancel','reserve','run']);
});
test('Gemini requires explicit unbilled configuration and receives only public titles',async()=>{
 const env={GEMINI_API_KEY:'secret',AI:{run:()=>{throw Error()}}};
 assert.deepEqual(providers(env),[]);
 const result=await verify('office table',rows,providers({...env,WORKERS_FREE:'confirmed',GEMINI_UNBILLED:'confirmed'},async(url,opts)=>{
  assert.doesNotMatch(opts.body,/secret|52|Vendor/);
  return Response.json({candidates:[{content:{parts:[{text:'10'}]}}]});
 }));
 assert.equal(result.provider,'gemini');
});
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
 const env={ASPN_TOKEN:'x'.repeat(40),SERPAPI_KEY:'test',WORKERS_FREE:'confirmed',DB:{prepare:q=>({bind:(...args)=>{
  const s=db.prepare(q);
  return {run:()=>s.run(...args),first:()=>s.get(...args),all:()=>({results:s.all(...args)})};
 }})}};
 const send=(action,extra={},token=env.ASPN_TOKEN)=>worker.fetch(new Request('https://example.org/verify',{
  method:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify({query:'office table',market:'in',action,...extra})
 }),env,{});
 return {env,db,send};
}
test('authenticated, sanitized jobs only',async()=>{
 const {send}=setup();
 assert.equal((await send('reserve',{},'bad')).status,403);
 assert.equal((await send('reserve',{cost:12})).status,400);
 assert.equal((await send('reserve',{query:'office table jane@email.com'})).status,400);
});
test('offline job survives provider failure, then cron retries without new shopping request',async()=>{
 const {env,db,send}=setup();
 assert.equal((await send('reserve')).status,202);
 env.AI={run:()=>{throw Error()}};
 db.exec('UPDATE jobs SET due=0');
 let calls=0;
 await processJob(env,'in:office table',async url=>{
  calls++;
  return Response.json(String(url).includes('account.json')?{plan_name:'Free Plan',plan_searches_left:1}:
   {shopping_results:[{title:'Office table',source:'Store',extracted_price:52,price:'₹52'}]});
 });
 assert.equal(calls,2);
 assert.equal((await send('read')).status,202);
 db.exec('UPDATE jobs SET due=0');
 env.AI={run:async()=>({response:'1'})};
 await worker.scheduled({},env);
 const ready=await (await send('read')).json();
 assert.equal(ready.rows[0].price,52);
 db.exec('UPDATE jobs SET expires=0');
 assert.equal((await send('read')).status,404);
});
test('office desk synonym reaches verifier while report preserves source title',async()=>{
 const desk={name:'Modern office desk — Retailer'};
 const result=await verify('office table',[desk],[['9b',text=>{
  assert.match(text,/Modern office table/);
  return '1';
 }]]);
 assert.equal(result.rows[0].name,desk.name);
});

test('Gemini can be explicitly enabled independently of billing status',()=>{
 assert.equal(providers({GEMINI_ENABLED:'1'}).length,0);
 assert.equal(providers({GEMINI_ENABLED:'1',GEMINI_API_KEY:'test'})[0][0],'gemini');
});
