// Local contract test. The fixture replaces the identity service only in this process tree.
const http=require('node:http');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {mkdtemp,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');

(async()=>{
 const dir=await mkdtemp(join(tmpdir(),'aspn-contract-'));
 const auth=http.createServer((req,res)=>{
  const id=/^zv_session=(alice|bob)$/.exec(req.headers.cookie||'')?.[1];
  if(req.url!=='/api/v1/auth/me'||!id)return res.writeHead(401).end();
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify({id}));
 });
 auth.listen(0,'127.0.0.1');await once(auth,'listening');
 const origin='http://127.0.0.1:4198';
 const child=spawn(process.execPath,['build'],{env:{...process.env,HOST:'127.0.0.1',PORT:'4198',ORIGIN:origin,
  AUTH_API_URL:'http://127.0.0.1:'+auth.address().port,ASPN_STAGE:'test',ASPN_LOCAL:'1',ASPN_ANALYSIS_DB:join(dir,'test.sqlite')}});
 const run=(owner,suffix='',body)=>fetch(origin+'/api/aspn/analyses'+suffix,{method:body?'POST':'GET',
  headers:{Cookie:'zv_session='+owner,Origin:origin,'Content-Type':'application/json'},body});
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Local app exited')}),
   delay(5000,null,{ref:false}).then(()=>{throw Error('Timeout')})]);
  const body=JSON.stringify({objective:'increase_sales',items:[{row:{product:{name:'Sample'},offers:[{price:51}],photo:''},cost:20,price:50}]});
  const saved=await run('alice','',body);
  assert.equal(saved.status,201);
  const {id}=await saved.json();
  const suffix='?id='+id;
  assert.equal(await (await run('alice',suffix)).text(),body);
  assert.equal((await run('bob',suffix)).status,404);
  assert.equal((await run('expired',suffix)).status,401);
  assert.deepEqual((await (await run('bob')).json()).items,[]);
  const began=Date.now();
  const reads=await Promise.all(Array.from({length:20},()=>run('alice',suffix)));
  assert(reads.every(r=>r.ok));
  console.log('Account isolation and expired session passed. 20 local reads in '+(Date.now()-began)+' ms.');
 }finally{
  if(child.exitCode===null){child.kill();await once(child,'exit')}
  auth.close();auth.closeAllConnections();
  await rm(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
