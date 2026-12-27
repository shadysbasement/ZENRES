const {chromium}=require('@playwright/test');
const {spawn}=require('node:child_process');
const {createServer}=require('node:http');
const assert=require('node:assert/strict');
const {PDFDocument}=require('pdf-lib');
const host='127.0.0.2',base='http://'+host+':4194';
const auth=createServer((req,res)=>{
 const email=req.headers.cookie==='zv_session=owner'?'test@example.org':req.headers.cookie==='zv_session=client'?'client@example.org':'other@example.org';
 res.end(JSON.stringify({email,id:'test-user',fullName:'Tester'}));
});
async function run(){
 await new Promise(resolve=>auth.listen(4195,host,resolve));
 const app=spawn(process.execPath,['build'],{env:{PATH:process.env.PATH,HOST:host,PORT:'4194',ORIGIN:base,AUTH_API_URL:'http://'+host+':4195',ASPN_CLIENT_EMAILS:'client@example.org',ASPN_ALLOWED_EMAILS:'test@example.org'},stdio:'inherit'});
 let browser;
 try{
  for(let i=0;i<50;i++){
   try{await fetch(base);break}catch{await new Promise(r=>setTimeout(r,100))}
  }
  for(const path of ['/aspn','/api/aspn/search','/api/aspn/analyses','/api/aspn/rate']){
   assert.equal((await fetch(base+path)).status,401,path);
   assert.equal((await fetch(base+path,{headers:{cookie:'zv_session=other'}})).status,403,path);
  }
  for(const path of ['/ops-vault','/api/aspn/products','/api/aspn/events','/carbon']){
   assert.equal((await fetch(base+path,{headers:{cookie:'zv_session=client'}})).status,404,path);
  }
  const dashboard=await fetch(base+'/dashboard',{headers:{cookie:'zv_session=client'},redirect:'manual'});
  assert.equal(dashboard.headers.get('location'),'/aspn');
  console.log('Access checks passed');
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  const page=await browser.newPage();
  await page.context().addCookies([{name:'zv_session',value:'owner',url:base}]);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,140))});
  let expired=true;
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==base){errors.push(url.origin);return route.abort()}
   if(url.pathname==='/api/aspn/search')return expired?route.fulfill({status:401}):route.fulfill({json:{provider:'rules',rows:['Amazon','Flipkart','Wayfair'].map((source,i)=>({name:'Office Table',source,currency:'USD',price:200+i*10}))}});
   if(url.pathname==='/api/aspn/rate')return route.fulfill({status:404});
   return route.continue();
  });
  await page.goto(base+'/aspn');
  await page.waitForLoadState('networkidle');
  assert.ok(await page.locator('a[href*="/dashboard"]').count(),'owner retains workspace navigation');
  await page.context().addCookies([{name:'zv_session',value:'client',url:base}]);
  await page.goto(base+'/aspn',{waitUntil:'networkidle'});
  assert.equal(await page.locator('a[href*="/dashboard"]').count(),0);
  const png=await page.evaluate(()=>{
   const c=document.createElement('canvas');c.width=1100;c.height=600;
   const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,1100,600);g.fillStyle='black';g.font='42px Arial';
   ['Product: Office Table','Manufacturing Price: 120','Profit Margin: 35%'].forEach((s,i)=>g.fillText(s,40,100+90*i));
   return c.toDataURL();
  });
  const doc=await PDFDocument.create();
  doc.addPage([550,300]).drawImage(await doc.embedPng(png),{width:550,height:300});
  const scan={name:'scan.pdf',mimeType:'application/pdf',buffer:Buffer.from(await doc.save())};
  for(const file of [process.env.ASPN_TEST_PDF,'aspn-example.csv',scan].filter(Boolean)){
   await page.setViewportSize({width:file===scan?390:1280,height:844});
   await page.goto(base+'/aspn',{waitUntil:'networkidle'});
   await page.locator('input[type=file]').setInputFiles(file);
   try{
    if(expired){
     await page.getByText(/Zenres session expired/).waitFor({timeout:12000});
     assert.equal(await page.getByText('Compared file created').count(),0);
     expired=false;
     await page.getByText('Retry comparison').click();
     console.log('Session retry without another upload');
    }
    await page.getByText('Compared file created').waitFor({timeout:20000});
    if(file===process.env.ASPN_TEST_PDF){
     await page.getByText(/Rule-based matches only/).waitFor({timeout:3000});
     assert.equal(await page.locator('#analysis img').count(),1);
    }
    console.log(typeof file==='string'?file:'scan',await page.locator('#analysis img').count(),'photos');
    await page.getByText('Compete on price →').click();
    if(file===process.env.ASPN_TEST_PDF){
     await page.getByLabel(/Final unit cost/).fill('480');
     await page.getByLabel(/Final expenses/).fill('20');
     await page.getByLabel(/Final margin %/).fill('20');
     assert.equal(await page.getByLabel(/Final selling price/).inputValue(),'625');
     await page.getByLabel(/Final expenses/).fill('24');
     assert.equal(await page.getByLabel(/Final selling price/).inputValue(),'630');
     await page.getByLabel(/Final selling price/).fill('500');
     assert.equal(await page.getByLabel(/Final margin %/).inputValue(),'');
     await page.getByText('This scenario loses money per unit.').waitFor({timeout:3000});
    }
    await page.getByText('Create final report').click();
    await page.getByText('Final report created').waitFor({timeout:5000});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
   }catch(e){console.log((await page.locator('body').innerText()).slice(0,600),errors);throw e}
  }
 }finally{await browser?.close();app.kill();auth.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1;auth.close()});
