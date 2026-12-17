import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const app=readFileSync('index.html','utf8');
function take(start,end){
 const a=app.indexOf(start),b=app.indexOf(end,a);
 assert.ok(a>=0&&b>a);return app.slice(a,b);
}
const modules=['ledger-calendar.mjs','ledger-balances.mjs'].map(file=>readFileSync(file,'utf8').replace(/^export /gm,'')).join('\n');
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
try {
 for(const width of [320,390,1100]){
 const page=await browser.newPage({viewport:{width,height:740}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<meta charset=utf-8><style>'+readFileSync('ledger-calendar.css','utf8')+'</style>'+
    take('        <div class="filter-container">','    <div id="page-report"'));
 await page.addScriptTag({content:modules+`
   const ITEMS_PER_PAGE=30;
   const formatKoreaISODate=()=> '2026-12-17';
   const formatStandard=n=>Number(n).toLocaleString('ko-KR')+'원';
   const getReceiptForTransaction=id=>id===3;
   const escapeHtmlText=s=>String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;');
   window.selectedMonths=new Set(['all']);window.selectedCats=new Set(['all']);window.curLedgerPage=1;
   window.trans=[
     {id:1,date:'2026-11-01',type:'income',amt:100000,desc:'이월 잔액',cat:'회비'},
     {id:2,date:'2026-12-12',type:'income',amt:150000,desc:'회원 입금',cat:'회비'},
     {id:3,date:'2026-12-12',type:'expense',amt:42000,desc:'코트 대여',cat:'코트'},
     {id:4,date:'2026-12-19',type:'expense',amt:65000,desc:'예정 대관',cat:'코트'},
     {id:5,date:'2027-01-12',type:'income',amt:72000,desc:'내년 입금',cat:'회비'},
   ];
   window.viewLinkedReceipt=id=>{window.receiptOpened=id;};
   window.onLedgerSearchInput=()=>renderLedger();
 `+take('window.setLedgerFutureVisibility =','    // --- 회원 명부 ---')+'\nrenderLedger();'});
 assert.equal(await page.locator('#ledgerCalendar').isVisible(),false);
 assert.equal(await page.getByText('예정 대관',{exact:false}).count(),0);
 await page.getByRole('button',{name:'달력',exact:true}).click();
 assert.equal(await page.locator('#ledgerCalendar').isVisible(),true);
 assert.equal(await page.locator('#ledgerListCard').isVisible(),false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.getByRole('button',{name:'2026-12-12 거래 2건, 수입 150,000원, 지출 42,000원'}).click();
 await page.getByRole('heading',{name:'2026-12-12 거래 상세'}).waitFor();
 assert.equal(await page.locator('#ledgerList .trans-item').count(),2);
 assert.equal(await page.locator('#ledgerList .balance').first().textContent(),'208,000원');
 await page.getByRole('button',{name:'영수증 보기',exact:false}).click();
 assert.equal(await page.evaluate(()=>window.receiptOpened),3);
 await page.getByRole('button',{name:'2026-12-19 거래 1건, 수입 0원, 지출 65,000원, 미래 날짜'}).click();
 assert.equal(await page.locator('#ledgerList .ledger-future-badge').count(),1);
 await page.getByRole('button',{name:'다음 달',exact:true}).click();
 await page.getByRole('button',{name:'2027-01-12 거래 1건, 수입 72,000원, 지출 0원'}).waitFor();
 await page.getByRole('button',{name:'이전 달',exact:true}).click();
 await page.locator('#ledgerSearch').fill('코트');
 await page.getByRole('button',{name:'2026-12-12 거래 1건, 수입 0원, 지출 42,000원'}).waitFor();
 await page.getByRole('button',{name:'목록',exact:true}).click();
 assert.equal(await page.locator('#ledgerCalendar').isVisible(),false);
 assert.equal(await page.locator('#ledgerList .trans-item').count(),1);
 assert.deepEqual(errors,[]);
 await page.close();
 }
 console.log('Ledger date totals and transaction/receipt drill-down passed at 320px, 390px and desktop.');
} finally {await browser.close();}
