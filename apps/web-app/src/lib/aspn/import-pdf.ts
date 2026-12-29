import {parseIngestionPdfText} from './ingestion';

export async function importPdf(file:File){
 const {text,images,scanned}=await extract(file);
 const lines=text.replace(/\f/g,'\n').trim();
 // OCR often inserts blank lines between labels. Only split on a new product.
 const blocks=lines.split(/\n(?=\s*(?:product(?: name)?|name|title)\s*:)/i);
 // A document heading before the first named product has no corresponding image.
 if(blocks.length>1&&!blocks[0].includes(':'))blocks.shift();
 const normalized=blocks.map((block,index)=>{
  const clean=block.replace(/\n\s*\n/g,'\n').trim();
  if(images[index] && /^(?:product(?: name)?|name|title)\s*:/im.test(clean)&&
     !/^(?:image|image url|photo)\s*:\s*\S/im.test(clean))return clean+'\nImage: extracted-'+index+'.jpg';
  return clean;
 }).join('\n\n');
 return {...parseIngestionPdfText(normalized),images,scanned};
}

async function extract(file:File):Promise<{text:string;images:string[];scanned?:boolean}>{
 if(['localhost','127.0.0.1'].includes(location.hostname)){
  const res=await fetch('/api/aspn/extract',{method:'POST',headers:{'Content-Type':'application/pdf'},body:file});
  if(res.ok)return res.json();
 }
 return (await import('./browser-pdf')).readBrowserPdf(file);
}
