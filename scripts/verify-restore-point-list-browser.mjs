import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const src=readFileSync('index.html','utf8');
function between(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i+a.length);
 assert.ok(i>=0&&j>i); return src.slice(i,j);
}
const ui=between('<!-- 자동 복구점 관리 -->','<script type="module">');
const module=between(src.includes('let restorePointListRequest=0;')?'let restorePointListRequest=0;':'window.openRestorePointManager =','window.restoreFromPoint =');
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined, args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:412,height:850},isMobile:true,hasTouch:true});
 const failures=[];page.on('pageerror',e=>failures.push(e.message));
 await page.setContent(ui);
 await page.addScriptTag({content:`
 const db={}, RESTORE_ROOT='safety/restorePoints',RESTORE_LIMIT=20;
 window.isOwner=window.isAdmin=true;
 const ref=(db,path)=>path, get=async path=>{
   if(path!==RESTORE_ROOT)throw Error('wrong path');
   if(window.mode==='fail')throw Error('offline <not HTML>');
   if(window.mode==='slow')return new Promise(()=>{});
   const points=window.mode==='empty'?{}:Object.fromEntries(Array.from({length:20},(_,i)=>['point-'+i,{
    createdAt:i+1,createdAtText:'fixture '+i,reason:i===19?'<fixture reason>':'자동 저장',transCount:2}]));
   return {val:()=>points};
 };
 function applyRestoreHealthUI(){}
 async function createRestorePoint(){throw Error('test must not save data');}
 window.restoreFromPoint=id=>{window.selectedPoint=id;};
 const originalTimer=window.setTimeout;
 window.setTimeout=(fn,ms)=>originalTimer(fn,Math.min(ms,120));
 `+module});
 await page.evaluate(()=>window.openRestorePointManager()).catch(()=>{});
 const restore=page.getByRole('button',{name:'복원',exact:true});
 assert.equal(await restore.count(),20);
 assert.match(await page.locator('#restorePointList').innerText(),/<fixture reason>/);
 await restore.first().click();
 assert.equal(await page.evaluate(()=>window.selectedPoint),'point-19');
 await page.evaluate(()=>{window.mode='fail';return window.openRestorePointManager();});
 await page.getByText('복구점 목록을 불러오지 못했습니다.',{exact:true}).waitFor();
 await page.evaluate(()=>{window.mode='slow';return window.openRestorePointManager();});
 await page.getByText('복구점 조회 응답이 늦어지고 있습니다.',{exact:true}).waitFor();
 await page.evaluate(()=>{window.mode='';});
 await page.getByRole('button',{name:'다시 조회',exact:true}).click();
 assert.equal(await restore.count(),20);
 await page.evaluate(()=>{window.mode='empty';return window.openRestorePointManager();});
 await page.getByText('저장된 복구점이 없습니다.',{exact:true}).waitFor();
 assert.deepEqual(failures,[]);
 console.log('Mobile: 20 restore points, safe labels, failure, timeout, retry, empty list; no writes.');
}finally{await browser.close();}
