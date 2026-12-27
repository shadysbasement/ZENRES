const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {PDFDocument}=require('pdf-lib');

async function verify(browser,width){
 const page=await browser.newPage({viewport:{width,height:850}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(7000);
 await page.route('**/api/aspn/rate',route=>route.fulfill({json:{rate:80,date:'2026-12-26',fetchedAt:'2026-12-26T00:00:00Z'}}));
 await page.route('http://127.0.0.1:5186/search',route=>route.fulfill({
  json:{rows:[{name:'Valve — Flipkart',currency:'INR',price:110},
  {name:'Valve — Amazon',currency:'INR',price:90,url:'https://example.org/valve'}]}
 }));
 await page.goto((process.env.ASPN_URL||'http://127.0.0.1:4184')+'/aspn',{waitUntil:'networkidle'});
 const base=new URL(page.url()).origin;
 const forbidden=await page.request.post(base+'/api/aspn/analyses',{headers:{Origin:'https://example.invalid'},data:{}});
 assert.equal(forbidden.status(),403);
 const malformed=await page.request.post(base+'/api/aspn/extract',{headers:{Origin:base,'Content-Type':'application/pdf'},data:Buffer.from('invalid PDF')});
 assert.equal(malformed.status(),400);
 const panel=page.locator('#analysis');
 const button=name=>panel.getByRole('button',{name,exact:true});
 const upload=panel.locator('input[type=file]').first();
 assert.doesNotMatch(await page.locator('main').innerText(),/campaign|listing|generate ad|dry run/i);
 const image=await page.evaluate(()=>document.createElement('canvas').toDataURL());
 await upload.setInputFiles({name:'sample.csv',mimeType:'text/csv',buffer:Buffer.from(
  'product_name,manufacturing_price,profit_margin,image\nValve,80,20,"'+image+'"\nBroken,-5,20,b.jpg')});
 await panel.getByText(/1 rejected rows/).waitFor();
 await panel.getByText('Compared file created').waitFor();
 assert.equal(await panel.getByLabel('Source',{exact:true}).count(),0);
 const [comparison]=await Promise.all([page.waitForEvent('download'),button('Download comparison PDF').click()]);
 const summary=execFileSync('pdftotext',[await comparison.path(),'-']).toString();
 assert.match(summary,/MARKET COMPARISON/);
 assert.match(summary,/Amazon/);
 assert.doesNotMatch(summary,/Final client figures/);
 await panel.getByText('Compete on price →').click();
 await panel.getByText(/Market median ₹100/).waitFor();
 await button('Back').click();
 await panel.getByText('Increase existing sales →').click();
 await panel.getByLabel('Final unit cost ₹').fill('70');
 await panel.getByLabel('Final selling price ₹').fill('0');
 assert(await button('Create final report').isDisabled());
 await panel.getByLabel('Final selling price ₹').fill('100');
 await button('Create final report').click();
 await panel.getByText(/Unit profit ₹30/).waitFor();
 const [download]=await Promise.all([page.waitForEvent('download'),button('Download PDF').click()]);
 const path=await download.path();
 const pdf=execFileSync('pdftotext',[path,'-']).toString();
 for(const term of ['Valve','Amazon','Flipkart','Increase existing product sales','Maximum manufacturing cost','INR 70.00','INR 30.00'])assert(pdf.includes(term),term+' missing from report');
 assert(execFileSync('pdfinfo',['-url',path]).toString().includes('https://example.org/valve'));
 assert(!pdf.includes('https://example.org/valve'));
 assert.match(execFileSync('pdfimages',['-list',path]).toString(),/jpeg/);
 assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await button('Save revision').click();
 await panel.getByText('Revision saved locally.').waitFor();
 await page.reload({waitUntil:'networkidle'});
 await button('Reopen').click();
 await panel.getByText(/Unit profit ₹30/).waitFor();
 const other=await browser.newPage();
 await other.goto(page.url(),{waitUntil:'networkidle'});
 assert.equal(await other.getByText('Reopen').count(),0);
 await other.close();
 page.once('dialog',d=>d.accept());
 await button('Start over').click();
 // Real image-only PDF, with no text layer.
 const scan=await page.evaluate(()=>{
  const c=document.createElement('canvas');
  c.width=1100;c.height=900;
  const ctx=c.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle='black';ctx.font='40px Arial';
  ['Product: Copper Valve','Manufacturing Price: 200','Profit Margin: 20'].forEach((v,i)=>ctx.fillText(v,60,100+65*i));
  return c.toDataURL('image/jpeg');
 });
 const doc=await PDFDocument.create();
 const sheet=doc.addPage([550,450]);
 sheet.drawImage(await doc.embedJpg(scan),{x:0,y:0,width:550,height:450});
 await upload.setInputFiles({name:'batch.pdf',mimeType:'application/pdf',buffer:Buffer.from(await doc.save())});
 await panel.getByText(/Copper Valve ·/).waitFor({timeout:30000});
 await panel.getByText(/No reliable matches/).waitFor();
 await panel.getByAltText('Copper Valve',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('Analysis-only ASPN passed at '+width+'px');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{for(const width of [1280,390])await verify(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
