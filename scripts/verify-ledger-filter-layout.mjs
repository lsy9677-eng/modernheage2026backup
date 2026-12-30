import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const app=readFileSync('index.html','utf8');
function take(start,end){
 const a=app.indexOf(start),b=app.indexOf(end,a);
 assert.ok(a>=0&&b>a);return app.slice(a,b);
}
const modules=take("const AUDITED_THROUGH =", "const pendingReceiptStatus")+"\n"+['ledger-calendar.mjs','ledger-balances.mjs','audit-report.js'].map(file=>readFileSync(file,'utf8').replace(/^export /gm,'')).join('\n');
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
try {
 for(const width of [320,390,620,1100]){
 const page=await browser.newPage({viewport:{width,height:740}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<meta charset=utf-8>'+app.match(/<style>[\s\S]*?<\/style>/)[0]+'<style>'+['finance.css','ui-polish.css','ledger-calendar.css','ledger-filters.css'].map(f=>readFileSync(f,'utf8')).join('\n')+'</style>'+
    '<style>'+app.match(/\.ledger-amount-value\.expense \{[^}]+\}/)[0]+'</style>'+
    '<div class="app-container">'+take('    <div id="page-ledger"','        <div id="backupHealthBar"')+
    take('        <section class="filter-container ledger-filters"','    <div id="page-report"')+'</div>'+
    take('    <dialog id="ledgerDayDialog"','    <div class="modal-wrap" id="imgModal">')+
    ['transModal','receiptEditModal','linkedReceiptModal'].map(id=>'<div id="'+id+'" style="display:none"><button>테스트 닫기</button></div>').join(''));
 await page.addScriptTag({content:modules+`
   const ITEMS_PER_PAGE=30; const receiptsReady=true; const requireReceiptData=async()=>true;
   const CATS={income:['월회비','찬조금','가입비','전년도 이월금','기타수입'],expense:['식대','간식','비품','볼구입','코트비','단체전 관련','월례대회 관련','창립기념대회','기타지출']};
   const auth={currentUser:{uid:'test'}}, db={}, CLUB_ROOT='clubData';
   const visibleRoster=members=>members.filter(m=>m.active);
   const ref=(_,path)=>path;
   const get=async path=>({val:()=>path==='auditReports/2026'?window.testAuditReports:null});
   const canViewSignedAudits=role=>role==='owner';
   window.accountRole='owner'; window.canEditLedger=true;
   const renderCalendar=()=>{window.scheduleTab=(window.events||[]).map(e=>e.title);};
   const scheduleAutoRestorePoint=()=>{},cacheCurrentData=()=>{};
   const runTransaction=async(path,fn)=>{
     if(window.testFail)throw Error('offline');
     const stored=fn(window.events);
     window.lastEventPath=path;
     return {committed:stored!==undefined,snapshot:{val:()=>stored}};
   };
   window.members=[{name:'생일 테스트',birthday:'1990-12-21',active:true},{name:'숨은 회원',birthday:'1980-12-21',active:false}];
   window.isAdmin=false;
   const formatKoreaISODate=()=> '2026-12-17';
   const formatStandard=n=>Number(n).toLocaleString('ko-KR')+'원';
   const getReceiptForTransaction=id=>id===3;
   const escapeHtmlText=s=>String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;');
   window.selectedMonths=new Set(['all']);window.selectedCats=new Set(['all']);window.curLedgerPage=1;
   window.trans=[
     {id:1,date:'2026-11-01',type:'income',amt:100000,desc:'이월 잔액',cat:'월회비'},
     {id:2,date:'2026-12-12',type:'income',amt:150000,desc:'회원 입금',cat:'월회비'},
     {id:3,date:'2026-12-12',type:'expense',amt:42000,desc:'코트 대여',cat:'코트비'},
     {id:4,date:'2026-12-19',type:'expense',amt:65000,desc:'예정 대관',cat:'코트비'},
     {id:5,date:'2027-01-12',type:'income',amt:72000,desc:'내년 입금',cat:'월회비'},
     {id:6,date:'2027-12-12',type:'income',amt:99000,desc:'내년 12월',cat:'월회비'},
   ];
   window.events=[{id:10,date:'2026-12-12',title:'모던 테니스 청백전',note:'keep'},{id:11,date:'2026-12-21',title:'저녁 정기 모임'}];
   const one='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOSZbD0AAAAASUVORK5CYII=';
   const twoPix=one+'#second';
   const getAllReceiptsForTransaction=id=>id===3?[{id:31,images:[one]},{id:32,images:[twoPix]}]:[];
   for(const [name,modal] of [['openEditTrans','transModal'],['openReceiptEdit','receiptEditModal'],['openLinkedReceiptModal','linkedReceiptModal']]){
     const panel=document.getElementById(modal);
     window[name]=id=>{window.lastOpened=[name,id];panel.style.display='flex';};
     panel.querySelector('button').onclick=()=>{panel.style.display='none';};
   }
   const renderAll=()=>renderLedger();
   const findMemberFromDesc=()=>null;
   const persistTransItem=async item=>{window.saveAttempts=(window.saveAttempts||0)+1;};
   window.closeTransModal=()=>{};

   const createRestorePoint=async()=>{};
   window.ensureAccountingMonthEditable=async()=>!window.testLocked;
   const deleteTransItem=async id=>{window.deleteAttempts=(window.deleteAttempts||0)+1;if(window.testDeleteFail)throw Error('offline');window.deletedId=id;};
   window.confirm=message=>{window.lastConfirm=message;return window.testConfirm;};
   window.alert=message=>{window.lastAlert=message;};
   const receiptPhotos=receipt=>receipt.images;
   window.onLedgerSearchInput=()=>renderLedger();
 `+take('    function createFilterChips()','    // --- 회원 명부 ---')+
    take('    async function confirmAuditLedgerChange(', '    // --- 내역 수정 모달 닫기 ---')+'\ncreateFilterChips();renderLedger();'});
 await page.addScriptTag({content:readFileSync('ui-polish.js','utf8')});

 const filt=page.locator('#ledgerFilters');
 assert.equal(await page.locator('#ledgerFilterOptions').evaluate(e=>e.open),false);
 assert.equal(await page.locator('#ledgerCategoryQuick').isVisible(),true);
 assert.equal(await page.locator('#catChips').isVisible(),false);
 const closed=(await filt.boundingBox()).height;
 if(width===390)await filt.screenshot({path:'ledger-filter-collapsed.png'});
 const quick=page.locator('#ledgerCategoryQuick');
 await quick.locator('[data-category="income_all"]').click();
 assert.equal(await page.locator('#ledgerFilterCategory').textContent(),'수입 전체');
 assert.equal(await page.locator('#ledgerList [data-ledger-type="expense"]').count(),0);
 assert.ok(await page.locator('#ledgerList [data-ledger-type="income"]').count()>0);
 await quick.locator('[data-category="expense_all"]').click();
 assert.equal(await page.locator('#ledgerFilterCategory').textContent(),'지출 전체');
 assert.equal(await page.locator('#ledgerList [data-ledger-type="income"]').count(),0);
 assert.ok(await page.locator('#ledgerList [data-ledger-type="expense"]').count()>0);
 await quick.locator('[data-category="all"]').click();
 await page.locator('#ledgerFilterOptions > summary').click();
 const expanded=(await filt.boundingBox()).height;
 assert.equal(await page.locator('#incomeCatChips button').count(),5);
 assert.equal(await page.locator('#expenseCatChips button').count(),9);
 assert.equal(await page.locator('#sharedCategoryBlock').isVisible(),false);
 await page.locator('#receiptStatusChips [data-receipt="done"]').click();
 assert.equal(await page.locator('#ledgerList .trans-item').count(),1);
 await page.locator('#receiptStatusChips [data-receipt="all"]').click();
 await page.locator('#monthChips [data-month="12"]').click();
 assert.equal(await page.locator('#ledgerFilterPeriod').textContent(),'2026년 12월');
 await page.locator('#monthChips [data-month="all"]').click();
 await page.locator('#ledgerSearch').fill('대여');
 assert.equal(await page.locator('#ledgerList .trans-item').count(),1);
 await page.locator('#ledgerSearch').fill('');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 if(width===390)await filt.screenshot({path:'ledger-filter-expanded.png'});
 await page.locator('#incomeCatChips [data-category="월회비"]').click();
 assert.equal(await page.locator('#ledgerList [data-ledger-type="expense"]').count(),0);
 await page.locator('#expenseCatChips [data-category="코트비"]').click();
 assert.ok(await page.locator('#ledgerList [data-ledger-type="expense"]').count()>0);
 assert.ok(await page.locator('#ledgerList [data-ledger-type="income"]').count()>0);
 await page.locator('#ledgerFilterOptions > summary').click();
 assert.equal(await page.locator('#ledgerFilterCategory').textContent(),'월회비 · 코트비');
 await page.getByRole('button',{name:'초기화',exact:true}).click();
 assert.equal(await page.locator('#ledgerFilterCategory').textContent(),'전체 항목');
 assert.equal(await page.locator('#ledgerFilterOptions').evaluate(e=>e.open),false);
 for(const size of ['large','largest']){
  await page.evaluate(size=>document.documentElement.dataset.textSize=size,size);
  await page.locator('#ledgerFilterOptions > summary').click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.locator('#ledgerFilterOptions > summary').click();
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({width,closed,expanded,categoryIncome:5,categoryExpense:9}));
 await page.close();
 }
} finally {await browser.close();}
