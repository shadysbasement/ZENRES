// Invoked by the ASPN Paperclip process adapter, inside its private network.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {safeQuery} from './policy.mjs';
const job=JSON.parse(await readFile('/state/request.json','utf8'));
const query=safeQuery(job.query);
if(!query||query!==job.query||!['in','us'].includes(job.market))throw Error('Unapproved ASPN payload');
const result={id:job.id,query,market:job.market,run:process.env.PAPERCLIP_RUN_ID};
await writeFile('/state/result.tmp',JSON.stringify(result),{mode:0o600});
await rename('/state/result.tmp','/state/result.json');
console.log('ASPN product lookup approved. No model API invoked.');
