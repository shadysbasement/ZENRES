export type Campaign = {
	productId?:string; id:string; title:string; price:number; image:Blob; start:number; end:number;
	comparison?:{low:number;median:number;high:number}; layout?:string;
	paused:boolean; views:number; interest:number; orders:string[];
	/** Optional user-entered local ad spend in INR. */
	spend?:number;
	/** Optional user-entered landed unit cost (product + shipping) in INR. */
	unitCost?:number;
	/** Optional user-entered fee percentage of selling price (0..99.99). */
	feePct?:number;
};

export function status(c:Campaign, now:number) {
	if (now >= c.end) return 'Ended';
	if (c.paused) return 'Paused';
	return now < c.start ? 'Scheduled' : 'Active';
}

// Serialize changes through IndexedDB so concurrent tabs cannot overwrite counters.
export async function campaigns(owner:string, change?:(rows:Campaign[])=>void) {
	const db = await new Promise<IDBDatabase>((resolve,reject)=>{
		const request = indexedDB.open('zenres-aspn',1);
		request.onupgradeneeded = ()=>request.result.createObjectStore('campaigns');
		request.onsuccess = ()=>resolve(request.result);
		request.onerror = ()=>reject(request.error);
		request.onblocked = ()=>reject(new Error('Storage blocked by another tab.'));
	});
	try {
		return await new Promise<Campaign[]>((resolve,reject)=>{
			const tx = db.transaction('campaigns',change?'readwrite':'readonly');
			const store = tx.objectStore('campaigns');
			const request = store.get(owner);
			let rows:Campaign[];
			request.onsuccess = ()=>{
				rows = request.result ?? [];
				if (change) {
					try { change(rows); store.put(rows,owner); }
					catch (error) { tx.abort(); reject(error); }
				}
			};
			request.onerror = ()=>reject(request.error);
			tx.oncomplete = ()=>resolve(rows);
			tx.onabort = ()=>reject(tx.error ?? new Error('Storage transaction aborted.'));
		});
	} finally { db.close(); }
}

// Restricted CSV export: no quoted fields or customer details.
export function paidOrders(csv:string,price:number,existing:string[]) {
	const [header,...lines]=csv.trim().split(/\r?\n/);
	if(header!=='order_id,status,amount_inr' || !lines.length) throw Error('Invalid order export');
	const seen=new Set(existing);
	const added:string[]=[];
	for(const line of lines){
		const fields=line.split(',').map(s=>s.trim());
		const [id,status,amount]=fields;
		if(fields.length!==3 || !/^[a-z0-9._-]{1,80}$/i.test(id) || !/^\d+(\.\d{1,2})?$/.test(amount))
			throw Error('Invalid order export');
		const key=id.toUpperCase();
		if(status.toLowerCase()!=='paid' || Number(amount)!==price || seen.has(key)) continue;
		added.push(key);
		seen.add(key);
	}
	return {added,skipped:lines.length-added.length};
}

export function campaignTip(c:Campaign) {
	if(c.views<10) return 'Collect more views before comparing creatives.';
	if(!c.interest && !c.orders.length) return 'Try a different headline or layout and compare interest at the same price.';
	if(!c.orders.length) return 'Interest without recorded sales. Check order tracking, shipping and the offer before discounting.';
	return 'Compare revenue per view across the same product and time period. Preview views are included.';
}

// Server ledger amounts are integer paise. Weight each price by its retained units.
export function purchaseHistory(title:string,entries:{title:string;retained:number;price:number}[]) {
	const normalize=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');
	const key=normalize(title);
	if(!key || key==='featured product')return null;
	const matches=entries.filter(e=>normalize(e.title)===key && e.retained>0).sort((a,b)=>a.price-b.price);
	const count=matches.reduce((n,e)=>n+e.retained,0);
	if(count<3)return null;
	function at(index:number){
		for(const e of matches){
			if(index<e.retained)return e.price;
			index-=e.retained;
		}
		throw Error('Invalid purchase count');
	}
	return {count,median:Math.round((at(Math.floor((count-1)/2))+at(Math.floor(count/2)))/2)};
}
