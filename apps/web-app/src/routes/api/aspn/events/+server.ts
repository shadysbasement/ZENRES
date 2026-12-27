import {readLimited} from '$lib/server/aspn-body';
import {env} from '$env/dynamic/private';
import {database} from '$lib/server/aspn';
import type {RequestHandler} from './$types';

export const POST:RequestHandler=async ({request})=>{
	if(!env.ASPN_DB || !env.ASPN_WEBHOOK_SECRET) return new Response(null,{status:503});
	const body=await readLimited(request,131072);
	const status=database(env.ASPN_DB).receive(body,request.headers.get('x-razorpay-signature')??'',env.ASPN_WEBHOOK_SECRET);
	return new Response(null,{status});
};
