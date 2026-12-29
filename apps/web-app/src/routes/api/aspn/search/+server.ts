import {env} from '$env/dynamic/private';
import {error,json} from '@sveltejs/kit';
import {readLimited} from '$lib/server/aspn-body';
import {report} from '../../../../../../../scripts/aspn-verify/market.mjs';
import {verify} from '../../../../../../../scripts/aspn-verify/verify.mjs';
import {providers} from '../../../../../../../scripts/aspn-verify/worker.mjs';
import {safeQuery,freeQuota} from '../../../../../../../scripts/aspn-paperclip/policy.mjs';
import type {RequestHandler} from './$types';

export const POST:RequestHandler=async({request,url,locals})=>{
 const endpoint=env.ASPN_WORKER_URL,token=env.ASPN_WORKER_TOKEN;
 if(!locals.user?.id)error(401);
 if(request.headers.get('origin')!==url.origin||request.headers.get('content-type')!=='application/json')error(403);
 const bytes=await readLimited(request,512);
 let body;
 try{body=JSON.parse(new TextDecoder().decode(bytes))}catch{error(400)}
 const {query,market}=body??{};
 if(!query||query!==safeQuery(query)||!['in','us'].includes(market))error(400);
 if(!endpoint&&env.SERPAPI_KEY){
  const key=env.SERPAPI_KEY;
  try{
   const quota=await fetch('https://serpapi.com/account.json?api_key='+encodeURIComponent(key),
    {redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!quota.ok||!freeQuota(await quota.json(),1))throw Error();
   const rows:import('$lib/aspn/competitors').RawCompetitorOffer[]=[];
   await report(query,[market],key,fetch,[],rows);
   const models=providers(env);
   const fallback={rows:rows.slice(0,16),provider:'rules'};
   const result=models.length?await verify(query,fallback.rows,models).catch(()=>fallback):fallback;
   return json(result,{headers:{'cache-control':'private, no-store'}});
  }catch{error(503)}
 }
 if(env.ASPN_HOSTED!=='1'||!endpoint||!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(endpoint)||!token||token.length<32)error(404);
 const res=await fetch(endpoint+'/verify',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify({query,market,action:'run'})});
 if(!res.ok)error(503);
 return json(await res.json(),{status:res.status,headers:{'cache-control':'private, no-store'}});
};
