import {safeQuery,freeQuota} from './aspn-paperclip/policy.mjs';
// Run on the host. The isolated VM only reads the resulting file via ASPN's folder picker.
import { writeFile, rename, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import {report,markets} from './aspn-verify/market.mjs';
export {report};
export async function search(query,codes,rows=[]) {
  query=safeQuery(query);
  if(!query||!Array.isArray(codes)||!codes.length||codes.some(code=>!Object.hasOwn(markets,code)))throw Error('ASPN blocked unverified search input.');
  const key=process.env.SERPAPI_KEY;
  if (!key) throw Error('Missing local SerpApi key.');
  const options={redirect:'error',signal:AbortSignal.timeout(10000)};
  const account=await fetch('https://serpapi.com/account.json?api_key='+encodeURIComponent(key),options)
    .then(r=>r.ok?r.json():null).catch(()=>null);
  if (!freeQuota(account,codes.length))
    throw Error('Free quota unavailable. Check the SerpApi account.');
  let rates=[];
  if(codes.some(c=>c!=='in')) {
    const result=await fetch('https://api.frankfurter.dev/v2/rates?base=INR&quotes=USD,GBP,AUD',
      {redirect:'error',signal:AbortSignal.timeout(6000)}).then(r=>r.json()).catch(()=>[]);
    if(Array.isArray(result)) rates=result;
  }
  return report(query,codes,key,fetch,rates,rows);
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const [, ,query,...codes] = process.argv;
    process.loadEnvFile(join(homedir(),'.config/zenres/aspn.env'));
    const html = await search(query,codes.length?codes:['in','us']);
    const dir = join(homedir(),'Zenres-ASPN');
    await mkdir(dir,{recursive:true,mode:0o700});
    const target = join(dir,'shopping.html');
    const tmp = target+'.'+process.pid;
    await writeFile(tmp,html,{mode:0o600,flag:'wx'});
    await rename(tmp,target);
    console.log('Open for international results or import in ASPN for INR comparisons:',target);
  } catch (error) { console.error(error.message); process.exitCode=1; }
}
