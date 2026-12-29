import {safeQuery,freeQuota} from '../aspn-paperclip/policy.mjs';
import {report} from './market.mjs';
import {verify} from './verify.mjs';

function reply(data,status=200){
 return Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
}
export function providers(env,request=fetch){
 const list=[];
 if(env.WORKERS_FREE==='confirmed'&&env.AI){
  list.push(['workers-ai',async text=>{
   const result=await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fp8-fast',{
    messages:[{role:'user',content:text}],temperature:0,max_tokens:48
   });
   return result.response;
  }]);
 }
 if((env.GEMINI_ENABLED==='1'||env.GEMINI_UNBILLED==='confirmed')&&env.GEMINI_API_KEY){
  list.push(['gemini',async text=>{
   const response=await request('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{'x-goog-api-key':env.GEMINI_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({contents:[{parts:[{text}]}],generationConfig:{temperature:0,maxOutputTokens:256}})
   });
   if(!response.ok)throw Error('Gemini unavailable');
   return (await response.json()).candidates[0].content.parts.filter(p=>!p.thought).map(p=>p.text).join('');
  }]);
 }
 return list;
}
export async function processJob(env,id,request=fetch){
 const sql=(q,...args)=>env.DB.prepare(q).bind(...args);
 const now=Date.now();
 const job=await sql('UPDATE jobs SET due=?, attempts=attempts+1 WHERE id=? AND result IS NULL AND due<=? AND expires>? RETURNING *',now+300000,id,now,now).first();
 if(!job)return;
 try{
  const list=providers(env,request);
  if(!list.length||safeQuery(job.query)!==job.query)throw Error();
  let rows=[];
  if(job.listings)rows=JSON.parse(job.listings);
  else{
   if(!env.SERPAPI_KEY)throw Error();
   const account=await request('https://serpapi.com/account.json?api_key='+encodeURIComponent(env.SERPAPI_KEY),{redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!account.ok||!freeQuota(await account.json(),1))throw Error();
   await report(job.query,[job.market],env.SERPAPI_KEY,request,[],rows);
   await sql('UPDATE jobs SET listings=? WHERE id=?',JSON.stringify(rows),id).run();
  }
  const result=await verify(job.query,rows,list);
  await sql('UPDATE jobs SET listings=NULL,result=?,expires=? WHERE id=?',JSON.stringify(result),Date.now()+86400000,id).run();
 }catch{
  const retry=Date.now()+Math.min(3600000,300000*2**job.attempts);
  await sql('UPDATE jobs SET due=? WHERE id=?',retry,id).run();
 }
}
export default {
 async fetch(req,env,ctx){
  if(!env.ASPN_TOKEN||env.ASPN_TOKEN.length<32||req.headers.get('authorization')!=='Bearer '+env.ASPN_TOKEN)return reply({},403);
  if(env.WORKERS_FREE!=='confirmed')return reply({},503);
  if(req.method!=='POST'||new URL(req.url).pathname!=='/verify')return reply({},404);
  const body=await req.json().catch(()=>null);
  const {query,market,action}=body??{};
  if(!query||query!==safeQuery(query)||!['us','in'].includes(market)||!['reserve','run','cancel','read'].includes(action)||Object.keys(body).length!==3)return reply({},400);
  const id=market+':'+query;
  const sql=(q,...args)=>env.DB.prepare(q).bind(...args);
  const now=Date.now();
  if(action==='cancel'){
   await sql('DELETE FROM jobs WHERE id=? AND result IS NULL',id).run();
   return reply({});
  }
  await sql('DELETE FROM jobs WHERE id=? AND expires<=?',id,now).run();
  if(action==='reserve'||action==='run'){
   await sql('INSERT OR IGNORE INTO jobs(id,query,market,due,expires) VALUES(?,?,?,?,?)',id,query,market,now+180000,now+86400000).run();
  }
  const job=await sql('SELECT result FROM jobs WHERE id=?',id).first();
  if(job?.result)return reply(JSON.parse(job.result));
  if(action==='run'){
   await sql('UPDATE jobs SET due=? WHERE id=? AND attempts=0',now,id).run();
   ctx.waitUntil(processJob(env,id));
  }
  return reply({pending:!!job},job?202:404);
 },
 async scheduled(event,env){
  if(env.WORKERS_FREE!=='confirmed')return;
  const now=Date.now();
  await env.DB.prepare('DELETE FROM jobs WHERE expires<=?').bind(now).run();
  const {results}=await env.DB.prepare('SELECT id FROM jobs WHERE result IS NULL AND due<=? ORDER BY due LIMIT 4').bind(now).all();
  for(const {id} of results)await processJob(env,id);
 }
};
