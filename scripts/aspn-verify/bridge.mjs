import {localVerify} from './qwen.mjs';
import {safeQuery} from '../aspn-paperclip/policy.mjs';
import {setTimeout as delay} from 'node:timers/promises';
export async function remote(query,market,action){
 const {ASPN_WORKER_URL:url,ASPN_WORKER_TOKEN:token}=process.env;
 if(!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(url)||!token||token.length<32||
   !query||safeQuery(query)!==query||!['in','us'].includes(market))return null;
 const res=await fetch(url+'/verify',{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
  headers:{authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify({query,market,action})});
 return res.ok?res.json():null;
}
export async function route(query,market,search,local=localVerify,cloud=remote){
 const send=action=>cloud(query,market,action).catch(()=>null);
 const reserved=await send('reserve');
 if(Array.isArray(reserved?.rows))return reserved;
 try{
  const rows=await search();
  const result=await local(query,rows);
  if(reserved)await send('cancel');
  return result;
 }catch{
  let result=await send('run');
  const deadline=Date.now()+18000;
  while(result?.pending&&Date.now()<deadline){
   await delay(1500);
   result=await send('read');
  }
  if(Array.isArray(result?.rows))return result;
  if(result?.pending)return {pending:true};
  throw Error('Verification unavailable');
 }
}
