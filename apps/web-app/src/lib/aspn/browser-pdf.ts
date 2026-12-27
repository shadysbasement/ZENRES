import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {getDocument,GlobalWorkerOptions,OPS,type PDFPageProxy} from 'pdfjs-dist';
import type {Worker} from 'tesseract.js';

async function englishReader(){
 const {createWorker}=await import('tesseract.js');
 const base=location.origin+'/aspn-ocr';
 return createWorker('eng',1,{
  workerBlobURL:false,workerPath:base+'/worker.min.js',
  corePath:base+'/tesseract-core-lstm.wasm.js',langPath:base
 });
}

async function render(page:PDFPageProxy){
 const {width,height}=page.getViewport({scale:1});
 const viewport=page.getViewport({scale:Math.min(3,2200/Math.max(width,height))});
 const canvas=document.createElement('canvas');
 canvas.width=Math.ceil(viewport.width);
 canvas.height=Math.ceil(viewport.height);
 await page.render({canvas,viewport}).promise;
 return canvas;
}

async function photos(page:PDFPageProxy,limit:number){
 const ops=await page.getOperatorList();
 const images:string[]=[];
 for(let i=0;i<ops.fnArray.length&&images.length<limit;i++){
  if(ops.fnArray[i]!==OPS.paintImageXObject)continue;
  const [key]=ops.argsArray[i];
  const objects=key.startsWith('g_')?page.commonObjs:page.objs;
  if(!objects.has(key))continue;
  const img=objects.get(key);
  if(!img||Math.min(img.width,img.height)<80)continue;
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,640/Math.max(img.width,img.height));
  canvas.width=Math.round(img.width*scale);
  canvas.height=Math.round(img.height*scale);
  const ctx=canvas.getContext('2d')!;
  if(img.bitmap)ctx.drawImage(img.bitmap,0,0,canvas.width,canvas.height);
  else if(img.data&&img.width*img.height<=6000000&&[2,3].includes(img.kind)){
   const pixels=new ImageData(img.width,img.height);
   if(img.kind===3)pixels.data.set(img.data);
   else for(let j=0,k=0;j<img.data.length;j+=3,k+=4){
    pixels.data[k]=img.data[j];pixels.data[k+1]=img.data[j+1];
    pixels.data[k+2]=img.data[j+2];pixels.data[k+3]=255;
   }
   const bitmap=await createImageBitmap(pixels);
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   bitmap.close();
  }else continue;
  images.push(canvas.toDataURL('image/jpeg',0.82));
 }
 return images;
}

export async function readBrowserPdf(file:File){
 GlobalWorkerOptions.workerSrc=worker;
 const task=getDocument({data:await file.arrayBuffer(),maxImageSize:16000000});
 let reader:Worker|undefined;
 try{
  const doc=await task.promise;
  if(doc.numPages>10)throw Error('Split the PDF into files of up to 10 pages.');
  const pages:string[]=[], images:string[]=[];
  let scanned=false;
  for(let i=1;i<=doc.numPages;i++){
   const page=await doc.getPage(i);
   const {items}=await page.getTextContent();
   let text=items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':' '):'').join('');
   if(text.trim().length<20){
    scanned=true;
    reader??=await englishReader();
    text=(await reader.recognize(await render(page))).data.text;
   }else if(images.length<10){
    await render(page);
    images.push(...await photos(page,10-images.length));
   }
   pages.push(text);
   page.cleanup();
  }
  const text=pages.join('\n').trim();
  if(!text)throw Error('No readable text found. Use a searchable PDF or CSV.');
  return {text,images:scanned?[]:images,scanned};
 }finally{await reader?.terminate();await task.destroy()}
}
