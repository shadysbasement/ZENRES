import {roundRatio,major,minor} from './money';
export type Currency='USD'|'INR';
export type Quote={rate:number;date:string;fetchedAt:string};
export const symbol=(c:Currency)=>c==='USD'?'$':'₹';
export function validRate(q?:Quote):q is Quote{
 return !!q && Number.isFinite(q.rate)&&q.rate>0&&/^\d{4}-\d{2}-\d{2}$/.test(q.date)
  && Number.isFinite(Date.parse(q.date))&&new Date(q.date).toISOString().slice(0,10)===q.date&&Number.isFinite(Date.parse(q.fetchedAt));
}
function decimalFraction(value:number):[bigint,bigint]{
 const s=String(value).trim();
 const match=/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s);
 if(!match)throw Error('Invalid decimal number.');
 const sign=match[1]? -1n:1n;
 const intPart=match[2];
 const fracPart=match[3]??'';
 const exp=Number(match[4]??'0')-fracPart.length;
 const digits=BigInt(intPart+fracPart)*sign;
 if(exp>=0)return [digits*(10n**BigInt(exp)),1n];
 return [digits,10n**BigInt(-exp)];
}
export type Exchange = {from:Currency;to:Currency;quote?:Quote};

// A positive linear exchange preserves ordering. Convert a pair's midpoint
// as a single fraction so neither middle price is rounded prematurely.
export function convertPair(left:number,right:number,exchange?:Exchange){
 const sum=minor(left)+minor(right);
 if(!exchange||exchange.from===exchange.to)return major(roundRatio(sum,2n));
 const {from,quote}=exchange;
 if(!validRate(quote))throw Error('A USD/INR rate is required to compare markets.');
 const [num,den]=decimalFraction(quote.rate);
 return major(from==='USD'?roundRatio(sum*num,2n*den):roundRatio(sum*den,2n*num));
}
export function convert(n:number,from:Currency,to:Currency,q?:Quote){
 const amount=convertPair(Math.abs(n),Math.abs(n),{from,to,quote:q});
 return n<0?-amount:amount;
}
export function money(n:number,base:Currency,fx?:Quote,plain=false){
 const format=(value:number,c:Currency)=>plain?c+' '+value.toFixed(2):
  symbol(c)+value.toLocaleString(c==='USD'?'en-US':'en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const other=base==='USD'?'INR':'USD';
 return format(n,base)+(validRate(fx)?' ('+format(convert(n,base,other,fx),other)+')':'');
}
