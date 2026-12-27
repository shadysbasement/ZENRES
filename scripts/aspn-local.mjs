import {route} from './aspn-verify/bridge.mjs';
import {planSearch} from './aspn-paperclip/client.mjs';
import {safeQuery} from './aspn-paperclip/policy.mjs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { identify } from './aspn-vision.mjs';
import { search } from './aspn-shopping.mjs';

try {
  process.loadEnvFile(join(homedir(),'.config/zenres/aspn.env'));
} catch {
  // Optional: local /identify works without a SerpApi env file.
}
const cache = new Map();
let busy = false;
createServer(async(req,res)=>{
  const origin=req.headers.origin;
  if(req.headers.host!=='127.0.0.1:5186' || !['/search','/identify'].includes(req.url) ||
    !/^http:\/\/(localhost|127\.0\.0\.1):(5174|5181|5182)$/.test(origin)) {
    res.writeHead(403).end(); return;
  }
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Vary','Origin');
  res.setHeader('Access-Control-Allow-Headers','content-type');
  res.setHeader('Access-Control-Allow-Methods','POST');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  if(req.method==='OPTIONS'){res.writeHead(204).end();return;}
  if(req.method!=='POST'){res.writeHead(405).end('{}');return;}
  const contentType=req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if(contentType!=='application/json'){res.writeHead(415).end('{}');return;}
  if(busy){res.writeHead(429).end('{}');return;}
  busy=true;
  try {
    const limit=req.url==='/identify'?1500000:2048;
    const chunks=[];
    let size=0;
    for await(const chunk of req){
      size+=chunk.length;
      if(size>limit){res.writeHead(413).end('{}');return;}
      chunks.push(chunk);
    }
    let body;
    try { body=JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { res.writeHead(400).end('{}'); return; }
    if(req.url==='/identify'){
      res.end(JSON.stringify(await identify(body?.image)));
      return;
    }
    const {query,global,market='in'}=body ?? {};
    if(!['in','us'].includes(market)){res.writeHead(400).end('{}');return;}
    if(typeof query!=='string'||!query.trim()||query.length>120||typeof global!=='boolean'){
      res.writeHead(400).end('{}'); return;
    }
    const safe=safeQuery(query);
    if(!safe||global){res.writeHead(422).end('{"error":"privacy_filter"}');return}
    const key=JSON.stringify([origin,safe,market]);
    let record=cache.get(key);
    if(!record || Date.now()-record.time>3600000){
      const plan=await planSearch(safe,market);
      if(!plan)throw Error('No approved plan');
      const result=await route(plan.query,plan.market,async()=>{
        const rows=[];
        await search(plan.query,[plan.market],rows);
        return rows;
      });
      if(result.pending){res.writeHead(202).end(JSON.stringify(result));return}
      record={...result,time:Date.now()};
      if(cache.size>=50)cache.delete(cache.keys().next().value);
      cache.set(key,record);
    }
    res.end(JSON.stringify(record));
  }catch{
    res.writeHead(502).end('{}');
  }finally{busy=false;}
}).listen(5186,'127.0.0.1');
