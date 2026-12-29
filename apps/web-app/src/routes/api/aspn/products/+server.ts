import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {env} from '$env/dynamic/private';
import {error,json} from '@sveltejs/kit';
import {readLimited} from '$lib/server/aspn-body';
import {priorSales} from '$lib/catalogue';
import {validPrice} from '$lib/aspn';
import type {RequestHandler} from './$types';

// Input travels over stdin, hex encoded so data can never introduce SQL or psql commands.
function literal(v:string){return "convert_from(decode('"+Buffer.from(v).toString('hex')+"','hex'),'UTF8')";}
async function run(owner:string,sql:string) {
	const root=env.ASPN_PG;
	if(!root)error(503,'Catalogue is offline');
	return new Promise<string>((resolve,reject)=>{
		const child=execFile(root+'/bin/psql',['-XqAtw','-v','ON_ERROR_STOP=1','-h','/run/aspnpg','-d','aspn'],
			{env:{LD_LIBRARY_PATH:root+'/lib'},timeout:10000,maxBuffer:32*1024*1024},
			(err,out)=>err?reject(errorResponse()):resolve(out.trim()));
		child.stdin?.on('error',()=>reject(errorResponse()));
		child.stdin?.end(`BEGIN; SET LOCAL statement_timeout='6s'; SET LOCAL timezone='UTC';
			SELECT set_config('aspn.owner',${literal(owner)},true) AS who \\gset
			SELECT pg_advisory_xact_lock(hashtextextended(current_setting('aspn.owner'),0)) AS locked \\gset
			${sql}
			COMMIT;`);
	}).catch(()=>error(503,'Catalogue unavailable. Retry the same order ID after reconnecting.'));
}
function parse(raw:string){
	try{return JSON.parse(raw);}catch{error(503,'Invalid database response. Refresh the catalogue.');}
}
function errorResponse(){return new Error('Local catalogue transaction failed');}
const handle:RequestHandler=async({locals,request,cookies,url})=>{
	if(request.headers.get('sec-fetch-site')==='cross-site')error(403);
	let guest=cookies.get('aspn_guest');
	if(!guest || !/^[a-f0-9-]{36}$/.test(guest)){
		guest=randomUUID();
		cookies.set('aspn_guest',guest,{path:'/',httpOnly:true,sameSite:'strict',secure:url.protocol==='https:',maxAge:31536000});
	}
	const owner=locals.user?.id?'account:'+locals.user.id:'guest:'+guest;
	const respond=(data:unknown)=>json(data,{headers:{'cache-control':'private,no-store'}});
	if(request.method==='GET'){
		const out=await run(owner,`SELECT coalesce(jsonb_agg(data || jsonb_build_object('revision',revision,'sales',
			(SELECT coalesce(jsonb_agg(dayrow),'[]') FROM
			(SELECT sold_at AS day,count(*) AS units,sum(price)/100.0 AS total FROM aspn_sales
			 WHERE product=p.id GROUP BY sold_at ORDER BY sold_at DESC) dayrow)) ORDER BY updated DESC),'[]') FROM aspn_products p;`);
		return respond(parse(out));
	}
	if(request.headers.get('origin')!==url.origin || request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')error(403);
	const raw=new TextDecoder().decode(await readLimited(request,400000));
	let x;
	try{x=JSON.parse(raw);}catch{error(400);}
	if(!x || typeof x!=='object')error(400);
	const create=x.action==='create';
	const id=x.id;
	if(typeof id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))error(400);
	const key="id='"+id+"'::uuid";
	let sql:string;
	if(x.action==='sale'){
		if(x.campaignId!==undefined && (typeof x.campaignId!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x.campaignId)))error(400);
		const campaign=x.campaignId?"'"+x.campaignId+"'::uuid":'NULL::uuid';
		const refs=Array.isArray(x.orders)?x.orders.map((v:unknown)=>typeof v==='string'?v.toUpperCase():null):null;
		if(!Array.isArray(refs)||!refs.length||refs.length>3000||!refs.every(r=>typeof r==='string'&&/^[A-Z0-9._-]{1,80}$/.test(r))||!validPrice(x.price))error(400);
		sql=`WITH incoming AS (SELECT DISTINCT value AS ref FROM jsonb_array_elements_text(${literal(JSON.stringify(refs))}::jsonb)),
			fresh AS (SELECT ref FROM incoming WHERE NOT EXISTS(SELECT 1 FROM aspn_sales WHERE order_ref=ref)),
			q AS (SELECT count(*)::int AS n FROM fresh),
			changed AS (UPDATE aspn_products SET data=jsonb_set(data,'{stock}',to_jsonb((data->>'stock')::int-q.n)),
				revision=revision+1,updated=now() FROM q WHERE ${key} AND (data->>'price')::numeric=${x.price} AND (data->>'stock')::int>=q.n AND q.n>0 RETURNING id),
			inserted AS (INSERT INTO aspn_sales(product,order_ref,campaign_id,price) SELECT id,ref,${campaign},${Math.round(x.price*100)} FROM changed,fresh RETURNING order_ref),
			accepted AS (SELECT order_ref FROM inserted UNION ALL
				SELECT order_ref FROM aspn_sales JOIN incoming ON ref=order_ref
				WHERE product='${id}' AND campaign_id=${campaign} AND price=${Math.round(x.price*100)})
			SELECT json_build_object('added',(SELECT count(*) FROM inserted),'needed',(SELECT n FROM q),'orders',(SELECT coalesce(json_agg(order_ref),'[]') FROM accepted));`;
		const result=parse(await run(owner,sql));
		if(result.needed && !result.added)error(409,'Check available stock, saved price and product availability. No sales added.');
		return respond({...result,skipped:refs.length-result.added});
	}
	if(!create && (!Number.isSafeInteger(x.revision)||x.revision<1))error(400);
	const where=key+(create?'':' AND revision='+x.revision);
	if(x.action==='prior'){
		if(typeof x.csv!=='string'||x.csv.length>2048)error(400);
		const created=await run(owner,`SELECT data->>'created' FROM aspn_products WHERE ${where};`);
		if(!created)error(409,'Refresh the catalogue and reopen the product.');
		let prior;
		try{prior=priorSales(x.csv,Number(created));}catch(e){error(400,e instanceof Error?e.message:'Invalid daily totals');}
		sql=`UPDATE aspn_products SET data=jsonb_set(data,'{prior}',${literal(JSON.stringify(prior))}::jsonb),revision=revision+1,updated=now() WHERE ${where} RETURNING id;`;
	}
	else if(x.action==='delete') sql='DELETE FROM aspn_products WHERE '+where+' RETURNING id;';
	else {
		if(!create && x.action!=='edit')error(400);
		const {name,price,cost,fee,margin,stock,minimum,photo,comparison}=x;
		if(typeof name!=='string'||!name.trim()||name.length>100||!validPrice(price)||(cost!==0&&!validPrice(cost))||
			![fee,margin].every(n=>Number.isFinite(n)&&n>=0)||fee+margin>=100||
			![stock,minimum].every(n=>Number.isInteger(n)&&n>=0&&n<=1000000)||
			typeof photo!=='string'||photo.length>300000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(photo))error(400,'Check name, photo, cost, price, stock and percentages.');
		const data=literal(JSON.stringify({id,name:name.trim(),price,cost,fee,margin,stock,minimum,photo}))+'::jsonb';
		let snapshot='[]';
		if(comparison){
			const {low,median,high}=comparison;
			if(![low,median,high].every(validPrice)||low>median||median>high)error(400);
			snapshot=JSON.stringify([{low,median,high,time:Date.now()}]);
		}
		const history=literal(snapshot)+'::jsonb';
		sql=create?`INSERT INTO aspn_products(id,data) SELECT '${id}',${data}||jsonb_build_object('created',${Date.now()},'history',${history})
			WHERE (SELECT count(*) FROM aspn_products)<75 ON CONFLICT DO NOTHING RETURNING id;`:
			`UPDATE aspn_products SET revision=revision+1,updated=now(),data=data||${data}||jsonb_build_object('history',
				CASE WHEN jsonb_array_length(data->'history')>=180 AND '${snapshot==='[]'?'no':'yes'}'='yes' THEN ((data->'history')-0)||${history}
				ELSE (data->'history')||${history} END) WHERE ${where} RETURNING id;`;
	}
	const result=await run(owner,sql);
	if(!result && create && await run(owner,`SELECT id FROM aspn_products WHERE ${key};`))
		error(409,'Already saved. Refresh and open the product.');
	if(!result)error(409,create?'Catalogue limit reached (75).':'Product changed. Refresh the catalogue before editing.');
	return respond({id});
};
export const GET=handle;
export const POST=handle;
