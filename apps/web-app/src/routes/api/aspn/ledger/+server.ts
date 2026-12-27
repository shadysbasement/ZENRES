import {readLimited} from '$lib/server/aspn-body';
import {env} from '$env/dynamic/private';
import {json,error} from '@sveltejs/kit';
import {database} from '$lib/server/aspn';
import type {RequestHandler} from './$types';

const handle:RequestHandler=async ({locals,request,url})=>{
	if(!locals.user?.id) error(401);
	if(!env.ASPN_DB) error(503);
	const db=database(env.ASPN_DB);
	if(request.method==='POST') {
		const contentType=request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
		if(request.headers.get('origin')!==url.origin || contentType!=='application/json') error(403);
		const raw=new TextDecoder().decode(await readLimited(request,2048));
		const item=await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null);
		if(!db.register(locals.user.id,item)) error(400);
	}
	return json(db.list(locals.user.id),{headers:{'cache-control':'private, no-store'}});
};
export const GET=handle;
export const POST=handle;
