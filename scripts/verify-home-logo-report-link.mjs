import {readFileSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT||'playwright');
const app=readFileSync('index.html','utf8');
const appMarkup=app.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const take=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i);return app.slice(i,j)};
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
try{
 for(const width of [320,390,620,1100]){
  const page=await browser.newPage({viewport:{width,height:850}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname!=='modern-ui.test')return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:appMarkup});
   const file=path.resolve('.'+url.pathname);
   if(!file.startsWith(path.resolve('.')+path.sep)||!existsSync(file))return route.abort();
   const contentType=file.endsWith('.css')?'text/css; charset=utf-8':file.endsWith('.png')?'image/png':'application/octet-stream';
   return route.fulfill({contentType,body:readFileSync(file)});
  });
  await page.goto('http://modern-ui.test/');
  await page.evaluate(()=>{const loading=document.querySelector('#loadingOverlay');if(loading)loading.style.display='none';});
  await page.addScriptTag({content:'let receiptReadVersion=0;const updateAdminUI=()=>{},closeSettlementReport=()=>{},closeAuditReport=()=>{};\n'+take('    window.goTab =','    window.renderAll =')});
  const header=page.locator('.header-top');
  const logo=header.locator('img.brand-logo');
  assert.equal(await logo.count(),1);
  assert.equal(await logo.evaluate(img=>img.complete&&img.naturalWidth===256),true);
  assert.equal(await page.locator('#page-ledger .committee-result-link').count(),0);
  const report=page.locator('#page-report');
  const link=report.locator('.committee-result-link');
  assert.equal(await link.count(),1);
  assert.equal(await link.getAttribute('href'),'./committee-sign.html?view=results');
  assert.equal(await link.isVisible(),false);
  // Use actual tab handler and actual home menu entry.
  await page.locator('#page-ledger button[onclick="goTab(\'report\')"]').evaluate(el=>el.click());
  assert.equal(await report.evaluate(el=>el.classList.contains('active')),true);
  assert.equal(await link.isVisible(),true);
  await report.locator('button[onclick="goTab(\'ledger\')"]').evaluate(el=>el.click());
  assert.equal(await page.locator('#page-ledger').evaluate(el=>el.classList.contains('active')),true);
  assert.equal(await link.isVisible(),false);
  for(const size of ['normal','large','largest']){
   await page.evaluate(size=>{if(size==='normal')delete document.documentElement.dataset.textSize;else document.documentElement.dataset.textSize=size;},size);
   const bounds=await header.evaluate(el=>{const r=el.getBoundingClientRect(),c=el.querySelector('.club-title').getBoundingClientRect();return{right:r.right,titleRight:c.right}});
   assert.ok(bounds.titleRight<=bounds.right+1,JSON.stringify({width,size,bounds}));
  }
  await page.evaluate(()=>delete document.documentElement.dataset.textSize);
  if(width===390)await header.screenshot({path:'modern-gold-header-preview.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'logo loaded, home link removed, report link reachable, normal/large/largest');
  await page.close();
 }
}finally{await browser.close();}
