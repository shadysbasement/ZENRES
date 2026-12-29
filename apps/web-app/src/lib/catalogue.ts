export type Snapshot={time:number;low:number;median:number;high:number};
export type Product={
	id:string;revision:number;name:string;photo:string;stock:number;minimum:number;
	cost:number;fee:number;margin:number;price:number;history:Snapshot[];
	prior?:{day:string;units:number}[];sales:{day:string;units:number;total:number}[];created:number;
};
export function outlook(p:Product,now=Date.now()) {
	const day=86400000;
	const today=Math.floor(now/day);
	const first=Math.min(p.created,...(p.prior??[]).map(s=>Date.parse(s.day)));
	const elapsed=Math.max(1,Math.min(28,today-Math.floor(first/day)+1));
	let recent=0,older=0;
	for(const sale of [...p.sales,...(p.prior??[])]){
		const age=today-Math.floor(Date.parse(sale.day)/day);
		if(age>=0 && age<7)recent+=sale.units;
		else if(age>=7 && age<28)older+=sale.units;
	}
	// Shrink the recent rate toward the observed baseline to reduce cold-start swings.
	const rate=(recent+(recent+older)/elapsed*7)/(Math.min(7,elapsed)+7);
	const demand=elapsed>=7 && recent+older>=3?Math.round(rate*7):null;
	const floor=Math.ceil(p.cost*100/(1-(p.margin+p.fee)/100)-1e-7)/100;
	const benchmark=p.history.at(-1)?.median;
	const pressure=!p.stock?'Sold out':p.stock<=p.minimum?'Low stock':
		demand===null?'Collecting sales':p.stock<demand?'Stockout risk':p.stock>Math.max(1,demand)*4?'High stock':'Balanced';
	const factor=demand===null || !benchmark?1:
		pressure==='Stockout risk'||pressure==='Low stock'?1.05:pressure==='High stock'?0.95:1;
	const suggested=p.stock?Math.max(floor,Math.round((benchmark??p.price)*factor*100)/100):null;
	return {demand,pressure,floor,suggested,factor,recent,benchmark};
}

// Prior daily totals are separate from fulfilled orders and never debit current inventory.
export function priorSales(csv:string,created:number){
	const [header,...lines]=csv.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
	if(header!=='date,units'||!lines.length||lines.length>28)throw Error('Expected date,units and 1–28 daily rows.');
	const cutoff=Math.floor(created/86400000);
	const days=new Set<string>();
	return lines.map(line=>{
		const [day,n,...rest]=line.trim().split(',').map(s=>s.trim());
		const time=Date.parse(day);
		const age=cutoff-time/86400000;
		if(rest.length || !/^\d{4}-\d{2}-\d{2}$/.test(day)|| !Number.isFinite(time) ||
			new Date(time).toISOString().slice(0,10)!==day || age<1 || age>28 || days.has(day) ||
			!/^\d{1,7}$/.test(n) || Number(n)>1000000)throw Error('Use unique dates in the 28 days before creation and whole units from 0 to 1,000,000.');
		days.add(day);
		return {day,units:Number(n)};
	});
}
