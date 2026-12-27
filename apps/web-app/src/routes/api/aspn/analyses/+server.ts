import {env} from '$env/dynamic/private';
import {error,json} from '@sveltejs/kit';
import postgres from 'postgres';
import {readLimited} from '$lib/server/aspn-body';
import {clientScope,historyStore} from '$lib/server/client-history';
import type {RequestHandler} from './$types';

const headers={'cache-control':'private, no-store'};
let store:ReturnType<typeof historyStore>;
let ready:Promise<void>|undefined;

const handle:RequestHandler=async({request,url,locals})=>{
 const user=locals.user;
 if(!user?.id)error(401);
 const params=url.searchParams;
 const scope=clientScope(user.id,params.get('client'),env.ASPN_INTERNAL_IDS);
 if(!scope)error(404);
 const {account,staff}=scope;
 if(request.method!=='GET' && (request.headers.get('origin')!==url.origin||!params.get('client')))error(403);
 if(!env.ASPN_DATABASE_URL)error(503);
 store??=historyStore(postgres(env.ASPN_DATABASE_URL,{max:2,prepare:false,idle_timeout:10,connect_timeout:6}));
 await (ready??=store.setup().catch(e=>{ready=undefined;throw e}));
 const id=params.get('id');
 if(id&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))error(404);
 if(request.method==='POST'){
  const type=request.headers.get('content-type')??'';
  if(!type.startsWith('multipart/form-data;'))error(415);
  const bytes=await readLimited(request,4400000);
  const form=await new Response(new Uint8Array(bytes),{headers:{'content-type':type}}).formData().catch(()=>error(400));
  const snapshot=form.get('snapshot');
  if(typeof snapshot!=='string')error(400);
  let data;
  try{data=JSON.parse(snapshot)}catch{error(400)}
  const items=data?.items;
  if(!Array.isArray(items)||!items.length||items.length>250||
     !['sell_competitor','increase_sales'].includes(data.objective)||
     items.some(i=>typeof i?.row?.product?.name!=='string'||!Array.isArray(i.row.offers)||
      !Number.isFinite(i.cost)||i.cost<0||!Number.isFinite(i.price)||i.price<=0))error(400);
  const files=[];
  for(const key of ['original','comparison','final_pdf']){
   const file=form.get(key);
   if(!file||typeof file==='string')error(400);
   const pdf=Buffer.from(await file.arrayBuffer());
   if(pdf.subarray(0,5).toString()!=='%PDF-')error(415);
   files.push(pdf);
  }
  const title=items[0].row.product.name.slice(0,120)+(items.length>1?' +'+(items.length-1):'');
  return json({id:await store.save(account,user.id,title,snapshot,files)},{status:201,headers});
 }
 if(request.method==='DELETE'){
  if(!id||!await store.remove(account,id))error(404);
  return new Response(null,{status:204,headers});
 }
 if(!id){
  await store.profile(user.id,user.org?.name||user.fullName||user.id,user.email||'');
  return json({account,clients:staff?await store.clients():[],items:await store.list(account)},{headers});
 }
 const file=params.get('file')??'snapshot';
 if(file!=='snapshot'&&file!=='original'&&file!=='comparison'&&file!=='final_pdf')error(404);
 const result=await store.read(account,id,file);
 if(!result)error(404);
 if(file==='snapshot')return json(result,{headers});
 return new Response(new Uint8Array(result),{headers:{...headers,'content-type':'application/pdf',
  'content-disposition':'attachment; filename="ASPN-'+file+'.pdf"'}});
};
export {handle as GET,handle as POST,handle as DELETE};
