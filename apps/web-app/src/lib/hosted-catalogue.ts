import {priorSales,type Product} from './catalogue';
import {validPrice} from './aspn';

export const hosted=import.meta.env.VITE_ASPN_HOSTED==='1';
type Book={products:Product[];orders:Map<string,{product:string;campaign?:string;price:number}>};
type Change=Partial<Product>&{action:string;csv?:string;orders?:string[];campaignId?:string;comparison?:Product['history'][number]};
export function changeBook(book:Book,x:Change){
	const {id,action}=x;
	if(!id)throw Error('Missing product ID.');
	const p=book.products.find(row=>row.id===id);
	if(action==='sale'){
		if(!p||x.price!==p.price)throw Error('Check saved price and product availability.');
		const orders=[...new Set(x.orders??[])];
		const fresh=orders.filter(ref=>!book.orders.has(ref));
		if(fresh.length>p.stock)throw Error('Not enough stock. No sales added.');
		const accepted=orders.filter(ref=>{
			const old=book.orders.get(ref);
			return !old || (x.campaignId && old.product===id && old.price===p.price && old.campaign===x.campaignId);
		});
		if(fresh.length){
			for(const ref of fresh)book.orders.set(ref,{product:id,campaign:x.campaignId,price:p.price});
			p.stock-=fresh.length;
			p.revision++;
			const day=new Date().toISOString().slice(0,10);
			const sale=p.sales.find(s=>s.day===day);
			if(sale){sale.units+=fresh.length;sale.total=Math.round((sale.total+fresh.length*p.price)*100)/100;}
			else p.sales.unshift({day,units:fresh.length,total:p.price*fresh.length});
		}
		return {added:fresh.length,orders:accepted};
	}
	if(action==='create' ? !!p : !p||p.revision!==x.revision)throw Error('Product changed. Refresh and reopen it.');
	if(action==='delete'){
		book.products=book.products.filter(row=>row.id!==id);
		for(const [ref,entry] of book.orders)if(entry.product===id)book.orders.delete(ref);
	}else if(action==='prior'&&p){
		p.prior=priorSales(x.csv??'',p.created);
		p.revision++;
	}else{
		const {name,price,stock,minimum,fee,margin,cost,photo}=x;
		if(!name?.trim()||!photo||price==null||!validPrice(price)||cost==null||cost!==0&&!validPrice(cost)||
			stock==null||minimum==null||![stock,minimum].every(n=>Number.isInteger(n)&&n>=0&&n<=1000000)||
			fee==null||margin==null||fee<0||margin<0||fee+margin>=100)throw Error('Check product name, costs, stock and percentages.');
		if(!p&&book.products.length>=75)throw Error('Catalogue limit reached (75).');
		const history=p?.history??[];
		if(x.comparison)history.push({...x.comparison,time:Date.now()});
		book.products=[{name,price,stock,minimum,fee,margin,cost,photo,id,revision:(p?.revision??0)+1,
			created:p?.created??Date.now(),sales:p?.sales??[],prior:p?.prior,history:history.slice(-180)},...book.products.filter(row=>row.id!==id)];
	}
	return {id};
}

// IndexedDB serializes concurrent writes across tabs for the same browser profile.
export async function browserCatalogue(owner:string,change?:object){
	const db=await new Promise<IDBDatabase>((resolve,reject)=>{
		const r=indexedDB.open('aspn-hosted',1);
		r.onupgradeneeded=()=>r.result.createObjectStore('books');
		r.onsuccess=()=>resolve(r.result);
		r.onerror=()=>reject(r.error);
	});
	try{
		return await new Promise<any>((resolve,reject)=>{
			const tx=db.transaction('books',change?'readwrite':'readonly');
			const store=tx.objectStore('books');
			const r=store.get(owner);
			let result:unknown;
			r.onsuccess=()=>{
				const book:Book=r.result??{products:[],orders:new Map()};
				try{
					if(change){result=changeBook(book,change as Change);store.put(book,owner);}
					else result=book.products;
				}catch(e){tx.abort();reject(e);}
			};
			tx.oncomplete=()=>resolve(result);
			tx.onabort=()=>reject(tx.error??Error('Browser storage unavailable.'));
		});
	}finally{db.close();}
}
