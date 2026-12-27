export type Currency='USD'|'INR';
export type Quote={rate:number;date:string;fetchedAt:string};
export const symbol=(c:Currency)=>c==='USD'?'$':'₹';
export function validRate(q?:Quote):q is Quote{
 return !!q && Number.isFinite(q.rate)&&q.rate>0&&/^\d{4}-\d{2}-\d{2}$/.test(q.date)
  && Number.isFinite(Date.parse(q.date))&&Number.isFinite(Date.parse(q.fetchedAt));
}
export function convert(n:number,from:Currency,to:Currency,q?:Quote){
 if(from===to)return n;
 if(!validRate(q))throw Error('A USD/INR rate is required to compare markets.');
 const value=from==='USD'?n*q.rate:n/q.rate;
 return Math.round((value+Number.EPSILON)*100)/100;
}
export function money(n:number,base:Currency,fx?:Quote,plain=false){
 const format=(value:number,c:Currency)=>plain?c+' '+value.toFixed(2):
  symbol(c)+value.toLocaleString(c==='USD'?'en-US':'en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const other=base==='USD'?'INR':'USD';
 return format(n,base)+(validRate(fx)?' ('+format(convert(n,base,other,fx),other)+')':'');
}
