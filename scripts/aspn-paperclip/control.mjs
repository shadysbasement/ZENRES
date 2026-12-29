import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {networkInterfaces} from 'node:os';
import {safeQuery} from './policy.mjs';

if(Object.keys(networkInterfaces()).some(n=>n!=='lo'))throw Error('ASPN requires an isolated network');
const base='http://127.0.0.1:3100';
async function api(path,body){
 const response=await fetch(base+'/api'+path,{
  method:body?'POST':'GET',headers:{Origin:base,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)});
 const data=await response.json();
 if(!response.ok)throw Error(path+' '+response.status+' '+(data.error||'failed')+' '+JSON.stringify(data.details||{}).slice(0,300));
 return data;
}
const companies=await api('/companies');
if(companies.some(c=>c.name!=='ASPN'))throw Error('Unexpected company');
const company=companies[0]??await api('/companies',{name:'ASPN',description:'Private product analysis only'});
const path='/companies/'+company.id+'/agents';
const agents=await api(path);
const name='ASPN Query Planner';
const agent=agents.find(a=>a.name===name)??await api(path,{
 name,role:'ceo',adapterType:'process',
 adapterConfig:{command:'/usr/bin/node',args:['/app/policy/planner.mjs'],cwd:'/app',timeoutSec:10},
 runtimeConfig:{heartbeat:{enabled:false}}
});
if(agent.adapterType!=='process'||agents.some(a=>a.name!==name))throw Error('Unexpected agent configuration');
let busy=false;
async function dispatch(job){
 const id=randomUUID();
 await writeFile('/state/request.json',JSON.stringify({...job,id}),{mode:0o600});
 try{
  const run=await api('/agents/'+agent.id+'/heartbeat/invoke',{});
  if(!run.id)throw Error('Run not accepted');
  for(let i=0;i<80;i++){
   await delay(150);
   const state=await api('/heartbeat-runs/'+run.id);
   if(state.status==='succeeded'){
    const result=JSON.parse(await readFile('/state/result.json','utf8'));
    if(result.id!==id||result.run!==run.id||result.query!==job.query||result.market!==job.market)throw Error('Mismatched run');
    return result;
   }
   if(['failed','cancelled','timed_out'].includes(state.status))throw Error('Run '+state.status+' '+(state.error||''));
  }
  throw Error('ASPN planner timeout');
 }finally{
  await Promise.all(['request','result'].map(n=>rm('/state/'+n+'.json',{force:true})));
 }
}
const socket='/run/aspn/planner.sock';
await rm(socket,{force:true});
createServer(async(req,res)=>{
 if(req.url==='/health'&&req.method==='GET'){
  res.end(JSON.stringify({scope:'ASPN',network:'loopback-only',adapter:'process',modelSpend:0}));
  return;
 }
 if(req.url!=='/plan'||req.method!=='POST'||busy){res.writeHead(409).end();return}
 busy=true;
 try{
  let text='';
  for await(const chunk of req){text+=chunk;if(text.length>512){res.writeHead(413).end();return}}
  const {query,market}=JSON.parse(text);
  if(!query||safeQuery(query)!==query||!['in','us'].includes(market)){res.writeHead(400).end();return}
  res.end(JSON.stringify(await dispatch({query,market})));
 }catch(e){console.error(String(e).slice(0,350));res.writeHead(503).end()}
 finally{busy=false}
}).listen(socket,()=>console.log('ASPN planner ready'));
