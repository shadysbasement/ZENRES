import {error} from '@sveltejs/kit';

export async function readLimited(request:Request,limit:number){
	if(Number(request.headers.get('content-length'))>limit)error(413);
	const reader=request.body?.getReader();
	if(!reader)error(400);
	const body=new Uint8Array(limit);
	let size=0;
	try {
		for(;;){
			const {done,value}=await reader.read();
			if(done)break;
			if(value.length>limit-size){
				await reader.cancel();
				error(413);
			}
			body.set(value,size);
			size+=value.length;
		}
	} finally {reader.releaseLock();}
	return body.subarray(0,size);
}
