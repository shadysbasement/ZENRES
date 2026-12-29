import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeQuery,freeQuota} from './policy.mjs';

test('shopping discloses public product terms only',()=>{
 assert.equal(safeQuery('PrivateClient Office Table USD 120.00 35%'),'office table');
 assert.equal(safeQuery('Logitech M185 wireless mouse'),'logitech m185 wireless mouse');
 assert.equal(safeQuery('Confidential Client 12345'),null);
 assert.equal(safeQuery('buy PrivateCo industrial pump INC10002'),'buy industrial pump');
 for(const value of ['desk contact@example.com','https://example.org/desk','desk 9876543210','/home/me/table.pdf','client ₹500'])assert.equal(safeQuery(value),null);
});
test('unverified, exhausted, or paid plans cannot perform a search',()=>{
 const free={plan_name:'Free Plan',plan_searches_left:2};
 assert.equal(freeQuota(free,2),true);
 for(const value of [null,{}, {...free,plan_name:'Paid'}, {...free,plan_searches_left:'2'}, {...free,plan_searches_left:0}])assert.equal(freeQuota(value,1),false);
 assert.equal(freeQuota(free,3),false);
});

test('provider boundary only receives sanitized text under verified free quota',async()=>{
 const {search}=await import('../aspn-shopping.mjs');
 const previous=process.env.SERPAPI_KEY;
 const original=globalThis.fetch;
 try{
  process.env.SERPAPI_KEY='test-only';
  const calls=[];
  let plan='Paid';
  globalThis.fetch=async url=>{
   calls.push(new URL(url));
   return Response.json(calls.at(-1).pathname==='/account.json'?{plan_name:plan,plan_searches_left:10}:{shopping_results:[]});
  };
  await assert.rejects(search('secret@example.com table',['in']));
  assert.equal(calls.length,0);
  await assert.rejects(search('table',['in']));
  assert.equal(calls.length,1);
  plan='Free Plan';
  await search('ConfidentialCreditor Office Table USD 100',['in']);
  assert.equal(calls.at(-1).searchParams.get('q'),'office table');
  assert.equal(calls.length,3);
 }finally{
  globalThis.fetch=original;
  if(previous===undefined)delete process.env.SERPAPI_KEY;else process.env.SERPAPI_KEY=previous;
 }
});

test('only allowlisted words and a market reach Paperclip; a planner cannot broaden a query',async()=>{
 const {planSearch}=await import('./client.mjs');
 const calls=[];
 const run=async job=>{calls.push(job);return {...job,run:'local'}};
 assert.equal(await planSearch('secret@example.org','us',run),null);
 await planSearch('PrivateCo Office Table USD 120','us',run);
 assert.deepEqual(calls,[{query:'office table',market:'us'}]);
 await assert.rejects(planSearch('table','in',async()=>({query:'leaked',market:'in',run:'local'})));
 await assert.rejects(planSearch('table','in',async()=>{throw Error('unavailable')}));
});
