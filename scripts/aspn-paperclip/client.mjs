import {request} from 'node:http';
import {fileURLToPath} from 'node:url';
import {safeQuery} from './policy.mjs';

const socketPath=fileURLToPath(new URL('../../apps/web-app/.aspn-local/paperclip/run/planner.sock',import.meta.url));
export function dispatch(job){
 return new Promise((resolve,reject)=>{
  const req=request({socketPath,path:'/plan',method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000)},res=>{
   let body='';
   res.on('error',reject);
   res.on('data',chunk=>{body+=chunk;if(body.length>1024)res.destroy(Error('Invalid planner response'))});
   res.on('end',()=>{
    try{
     if(res.statusCode!==200)throw Error('ASPN planner unavailable');
     resolve(JSON.parse(body));
    }catch(e){reject(e)}
   });
  });
  req.on('error',reject);
  req.end(JSON.stringify(job));
 });
}

export async function planSearch(raw,market,run=dispatch){
 const query=safeQuery(raw);
 if(!query||!['in','us'].includes(market))return null;
 const result=await run({query,market});
 if(!result?.run||result.query!==query||result.market!==market)throw Error('Invalid ASPN plan');
 return {query,market,run:result.run};
}
