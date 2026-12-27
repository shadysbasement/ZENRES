import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {homedir,tmpdir} from 'node:os';
import {request} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {verify} from './verify.mjs';

function call(socketPath,path,body){
 return new Promise((resolve,reject)=>{
  const req=request({socketPath,path,method:body?'POST':'GET',signal:AbortSignal.timeout(body?25000:1000),
   headers:{'Content-Type':'application/json'}},res=>{
   let raw='';
   res.on('error',reject);
   res.on('data',c=>raw+=c);
   res.on('end',()=>{
    try{resolve(JSON.parse(raw))}catch(e){reject(e)}
   });
  });
  req.on('error',reject);
  req.end(body&&JSON.stringify(body));
 });
}
let active;
async function stop(){
 if(!active)return;
 const {child,closed,dir,idle}=active;
 active=undefined;
 clearTimeout(idle);
 child.kill('SIGKILL');
 await closed;
 await rm(dir,{recursive:true,force:true});
}
process.on('exit',()=>active?.child.kill('SIGKILL'));
async function ask(size,text,n){
 if(active?.size!==size||active.child.exitCode!==null){
  await stop();
  const dir=await mkdtemp(tmpdir()+'/aspn-qwen-');
  const socket=dir+'/qwen.sock';
  const root=homedir()+'/.local/share/vertex';
  const bin=root+'/app/runtime/bin';
  const child=spawn(bin+'/llama-server',['--host',socket,'-m',root+'/models/Qwen3.5-'+size+'B-Q4_K_M.gguf',
   '-ngl','auto','-c','2048','-np','1','--reasoning','off','--jinja','--threads','4'],
   {stdio:'ignore',env:{HOME:homedir(),LD_LIBRARY_PATH:bin+':'+homedir()+'/Vertex/.cuda13/nvidia/cu13/lib'}});
  const closed=new Promise(resolve=>child.once('close',resolve));
  let failed=false;
  child.once('error',()=>failed=true);
  active={size,child,closed,dir,socket};
  const deadline=Date.now()+35000;
  while((await call(socket,'/health').catch(()=>null))?.status!=='ok'){
   if(failed||child.exitCode!==null||Date.now()>deadline)throw Error('Local model unavailable');
   await delay(200);
  }
 }
 clearTimeout(active.idle);
 const result=await call(active.socket,'/v1/chat/completions',{messages:[{role:'user',content:text}],
  temperature:0,max_tokens:48,grammar:'root ::= [01]{'+n+'}'});
 active.idle=setTimeout(stop,45000);
 return result.choices[0].message.content;
}
export async function localVerify(query,rows){
 try{
  return await verify(query,rows,[9,4].map(size=>['qwen-'+size+'b',async(text,n)=>{
   try{return await ask(size,text,n)}catch(e){await stop();throw e}
  }]));
 }catch(e){await stop();throw e}
}
export {stop};
