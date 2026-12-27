import {env} from '$env/dynamic/private';
import {error,json} from '@sveltejs/kit';
import {validRate,type Quote} from '$lib/aspn/currency';
import type {RequestHandler} from './$types';
let cached:Quote|undefined;
export const GET:RequestHandler=async({locals})=>{
 if(env.ASPN_LOCAL!=='1'&&!locals.user?.id)error(404);
 if(!cached||Date.now()-Date.parse(cached.fetchedAt)>3600000){
  try{
   const res=await fetch('https://api.frankfurter.dev/v2/rate/USD/INR',{redirect:'error',signal:AbortSignal.timeout(6500)});
   if(!res.ok)throw Error();
   const {base,quote,date,rate}=await res.json();
   const next={rate,date,fetchedAt:new Date().toISOString()};
   const age=Date.now()-Date.parse(date);
   if(base!=='USD'||quote!=='INR'||!validRate(next)||age>7*86400000||age< -86400000)throw Error();
   cached=next;
  }catch{error(503,'USD/INR rate unavailable')}
 }
 return json(cached,{headers:{'cache-control':'no-store'}});
};
