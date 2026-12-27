import {report} from './aspn-shopping.mjs';
import {parseMarket} from '../apps/web-app/src/lib/aspn-market.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';

test('country routing, currency isolation and ASPN import',async()=>{
  const calls=[];
  const html=await report('coffee maker',['in','us','gb','au','in'],'secret123',async url=>{
    calls.push(url.searchParams.get('gl'));
    assert.equal(url.searchParams.get('q'),'coffee maker');
    const shopping_results=['₹100','$100','£100','A$100','₹100/month'].map(price=>({
      title:'Maker </script>',source:'Store',price,extracted_price:100
    }));
    return Response.json({shopping_results});
  });
  assert.deepEqual(calls,['in','us','gb','au']);
  for(const code of ['USD','INR','GBP','AUD']) assert.ok(html.includes(code+' 100'));
  assert.ok(!html.includes('secret123')&&!html.includes('Maker </script>'));
  assert.deepEqual(parseMarket(html),[{name:'Maker </script> — Store',price:100,url:''}]);
});
test('no key or invalid country fails before network; provider errors sanitized',async()=>{
  const fail=()=>{throw Error('key123')};
  await assert.rejects(report('item',['in'],'',fail),/SERPAPI_KEY/);
  await assert.rejects(report('item',['xx'],'key123',fail),/Usage/);
  await assert.rejects(report('item',['us'],'key123',fail),/Search failed for United States\./);
});

test('blank photographs cannot invent a shopping query',async()=>{
 const {execFileSync}=await import('node:child_process');
 const {identify}=await import('./aspn-vision.mjs');
 const blank=execFileSync('magick',['-size','320x320','xc:white','jpeg:-']);
 assert.deepEqual(await identify('data:image/jpeg;base64,'+blank.toString('base64')),{query:''});
});
