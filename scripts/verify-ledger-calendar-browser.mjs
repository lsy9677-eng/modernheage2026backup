import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const app=readFileSync('index.html','utf8');
function take(start,end){
 const a=app.indexOf(start),b=app.indexOf(end,a);
 assert.ok(a>=0&&b>a);return app.slice(a,b);
}
// Exercise the generic signed-year warnings on synthetic 2026 records; the actual 2026 hard cutoff is covered by verify-audit-cutoff.mjs.
const modules=take("const AUDITED_THROUGH =", "const pendingReceiptStatus").replace(/const AUDITED_THROUGH = '[^']+';/,"const AUDITED_THROUGH = '2025-12-17';")+"\n"+['ledger-calendar.mjs','ledger-balances.mjs','audit-report.js'].map(file=>readFileSync(file,'utf8').replace(/^export /gm,'')).join('\n');
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
try {
 for(const width of [320,390,1100]){
 const page=await browser.newPage({viewport:{width,height:740}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<meta charset=utf-8><style>'+['finance.css','ledger-calendar.css','ledger-filters.css','ui-polish.css'].map(f=>readFileSync(f,'utf8')).join('\n')+'</style>'+
    '<style>'+app.match(/\.ledger-amount-value\.expense \{[^}]+\}/)[0]+'</style>'+
    take('    <div id="page-ledger"','        <div id="backupHealthBar"')+
    take('        <section class="filter-container ledger-filters"','    <div id="page-report"')+
    take('    <dialog id="ledgerDayDialog"','    <div class="modal-wrap" id="imgModal">')+
    ['transModal','receiptEditModal','linkedReceiptModal'].map(id=>'<div id="'+id+'" style="display:none"><button>테스트 닫기</button></div>').join(''));
 await page.addScriptTag({content:modules+`
   const ITEMS_PER_PAGE=30; const receiptsReady=true; const requireReceiptData=async()=>true;
   const CATS={income:['회비'],expense:['코트']};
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
     {id:1,date:'2026-11-01',type:'income',amt:100000,desc:'이월 잔액',cat:'회비'},
     {id:2,date:'2026-12-12',type:'income',amt:150000,desc:'회원 입금',cat:'회비'},
     {id:3,date:'2026-12-12',type:'expense',amt:42000,desc:'코트 대여',cat:'코트'},
     {id:4,date:'2026-12-19',type:'expense',amt:65000,desc:'예정 대관',cat:'코트'},
     {id:5,date:'2027-01-12',type:'income',amt:72000,desc:'내년 입금',cat:'회비'},
     {id:6,date:'2027-12-12',type:'income',amt:99000,desc:'내년 12월',cat:'회비'},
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
 assert.equal(await page.getByRole('heading',{name:'장부 검색·필터',exact:true}).isVisible(),true);
 assert.equal(await page.locator('#ledgerFilterOptions').evaluate(el=>el.open),false);
 assert.equal(await page.locator('#ledgerCategoryQuick').isVisible(),true);
 assert.equal(await page.locator('#catChips').isVisible(),false);
 const quick = page.locator('#ledgerCategoryQuick');
 await quick.locator('[data-category="income_all"]').click();
 assert.equal(await page.locator('#ledgerFilterCategory').textContent(),'수입 전체');
 assert.equal(await page.locator('#ledgerList [data-ledger-type="expense"]').count(),0);
 await quick.locator('[data-category="all"]').click();
 assert.equal(await page.locator('#ledgerFilterCategory').textContent(),'전체 항목');
 assert.equal(await page.getByRole('group',{name:'월 선택 · 복수 가능'}).isVisible(),false);
 await page.getByRole('button',{name:'검색·필터 ↓',exact:true}).click();
 assert.equal(await page.getByRole('group',{name:'월 선택 · 복수 가능'}).isVisible(),true);
 assert.equal(await page.locator('#ledgerFilterPeriod').textContent(),'전체 기간');
 assert.equal(await page.locator('#ledgerCalendar').isVisible(),true);
 assert.equal(await page.locator('#ledgerListCard').isVisible(),true);
 assert.equal(await page.getByText('예정 대관',{exact:false}).count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 const initialRows=await page.locator('#ledgerList .trans-item').allTextContents();
 assert.equal(await page.locator('#incomeCatChips [data-category="회비"]').count(),1);
 assert.equal(await page.locator('#expenseCatChips [data-category="코트"]').count(),1);
 assert.equal(await page.locator('#sharedCategoryBlock').isVisible(),false);
 const chipColors=await page.locator('#catChips [data-generated-category]').evaluateAll(buttons=>buttons.map(b=>[b.dataset.categoryKind,b.querySelector('.ledger-kind-mark').textContent,getComputedStyle(b).color]));
 assert.deepEqual(chipColors,[['income','+','rgb(21, 89, 183)'],['expense','−','rgb(216, 20, 50)']]);
 const expense=page.locator('#ledgerList [data-ledger-type="expense"]').first();
 assert.equal(await expense.locator('.ti-cat').textContent(),'− 코트');
 assert.equal(await expense.locator('.ti-desc').evaluate(e=>getComputedStyle(e).color),'rgb(216, 20, 50)');
 assert.equal(await expense.locator('.ti-cat').evaluate(e=>getComputedStyle(e).color),'rgb(216, 20, 50)');
 assert.match(await expense.locator('.ledger-amount-value.expense').textContent(),/^−/);
 assert.equal(await expense.locator('.ledger-amount-value.expense').evaluate(e=>getComputedStyle(e).color),'rgb(216, 20, 50)');
 assert.equal(await page.locator('.lc-month-summary, #monthlyOverviewWrap').count(),0);
 assert.equal(await page.locator('#ledgerSummary').count(),1);
 assert.equal(await page.locator('#ledgerSummary').evaluate(el=>!!(el.compareDocumentPosition(document.getElementById('ledgerCalendarPanel')) & Node.DOCUMENT_POSITION_FOLLOWING)),true);
 assert.equal(await page.locator('#ledgerSummary .ledger-summary-expense').evaluate(e=>getComputedStyle(e).color),'rgb(216, 20, 50)');
 const day=page.getByRole('button',{name:'2026-12-12 거래 2건, 수입 150,000원, 지출 42,000원, 일정 1건: 모던 테니스 청백전, 토요일'});
 assert.equal(await day.locator('.lc-categories span').first().textContent(),'회비');
 assert.equal(await day.locator('.lc-event').textContent(),'◆ 모던테');
 await day.click();
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('heading',{name:'12월 12일 (토) 거래·일정'}).waitFor();
 assert.equal(await dialog.locator('.lc-transaction').count(),2);
 assert.equal(await dialog.getByRole('group',{name:'거래 관리'}).count(),0);
 assert.equal(await dialog.getByRole('button',{name:/일정 수정/}).count(),0);
 assert.equal(await dialog.getByText('거래 후 잔액 208,000원',{exact:true}).count(),1);
 await dialog.getByText('모던 테니스 청백전',{exact:true}).waitFor();
 await dialog.getByRole('button',{name:'영수증 보기 (2장)',exact:true}).click();
 await dialog.getByRole('img',{name:'영수증 사진 1'}).waitFor();
 await dialog.getByRole('button',{name:'다음',exact:true}).click();
 await dialog.getByRole('img',{name:'영수증 사진 2'}).waitFor();
 await dialog.getByRole('button',{name:'‹ 날짜 내역으로',exact:true}).click();
 await dialog.getByText('코트 대여',{exact:true}).waitFor();
 await dialog.getByRole('button',{name:'닫기',exact:true}).click();
 assert.deepEqual(await page.locator('#ledgerList .trans-item').allTextContents(),initialRows);
 await page.getByRole('button',{name:'2026-12-21 거래 0건, 수입 0원, 지출 0원, 일정 1건: 저녁 정기 모임'}).click();
 await dialog.getByText('저녁 정기 모임',{exact:true}).waitFor();
 assert.equal(await dialog.getByText('일정 추가',{exact:false}).count(),0);
 await dialog.getByText('이 날짜의 거래가 없습니다.',{exact:true}).waitFor();
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('[data-cal-key="2026-12-12"]').evaluate(el=>el.classList.contains('lc-sat')),true);
 assert.equal(await page.locator('[data-cal-key="2026-12-13"]').evaluate(el=>el.classList.contains('lc-sun')),true);
 await page.getByRole('button',{name:/2026-12-25.*공휴일 성탄절/}).click();
 await dialog.getByText('공휴일 · 성탄절').waitFor();
 await page.keyboard.press('Escape');
 const births=page.getByRole('checkbox',{name:'생일 표시'});
 assert.equal(await births.isChecked(),false);
 await births.check();
 assert.equal(await page.locator('.lc-birthday').count(),1);
 await page.getByRole('button',{name:/2026-12-21.*생일 1명/}).click();
 await dialog.getByText('생일 테스트 님',{exact:true}).waitFor();
 assert.equal(await dialog.getByText('숨은 회원',{exact:false}).count(),0);
 await page.keyboard.press('Escape');
 await births.uncheck();
 assert.equal(await page.locator('.lc-birthday').count(),0);
 await page.evaluate(()=>{window.isAdmin=true;window.testFail=true;window.renderLedger();});
 await page.getByRole('button',{name:/2026-12-21 거래/}).click();
 await dialog.getByText('＋ 일정 추가',{exact:true}).click();
 const title=dialog.getByRole('textbox',{name:'일정 이름'});
 await title.fill('운영위원 모임');
 await dialog.getByRole('button',{name:'저장',exact:true}).click();
 await dialog.getByText('일정을 저장하지 못했습니다.',{exact:false}).waitFor();
 assert.equal(await title.inputValue(),'운영위원 모임');
 await page.evaluate(()=>window.testFail=false);
 await dialog.getByRole('button',{name:'저장',exact:true}).click();
 await dialog.getByText('일정을 저장했습니다.',{exact:true}).waitFor();
 await dialog.getByText('운영위원 모임',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[window.lastEventPath,...window.scheduleTab]),['clubData/events','모던 테니스 청백전','저녁 정기 모임','운영위원 모임']);
 await page.keyboard.press('Escape');
 await page.locator('#ledgerCalendarPanel > summary').click();
 assert.equal(await page.locator('#ledgerCalendar').isVisible(),false);
 assert.equal(await page.locator('#ledgerSummary').isVisible(),true);
 assert.equal(await page.locator('#ledgerListCard').isVisible(),true);
 await page.locator('#ledgerCalendarPanel > summary').click();
 const chip=n=>page.locator('#monthChips').getByRole('button',{name:n,exact:true});
 const amount=async (locator,expected)=>assert.ok((await locator.textContent()).includes(expected));
 await amount(page.locator('#ledgerSummary'),'314,000원');
 await page.getByRole('button',{name:'다음 달',exact:true}).click();
 await page.getByRole('button',{name:'2027-01-12 거래 1건, 수입 72,000원, 지출 0원'}).waitFor();
 assert.equal(await page.locator('#ledgerFilterYear').inputValue(),'2027');
 assert.equal(await chip('1월').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#ledgerListScope').textContent(),'장부 · 2027년 1월 합계');
 assert.equal(await page.locator('#ledgerList .trans-item').count(),1);
 await amount(page.locator('#ledgerSummary'),'72,000원');
 await page.getByRole('button',{name:'이전 달',exact:true}).click();
 assert.equal(await chip('12월').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#ledgerList').getByText('내년 12월',{exact:false}).count(),0);
 assert.equal(await page.locator('#ledgerList .trans-item').count(),3);
 await amount(page.locator('#ledgerSummary'),'43,000원');
 await chip('11월').click();
 assert.equal(await page.locator('#ledgerListScope').textContent(),'장부 · 2026년 11~12월 합계');
 assert.equal(await page.locator('#ledgerList .trans-item').count(),4);
 await amount(page.locator('#ledgerSummary'),'143,000원');
 await amount(page.locator('[data-cal-key="2026-11-01"]'),'100,000');
 await page.getByRole('button',{name:'다음 달',exact:true}).click();
 assert.equal(await chip('11월').getAttribute('aria-pressed'),'true');
 assert.equal(await chip('12월').getAttribute('aria-pressed'),'true');
 assert.equal(await page.getByRole('button',{name:'다음 달',exact:true}).isDisabled(),true);
 await amount(page.locator('#ledgerSummary'),'143,000원');
 await page.locator('#catChips').getByRole('button',{name:'코트',exact:true}).click();
 await page.getByRole('button',{name:'2026-12-12 거래 1건, 수입 0원, 지출 42,000원, 일정 1건: 모던 테니스 청백전, 토요일'}).waitFor();
 assert.equal(await page.locator('[data-cal-key="2026-12-12"] .lc-categories').textContent(),'코트');
 await amount(page.locator('#ledgerSummary'),'-107,000원');
 assert.equal(await page.locator('#ledgerList .trans-item').count(),2);
 await page.locator('#ledgerSearch').fill('대여');
 assert.equal(await page.locator('#ledgerList .trans-item').count(),1);
 await amount(page.locator('#ledgerSummary'),'-42,000원');
 await page.locator('#ledgerFilterYear').selectOption('2027');
 assert.equal(await page.locator('#ledgerListScope').textContent(),'장부 · 2027년 11~12월 합계');
 assert.equal(await page.locator('#ledgerList .trans-item').count(),0);
 await chip('전체 기간').click();
 assert.equal(await page.locator('#ledgerListScope').textContent(),'장부 · 전체 기간 합계');
 assert.equal(await page.locator('#ledgerFilterCategory').textContent(),'지출 전체');
 assert.equal(await page.locator('#ledgerFilterQuery').textContent(),'검색: 대여');
 assert.equal(await page.locator('#ledgerFilterCount').textContent(),'장부 1건');
 await page.getByRole('button',{name:'초기화',exact:true}).click();
 assert.equal(await page.locator('#ledgerFilterPeriod').textContent(),'2026년 12월');
 assert.equal(await page.locator('#ledgerFilterCategory').textContent(),'전체 항목');
 assert.equal(await page.locator('#ledgerFilterQuery').isVisible(),false);
 assert.equal(await page.locator('#ledgerFilterCount').textContent(),'장부 3건');
 assert.equal(await chip('12월').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#receiptStatusChips [data-receipt="all"]').getAttribute('aria-pressed'),'true');
 // Administrator/treasurer capability uses existing forms and returns to the selected day.
 await page.getByRole('button',{name:/2026-12-12 거래/}).click();
 const expenseDetail=dialog.locator('.lc-transaction').filter({hasText:'코트 대여'});
 const incomeDetail=dialog.locator('.lc-transaction').filter({hasText:'회원 입금'});
 assert.equal(await incomeDetail.getByRole('button',{name:/영수증/}).count(),0);
 await expenseDetail.getByRole('button',{name:'거래 수정',exact:true}).click();
 assert.equal(await dialog.isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>window.lastOpened),['openEditTrans',3]);
 await page.evaluate(()=>{window.trans.find(row=>row.id===3).amt=43000;});
 await page.locator('#transModal button').click();
 await expenseDetail.getByText('−43,000원',{exact:true}).waitFor();
 await expenseDetail.getByRole('button',{name:'영수증 수정 2',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>window.lastOpened),['openReceiptEdit',32]);
 await page.locator('#receiptEditModal button').click();
 await expenseDetail.getByRole('button',{name:'거래 삭제',exact:true}).waitFor();
 const remove=expenseDetail.getByRole('button',{name:'거래 삭제',exact:true});
 await page.evaluate(()=>{
   window.testAuditReports={audit:{checked:true,name:'테스트 감사',sig:'data:image/png;base64,AAAA',signedAt:123,reportHash:'a'.repeat(64)}};
 });
 await remove.click(); // declined
 await page.waitForFunction(()=>window.lastConfirm?.includes('감사 서명 완료된 장부 (2026년)'));

 await remove.waitFor();
 assert.equal(await page.evaluate(()=>window.deleteAttempts||0),0);
 await page.evaluate(()=>{window.testConfirm=true;window.testLocked=true;});
 await remove.click();
 await remove.waitFor();
 assert.equal(await page.evaluate(()=>window.deleteAttempts||0),0);
 await page.evaluate(()=>{window.testLocked=false;window.testDeleteFail=true;});
 await remove.click();
 await remove.waitFor();
 assert.match(await page.evaluate(()=>window.lastAlert),/삭제 저장 실패/);
 await page.evaluate(()=>{window.testDeleteFail=false;});
 await remove.click();
 await dialog.getByRole('heading',{name:'거래 1건',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.deletedId),3);
 assert.equal(await expenseDetail.count(),0);
 await dialog.getByRole('button',{name:'닫기',exact:true}).click();
 await page.getByRole('button',{name:/2026-12-19 거래/}).click();
 await dialog.getByRole('button',{name:'영수증 등록',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>window.lastOpened),['openLinkedReceiptModal',4]);
 await page.locator('#linkedReceiptModal button').click();
 await dialog.getByText('예정 대관',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.querySelector('#ledgerDayDialog').scrollWidth<=document.querySelector('#ledgerDayDialog').clientWidth),true);
 await dialog.getByRole('button',{name:'닫기',exact:true}).click();
 await page.getByRole('button',{name:/2026-12-12 거래/}).click();
 await dialog.getByRole('button',{name:'모던 테니스 청백전 일정 수정',exact:true}).click();
 const scheduleForm=dialog.getByRole('form',{name:'일정 수정'});
 const scheduleName=scheduleForm.getByRole('textbox',{name:'수정할 일정 이름'});
 assert.equal(await scheduleName.inputValue(),'모던 테니스 청백전');
 assert.equal(await scheduleForm.getByLabel('일정 날짜').inputValue(),'2026-12-12');
 await scheduleForm.getByRole('button',{name:'취소',exact:true}).click();
 assert.equal(await scheduleForm.count(),0);
 await dialog.getByRole('button',{name:'모던 테니스 청백전 일정 수정',exact:true}).click();
 await scheduleName.fill('팀 청백전 확정');
 await page.evaluate(()=>window.testFail=true);
 await scheduleForm.getByRole('button',{name:'수정 저장',exact:true}).click();
 await scheduleForm.getByText('일정을 저장하지 못했습니다.',{exact:false}).waitFor();
 assert.equal(await scheduleName.inputValue(),'팀 청백전 확정');
 await page.evaluate(()=>{window.testFail=false;window.events=window.events.map(e=>e.id===10?{...e,title:'다른 기기에서 변경'}:e);});
 await scheduleForm.getByRole('button',{name:'수정 저장',exact:true}).click();
 await scheduleForm.getByText('일정이 이미 바뀌었거나 없어졌습니다.',{exact:false}).waitFor();
 assert.equal(await page.evaluate(()=>window.events.find(e=>e.id===10).title),'다른 기기에서 변경');
 await dialog.getByRole('button',{name:'닫기',exact:true}).click();
 await page.locator('[data-cal-key="2026-12-12"]').click();
 await dialog.getByRole('button',{name:'다른 기기에서 변경 일정 수정',exact:true}).click();
 await scheduleName.fill('팀 청백전 확정');
 await scheduleForm.getByRole('button',{name:'수정 저장',exact:true}).click();
 await dialog.getByText('일정을 수정했습니다.',{exact:true}).waitFor();
 await dialog.getByRole('button',{name:'팀 청백전 확정 일정 수정',exact:true}).click();
 await scheduleForm.getByLabel('일정 날짜').fill('2026-12-14');
 await scheduleForm.getByRole('button',{name:'수정 저장',exact:true}).click();
 await dialog.getByText('2026-12-14로 일정을 옮겼습니다.',{exact:true}).waitFor();
 assert.equal(await dialog.getByRole('button',{name:'팀 청백전 확정 일정 수정',exact:true}).count(),0);
 assert.deepEqual(await page.evaluate(()=>window.events.find(e=>e.id===10)),{id:10,date:'2026-12-14',title:'팀 청백전 확정',note:'keep'});
 assert.equal(await page.evaluate(()=>window.scheduleTab.filter(title=>title==='팀 청백전 확정').length),1);
 await dialog.getByRole('button',{name:'닫기',exact:true}).click();
 await page.locator('[data-cal-key="2026-12-14"]').click();
 await dialog.getByRole('button',{name:'팀 청백전 확정 일정 수정',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.querySelector('#ledgerDayDialog').scrollWidth<=document.querySelector('#ledgerDayDialog').clientWidth),true);
 await page.evaluate(()=>{
   for(const [key,value] of Object.entries({Id:'4',Date:'2026-12-19',Type:'expense',Cat:'대회',Amt:'65000',Desc:'예정 대관'})){
     const field=document.createElement('input');
     field.id='editTrans'+key;
     field.value=value;
     document.body.append(field);
   }
   CATS.expense.push('대회');
   window.testConfirm=false;
 });
 await page.evaluate(()=>window.saveTransEdit());
 assert.match(await page.evaluate(()=>window.lastConfirm),/2026년.*[\s\S]*그래도 수정/);
 assert.equal(await page.evaluate(()=>window.saveAttempts||0),0);
 assert.equal(await page.evaluate(()=>window.trans.find(t=>t.id===4).cat),'코트');
 await page.evaluate(()=>{window.testConfirm=true;});
 await page.evaluate(()=>window.saveTransEdit());
 assert.equal(await page.evaluate(()=>window.saveAttempts),1);
 assert.equal(await page.evaluate(()=>window.trans.find(t=>t.id===4).cat),'대회');
 await page.evaluate(()=>{window.testConfirm=false;window.lastConfirm='';document.getElementById('editTransDesc').value='메모만 수정';});
 await page.evaluate(()=>window.saveTransEdit());
 assert.equal(await page.evaluate(()=>window.lastConfirm),'');
 assert.equal(await page.evaluate(()=>window.saveAttempts),2);
 assert.deepEqual(errors,[]);
 await page.close();
 }
 console.log('Calendar events, always-visible ledger, day popup and multiple receipt images passed at 320px, 390px and desktop.');
} finally {await browser.close();}
