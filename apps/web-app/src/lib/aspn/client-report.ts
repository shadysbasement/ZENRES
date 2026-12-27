import {PDFDocument,StandardFonts,PDFString,rgb,type PDFPage} from 'pdf-lib';
import {convert,type Currency} from './currency';
import type {ProductPricingAnalysis} from './pricing';
import { analyze, finalFigures, type Review } from './review';

export type Result = { row: Review; analysis: ProductPricingAnalysis; cost: number; price: number };
async function thumbnail(src: string): Promise<string> {
	if (typeof Image === 'undefined' || typeof document === 'undefined') {
		return src;
	}
	const img = new Image();
	img.src = src;
	await img.decode();
	const scale = Math.min(1, 480 / Math.max(img.naturalHeight, img.naturalWidth));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
	canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = 'white';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
	return canvas.toDataURL('image/jpeg', 0.86);
}

const ink=rgb(.08,.14,.19),muted=rgb(.29,.36,.4),peach=rgb(1,.76,.61),cream=rgb(1,.95,.9);
const paper=rgb(1,1,1),mist=rgb(.95,.965,.965),teal=rgb(.02,.37,.35);
const clean=(s:string)=>s.replaceAll('₹','INR ').replace(/[^\x20-\x7e\u00a0-\u00ff–—’•]/g,' ');
const pct=(n:number)=>Number(n.toFixed(2))+'%';
const stamp=(s:string)=>s.replace('T',' ').slice(0,16)+' UTC';
const amount=(v:number,c:Currency)=>c+' '+v.toFixed(2);

export function comparisonReport(rows:Review[]){
 return render(rows.map(row=>({row,analysis:analyze(row,'sell_competitor')})),true);
}
export function clientReport(results:Result[]){
 return render(results,false);
}

type Entry=Pick<Result,'row'|'analysis'> & Partial<Pick<Result,'cost'|'price'>>;

async function render(entries:Entry[],comparison:boolean){
 const pdf=await PDFDocument.create();
 const title=comparison?'MARKET COMPARISON':'PRODUCT ANALYSIS';
 pdf.setTitle('ASPN | '+title+' | '+entries[0].row.product.name);
 pdf.setAuthor('ZENRES');
 const regular=await pdf.embedFont(StandardFonts.Helvetica);
 const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const serif=await pdf.embedFont(StandardFonts.TimesRoman);
 const date=stamp(new Date().toISOString());
 let page:PDFPage;
 function box(x:number,top:number,width:number,height:number,color=mist){
  page.drawRectangle({x,y:842-top-height,width,height,color});
 }
 function text(s:string,x:number,top:number,size=10,font=regular,color=ink,max=520){
  const value=clean(s);
  const fit=Math.min(size,size*max/Math.max(font.widthOfTextAtSize(value,size),1));
  page.drawText(value,{x,y:842-top-fit,size:fit,font,color});
 }
 function lines(raw:string,width:number,size:number,font=regular){
  const out:string[]=[];
  let line='';
  for(let word of clean(raw).split(/\s+/)){
   if(font.widthOfTextAtSize(line+' '+word,size)>width&&line){out.push(line);line=''}
   while(font.widthOfTextAtSize(word,size)>width){
    let n=1;
    while(n<word.length&&font.widthOfTextAtSize(word.slice(0,n+1),size)<=width)n++;
    out.push(word.slice(0,n));word=word.slice(n);
   }
   line+=(line?' ':'')+word;
  }
  if(line)out.push(line);
  return out;
 }
 function paragraph(s:string,x:number,y:number,width:number,size=10){
  lines(s,width,size).forEach((l,i)=>text(l,x,y+i*(size+3),size,regular,muted,width));
 }
 function start(index:number,section:string){
  page=pdf.addPage([595,842]);
  box(0,0,595,64,ink);box(36,21,5,22,peach);
  text('ASPN',50,19,20,bold,paper);
  text('ZENRES    /    '+title,127,26,9,bold,peach);
  text('PRODUCT  '+(index+1)+' / '+entries.length,453,26,9,bold,paper,106);
  box(36,792,523,1);
  text('ZENRES    /    '+section,36,805,8,bold,muted,190);
  text('Generated '+date,242,805,8,regular,muted);
 }
 function link(url:string,x:number,top:number){
  if(!/^https?:\/\//i.test(url))return;
  try{
   const href=new URL(url).href;
   const annotation=pdf.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,842-top-13,x+66,842-top+2],
    Border:[0,0,0],A:{S:'URI',URI:PDFString.of(href.replaceAll('(','%28').replaceAll(')','%29'))}});
   page.node.addAnnot(pdf.context.register(annotation));
   text('View offer  >',x,top,8.5,bold,teal);
  }catch{ /* A missing link does not remove the seller or price. */ }
 }
 for(const [index,entry] of entries.entries()){
  const {row,analysis:a}=entry;
  const p=row.product,c=a.currency??'INR',market=row.market??'INR';
  const money=(v:number)=>amount(v,c);
  const alternate=(v:number,base:Currency=c)=>{
   const to=base==='USD'?'INR':'USD';
   return row.fx?amount(convert(v,base,to,row.fx),to):'';
  };
  const region=market==='USD'?'United States':'India';
  const benchmark=a.competitive;
  const photo=row.photo?await (async()=>{
   try{
    const image=await thumbnail(row.photo);
    return await pdf.embedJpg(image);
   }catch{return null}
  })():null;
  function hero(){
   box(36,87,523,158,mist);
   if(photo){
    const dims=photo.scaleToFit(158,158);
    page.drawImage(photo,{x:36+(158-dims.width)/2,y:842-87-(158+dims.height)/2,...dims});
   }else text('No image supplied',55,153,10,regular,muted);
   text('PRODUCT PROFILE    /    '+region.toUpperCase(),214,104,9,bold,teal);
   const names=lines(p.name,325,25,serif);
   if(names.length<=2)names.forEach((name,j)=>text(name,214,119+25*j,25,serif,ink,325));
   else lines(p.name,325,12,serif).forEach((name,j)=>text(name,214,118+12*j,12,serif,ink,325));
   text('Unit cost   '+money(a.manufacturingPrice)+'     /     Target margin   '+pct(a.targetMarginPct),214,180,10,bold,ink,334);
   text('Fees   '+pct(a.feePct)+'     /     '+(p.currentPrice?'Entered price':'Derived price')+'   '+money(a.currentPrice),214,198,10,regular,muted,334);
   text(p.sku?'SKU   '+p.sku:p.image.startsWith('data:')?'Embedded product image':'Image   '+p.image,214,217,8.5,regular,muted,334);
  }
  if(!comparison){
   const {cost,price}=entry;
   if(cost===undefined||price===undefined)throw Error('Final values missing');
   const final=finalFigures(cost,price,a.feePct);
   if(!final)throw Error('Check final figures');
   start(index,'PRICING REVIEW');
   hero();
   text('01    /    OBJECTIVE',36,264,9,bold,teal);
   text(a.objective==='sell_competitor'?'Compete on price':'Increase existing product sales',36,279,23,serif);
   const change=Math.round((a.recommendedPrice-a.currentPrice)*100)/100;
   const action=change>0?'Increase':change<0?'Decrease':'No change';
   const delta=change?(' by '+money(Math.abs(change))+(a.currentPrice?' ('+pct(Math.abs(change)/a.currentPrice*100)+')':'')):'';
   const basis=!benchmark?'Only cost and margin data were available.':!a.feasible?'The viable price floor limits the market comparison.':
    a.recommendedPrice===benchmark.median?'The recommended price matches the market median.':'The suggested test price respects the minimum viable price.';
   paragraph(action+delta+' from the '+(p.currentPrice?'entered':'derived')+' price. '+basis,36,311,522,10.5);
   const metrics:[string,string,string][]=[
    ['RECOMMENDED PRICE',money(a.recommendedPrice),alternate(a.recommendedPrice)],
    ['MARGIN',pct(a.suggestedMarginPct),'At original cost'],
    ['COST CEILING',money(a.recommendedManufacturingPrice),alternate(a.recommendedManufacturingPrice)],
    ['BREAK-EVEN',money(a.breakEvenFloor),alternate(a.breakEvenFloor)]
   ];
   metrics.forEach(([label,value,note],j)=>{
    const x=36+132*j;
    box(x,354,127,78,j===0?peach:mist);
    text(label,x+10,365,8,bold,ink,108);
    text(value,x+10,382,15,bold,ink,108);
    text(note,x+10,406,9,regular,muted,108);
   });
   text('02    /    COST AND MARGIN',36,454,9,bold,teal);
   const reduction=Math.max(0,a.manufacturingPrice-a.recommendedManufacturingPrice);
   const room=a.recommendedManufacturingPrice-a.manufacturingPrice;
   paragraph((reduction?'Reduce unit cost by '+money(reduction)+' to keep the target margin.':'No reduction needed. The current cost is '+money(room)+' below the ceiling.')+
     ' The cost ceiling preserves a '+pct(a.targetMarginPct)+' margin at the recommended price.',36,472,520);
   text('Minimum viable price   '+money(a.minViablePrice)+'     /     Maximum manufacturing cost   '+money(a.recommendedManufacturingPrice),36,518,9.5,bold,ink,521);
   box(36,551,523,133,ink);
   text('03    /    FINAL CLIENT FIGURES',52,565,9,bold,peach);
   text('Margin: '+pct(final.margin),410,562,12,bold,paper,130);
   const values:[string,number][]=[['Selling price',price],['Unit cost',cost],['Profit per unit',final.profit]];
   values.forEach(([label,value],j)=>{
    const x=52+j*166;
    text(label,x,591,10,regular,paper);
    text(money(value),x,606,18,bold,paper,150);
    text(alternate(value),x,631,10,regular,peach,148);
   });
   text('Unit profit = selling price less manufacturing cost and '+pct(a.feePct)+' fees.',52,658,9,regular,paper);
   text('04    /    WHAT TO CHECK',36,707,9,bold,teal);
   const risk=final.profit<0?'The final price results in a loss. ':final.margin<a.targetMarginPct?'The final margin falls below your target. ':'';
   paragraph(risk+(benchmark?'Compare specifications and delivery terms before adopting the price. Review the offers on the next page.':'No comparable prices were available. Treat these figures as cost estimates only.')+' Sales volume is not forecast.',36,726,522);
  }
  function evidenceHeader(continued=false){
   start(index,'MARKET EVIDENCE');
   if(comparison&&!continued)hero();
   const top=comparison&&!continued?266:87;
   text(continued?'MARKET EVIDENCE    /    CONTINUED':'MARKET EVIDENCE    /    '+region.toUpperCase(),36,top,9,bold,teal);
   text(comparison&&!continued?'Market comparison':p.name,36,top+14,25,serif,ink,520);
   let y=top+56;
   if(!continued){
    box(36,y,523,65,cream);
    const prices:[string,number|undefined][]=[['LOW',benchmark?.low],['MEDIAN',benchmark?.median],['HIGH',benchmark?.high]];
    prices.forEach(([label,value],j)=>{
     const x=48+j*137;
     text(label,x,y+8,8,bold,muted);
     text(value===undefined?'N/A':money(value),x,y+21,14,bold,ink,124);
     if(value!==undefined)text(alternate(value),x,y+41,9,regular,muted,124);
    });
    text('SOURCES',463,y+8,8,bold,muted);
    text(String(row.offers.length),463,y+19,20,bold,teal);
    y+=76;
    text((row.evidence||'Selected comparisons')+(row.checkedAt?'    /    '+stamp(row.checkedAt):''),36,y,9,regular,muted,521);
    y+=18;
    const note=!benchmark?'No matching prices. No market benchmark was calculated.':
     benchmark.high>benchmark.low*3?'Wide price range. Products may differ in size, materials or features. Check individual offers.':
     benchmark.lowConfidence?'Limited evidence. Fewer than three sellers matched.':'One price per seller. Product variants and shipping terms may differ.';
    text(note,36,y,9,bold,ink,522);
    y+=28;
   }
   box(36,y,523,25,ink);
   text('SELLER',46,y+8,8,bold,paper);
   text('PRODUCT',188,y+8,8,bold,paper);
   text('OFFER PRICE',437,y+8,8,bold,paper);
   return y+25;
  }
  let y=evidenceHeader();
  for(const [k,offer] of row.offers.entries()){
   const seller=lines(offer.sourceLabel,128,9.5,bold);
   const suffix=' — '+offer.sourceLabel;
   const title=lines(offer.name.endsWith(suffix)?offer.name.slice(0,-suffix.length):offer.name,233,9.2);
   const height=Math.max(43,Math.max(title.length,seller.length+(offer.url?1:0))*11+14);
   if(y+height>732)y=evidenceHeader(true);
   box(36,y,523,height,k%2?paper:mist);
   seller.forEach((v,j)=>text(v,46,y+7+j*11,9.5,bold));
   link(offer.url,46,y+9+seller.length*11);
   title.forEach((v,j)=>text(v,188,y+7+j*11,9.2,regular,muted));
   text(amount(offer.price,market),437,y+8,10,bold,ink,114);
   text(alternate(offer.price,market),437,y+23,9,regular,muted,114);
   y+=height;
  }
  if(!row.offers.length)text('No offers available',46,y+10,10,regular,muted);
  box(36,738,523,1);
  text(row.fx?'Frankfurter    /    USD 1 = INR '+row.fx.rate+'    /    Rate date '+row.fx.date+'    /    Retrieved '+stamp(row.fx.fetchedAt):'Reference exchange rate unavailable. Original currency only.',36,747,8.5,regular,muted,521);
  text('Prices reflect the search date. Seller links may change. Check taxes, delivery and final terms.',36,765,8.5,regular,muted,521);
 }
 const pages=pdf.getPages();
 pages.forEach((p,i)=>{page=p;text('PAGE  '+(i+1)+'  /  '+pages.length,486,805,8,bold,ink,74)});
 return pdf.save({useObjectStreams:false});
}
