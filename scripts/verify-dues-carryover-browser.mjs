import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT||'playwright');
const src=readFileSync('index.html','utf8');
const take=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return src.slice(i,j)};
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:390,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://fixture.invalid')return route.abort();
   if(url.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><input id=tDesc><input id=tAmt><select id=tCat><option>월회비</option></select><div id=quickMonthArea><div id=quickMonthBtns></div></div><div id=totalUnpaidDisplay></div><div id=unpaidList></div>'});
   if(!/^\/(dues-carryover|dues-exemption|member-months|member-lifecycle|member-withdrawal-archive|member-history)\.mjs$/.test(url.pathname))return route.abort();
   return route.fulfill({status:200,contentType:'text/javascript',body:readFileSync(url.pathname.slice(1),'utf8')});
 });
 await page.goto('https://fixture.invalid/');
 const prefix=`
 import {priorYearArrears,combineArrears,BASE_YEAR_RATES} from './dues-carryover.mjs';
 import {duesYearOf} from './member-withdrawal-archive.mjs';
 import {memberDate} from './member-lifecycle.mjs';
 import {duesExemptionKind} from './dues-exemption.mjs';
 import {memberYearFullyPaid,memberPaymentNeedsAttention} from './member-months.mjs';
 const currentFees=BASE_YEAR_RATES,EXCLUDED_STATUSES=['휴회','탈회'],duesExemptions={},duesExemptionsReady=true;
 const visibleRoster=members=>members;const BADGE_COLOR={'남성':'#00b894'},getLastPaidIndex=m=>m.paid.lastIndexOf(true),getKoreaParts=()=>({year:2027,month:1,day:1});
 const formatStandard=n=>n.toLocaleString('ko-KR')+'원',escapeHtmlText=n=>String(n);
 window.members=[{id:'A',name:'테스트회원',status:'남성',joinDate:'2025-12-01'}];
 window.trans=[{memberId:'A',type:'income',cat:'월회비',date:'2026-12-01',desc:'테스트회원 1~10월',amt:400000}];
 window.unpaidSort='amount';
 `;
 const code=prefix+[
 take('    function normalizeMemberName(', '    function fillTemplate('),
 take('let selectedDuesMonths =', 'window.onLedgerSearchInput ='),
 take('    function updateQuickMonthArea(', '    // setCategories'),
 take('    function buildMemberViewMetrics(', '    function archiveMetrics('),
 take('    function resolvePersonalDuesMember(', '    let myDuesProof'),
 take('    window.getUnpaidInfo =', '    window.openFeeSettings'),
 take('    window.renderUnpaid =', 'function getReceiptForTransaction')
 ].join('\n')+'\nwindow.fixture={updateQuickMonthArea,renderUnpaid};window.renderUnpaid();updateQuickMonthArea("테스트회원");';
 await page.addScriptTag({type:'module',content:code});
 await page.waitForFunction(()=>window.fixture);
 assert.match(await page.locator('#totalUnpaidDisplay').innerText(),/80,000원/);
 assert.match(await page.locator('#unpaidList').innerText(),/2026년 11월, 2026년 12월/);
 const year=page.getByRole('combobox',{name:'회비 귀속연도'});
 await year.selectOption('2026');
 assert.equal(await page.locator('.quick-month-btn').count(),2);
 await page.getByRole('button',{name:'11월',exact:true}).click();
 await page.getByRole('button',{name:'12월',exact:true}).click();
 assert.equal(await page.locator('#tDesc').inputValue(),'테스트회원 2026년 11~12월 회비');
 assert.equal(await page.locator('#tAmt').inputValue(),'80000');
 await page.evaluate(()=>{window.trans.push({memberId:'A',type:'income',cat:'월회비',date:'2027-01-01',desc:document.querySelector('#tDesc').value,amt:Number(document.querySelector('#tAmt').value)});window.fixture.renderUnpaid();window.fixture.updateQuickMonthArea('테스트회원');});
 assert.match(await page.locator('#totalUnpaidDisplay').innerText(),/0원/);
 assert.equal(await page.locator('#unpaidList .unpaid-card').count(),0);
 assert.equal(await page.locator('.quick-month-btn').first().innerText(),'1월');
 assert.equal(await year.count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS: mobile overdue tab, prior-year selector, correct late payment description and amount, clear old debt without marking new January paid');
}finally{await browser.close()}
