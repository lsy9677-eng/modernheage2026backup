import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as monthApi from '../member-months.mjs';
import * as exclusion from '../dues-exemption.mjs';
import {duesYearOf} from '../member-withdrawal-archive.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const src=readFileSync('index.html','utf8');
const historySource=readFileSync('member-history.mjs','utf8').split('\n').slice(1).join('\n').replaceAll('export ','');
const carrySource=readFileSync('dues-carryover.mjs','utf8').split('\n').filter(line=>!line.startsWith('import ')).join('\n').replaceAll('export ','');
const lifecycleSource=readFileSync('member-lifecycle.mjs','utf8').replaceAll('export function ','function ');
function take(a,b) {
 const i=src.indexOf(a),j=src.indexOf(b,i+a.length);
 assert.ok(i>=0&&j>i);return src.slice(i,j);
}
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM || undefined,headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:320,height:640}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://fixture.invalid/',r=>r.fulfill({status:200,contentType:'text/html',body:'<meta charset=utf-8><meta name=viewport content="width=device-width"><style>.modal-wrap{display:none}'+readFileSync('member-roster.css','utf8')+'</style>'+
    take('<button id="myDuesOpen"','<div class="total-asset-box">')+take('<dialog id="myDuesDialog"','<div class="modal-wrap" id="feeSettingsModal">')+
    '<dialog id=settingsDialog></dialog><dialog id=accountDialog></dialog>'}));
 await page.goto('https://fixture.invalid/');
 await page.addScriptTag({content:`
    const auth={currentUser:{uid:'self'}};
    const isDuesYear=${exclusion.isDuesYear}, isDuesMemberId=${exclusion.isDuesMemberId},
        hasDuesExemption=${exclusion.hasDuesExemption}, duesExemptionKind=${exclusion.duesExemptionKind};
    let duesExemptions={},duesExemptionBusy=false,duesExemptionsReady=true;
    ${lifecycleSource}
    ${historySource}
    const CLUB_ROOT='clubData';
    const applyMemberLifecycle=m=>({...m});
    const formatPhoneKR=x=>String(x||'');
    const toPublicAccountMembers=rows=>rows.map(({phone,...row})=>redactRosterReasons(row));
    const cacheCurrentData=()=>{}, scheduleAutoRestorePoint=()=>{};
    const rosterWrites=[];
    const update=async(_,changes)=>{rosterWrites.push(changes);};
    window.accountMembersLoaded=true;
    const db={}, DUES_EXEMPTION_PATH='clubData/duesExemptions', writes=[];
    const values={};
    const ref=(db,path)=>path;
    const set=async(path,value)=>{writes.push({path,value});values[path]=value;};
    const get=async(path)=>({val:()=>values[path]});
    window.renderAll=()=>{}; window.addMemberPauseRow=()=>{};
    window.confirm=()=>true;
    window.accountRole='viewer'; window.isAdmin=false;
    window.members=[
        {id:1,name:'테스트 하나',status:'남성',joinDate:'2026-12-01'},
        {id:2,name:'테스트 둘',status:'여성',role:'홍보이사',joinDate:'2026-12-01'}
    ];
    window.trans=[
        {memberId:'1',type:'income',cat:'월회비',desc:'테스트 하나 12월',date:'2026-12-03',amt:30000},
        {memberId:'2',type:'income',cat:'월회비',desc:'테스트 둘 12월',date:'2026-12-04',amt:44400},
        {memberId:'1',type:'income',cat:'월회비',desc:'테스트 하나 12월',date:'2025-12-03',amt:30000},
        {memberId:'999',type:'income',cat:'월회비',desc:'테스트 하나 12월',date:'2026-12-03',amt:20900}
    ];
    const EXCLUDED_STATUSES=['휴회','탈회']; const currentFees={'남성':30000,'여성':44400};
    const getKoreaParts=()=>({year:2026,month:12,day:17});
    const formatKoreaISODate=()=> '2026-12-17';
    const getLastPaidIndex=m=>m.paid.lastIndexOf(true);
    const normalizePhone=x=>String(x||'').replace(/[^0-9]/g,'');
    const formatStandard=n=>new Intl.NumberFormat('ko-KR').format(n)+'원';
    const escapeHtmlText=n=>String(n).replace(/&/g,'&amp;').replace(/</g,'&lt;');
    const monthKey=${monthApi.monthKey};
    const normalizePausePeriods=${monthApi.normalizePausePeriods};
    const monthLabels=${JSON.stringify(monthApi.monthLabels)};
    const memberYearMonths=${monthApi.memberYearMonths};
    const memberYearFullyPaid=${monthApi.memberYearFullyPaid};
    const memberPaymentNeedsAttention=${monthApi.memberPaymentNeedsAttention};
    const validYear=value=>/^(19|20|21)\\d{2}$/.test(String(value))?Number(value):0;
    const duesYearOf=${duesYearOf};\n    ${carrySource}
    window.closeAccountPopups=()=>document.getElementById('accountDialog').close();
 `+take('    function normalizeMemberName(', '    function fillTemplate(')+take('    function buildMemberViewMetrics(', '    function sortMemberView(')+take('    function memberPaymentMeter(', '    window.renderMembers =')+
     take('    window.getUnpaidInfo =', '    window.openFeeSettings')+take('    window.addMemberPauseRow =', '    // --- 회원 삭제')+
    `window.fixture={setMyDuesMembership,refreshMyDues,auth,writes,rosterWrites,loaded(){myDuesDataUid=auth.currentUser?.uid;refreshMyDues();}};`});
 const dialog=page.getByRole('dialog',{name:'내 회비 납부 현황'});
 const button=page.getByRole('button',{name:'내 회비 보기'});
 await page.evaluate(()=>{
    document.getElementById('accountDialog').showModal();
    window.fixture.setMyDuesMembership({uid:'self',id:'1',name:'테스트 하나'},false);
 });
 assert.equal(await dialog.isVisible(),false);
 assert.equal(await button.isVisible(),false);
 await page.evaluate(()=>window.fixture.loaded());
 assert.equal(await dialog.isVisible(),true);
 assert.match(await dialog.innerText(),/테스트 하나/);
 assert.match(await dialog.innerText(),/30,000원/);
 assert.match(await dialog.innerText(),/완납/);
 assert.equal(await dialog.getByRole('listitem').count(),12);
 assert.doesNotMatch(await dialog.innerText(),/테스트 둘|44,400|60,000|50,900/);
 assert.equal(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth),true);
 await dialog.getByRole('button',{name:'확인'}).click();
 await page.evaluate(()=>window.fixture.refreshMyDues());
 assert.equal(await dialog.isVisible(),false);
 await button.click();
 assert.equal(await dialog.isVisible(),true);
 await dialog.getByRole('button',{name:'확인'}).click();
 await page.evaluate(()=>window.openModal('2','테스트 둘'));
 assert.match(await page.locator('#memberReadCard').innerText(),/테스트 둘.*홍보이사/);
 assert.equal(await page.locator('#editPhone').isVisible(),false);
 assert.equal(await page.locator('#memberContactActions').isVisible(),false);
 assert.equal(await page.locator('#duesExemptionEditor').isVisible(),false);
 await page.evaluate(()=>{window.accountRole='treasurer';window.isAdmin=true;window.openModal('2','테스트 둘',{edit:true});});
 assert.equal(await page.locator('#duesExemptionEditor').isVisible(),false);
 await page.evaluate(()=>{window.accountRole='owner';window.isOwner=true;window.openModal('2','테스트 둘');});
 const editor=page.locator('#duesExemptionEditor');
 assert.equal(await page.locator('#memberReadCard').getByRole('listitem').count(),12);
 assert.equal(await editor.isVisible(),false);
 await page.locator('#memberAdminDetails > summary').click();
 assert.equal(await editor.isVisible(),true);
 await editor.getByRole('button',{name:'연회비 면제 등록'}).click();
 assert.match(await editor.innerText(),/연회비 면제를 등록했습니다/);
 assert.deepEqual(await page.evaluate(()=>window.fixture.writes),[{path:'clubData/duesExemptions/2026/2',value:true}]);
 await editor.locator('select').selectOption('2027');
 assert.match(await editor.innerText(),/2027년 별도 면제 없음/);
 await editor.locator('select').selectOption('2026');
 await page.evaluate(()=>{window.accountRole='viewer';window.isOwner=false;window.isAdmin=false;window.openModal('2','테스트 둘',{edit:true});});
 assert.equal(await page.locator('#duesExemptionEditor').isVisible(),false);
 assert.match(await page.locator('#memberReadCard').innerText(),/회비 면제/);
 assert.match(await page.locator('#memberReadCard').innerText(),/44,400원/);
 assert.equal(await page.locator('#memberReadCard').getByText('✓ 완납',{exact:true}).count(),0);
 await page.evaluate(()=>{window.accountRole='owner';window.isOwner=true;window.isAdmin=true;window.openModal('2','테스트 둘',{edit:true});});
 await editor.getByRole('button',{name:'등록된 면제 해제'}).click();
 assert.match(await editor.innerText(),/별도 면제를 해제했습니다/);
 assert.deepEqual(await page.evaluate(()=>window.fixture.writes[1]),{path:'clubData/duesExemptions/2026/2',value:null});
 await page.evaluate(()=>{window.members[1].role='총무';window.openModal('2','테스트 둘',{edit:true});});
 assert.match(await editor.innerText(),/총무는 직책에 따라 연회비가 자동 면제됩니다/);
 assert.equal(await editor.getByRole('button',{name:'연회비 면제 등록'}).isDisabled(),true);
 await page.evaluate(()=>{window.accountRole='treasurer';window.isOwner=false;window.isAdmin=true; window.openModal('2','테스트 둘',{edit:true});});
 await page.locator('#editStatus').selectOption('휴회');
 const pause=page.locator('#memberPauseDateRows');
 await pause.locator('.mem-date-start').fill('2026-12-08');
 await pause.locator('.mem-date-return').fill('2027-01-01');
 await pause.locator('textarea').fill('휴회 이유 비공개');
 await page.locator('#adminMemBtns').getByRole('button',{name:'저장',exact:true}).click();
 const writes=await page.evaluate(()=>window.fixture.rosterWrites);
 assert.equal(writes.length,1);
 assert.deepEqual(writes[0]['clubData/members_acc'][1].pauseDatePeriods,[{startDate:'2026-12-08',returnDate:'2027-01-01',reason:'휴회 이유 비공개'}]);
 assert.deepEqual(Object.keys(writes[0]),['clubData/members_acc','clubData/membersPublic']);
 await page.evaluate(()=>{window.isOwner=false;window.isAdmin=false;window.accountRole='viewer';window.openModal('2','테스트 둘',{edit:true});});
 assert.match(await page.locator('#memberReadCard').innerText(),/2026-12-08부터 · 9일 경과/);
 assert.match(await page.locator('#memberReadCard').innerText(),/복귀 예정 · 2027-01-01/);
 assert.equal(await pause.isVisible(),false);
 assert.doesNotMatch(JSON.stringify(writes[0]['clubData/membersPublic']),/휴회 이유 비공개/);
 assert.equal(await page.locator('#memberPrivateHistory').isVisible(),false);
 assert.equal(await page.locator('#memberWithdrawalEditor').isVisible(),false);
 await page.evaluate(()=>{window.accountRole='treasurer';window.isAdmin=true;window.openModal('2','테스트 둘',{edit:true});});
 await page.locator('#editStatus').selectOption('탈회');
 await page.locator('#memberWithdrawalDate').fill('2026-12-16');
 await page.locator('#memberWithdrawalKind').selectOption('expelled');
 await page.locator('#memberWithdrawalReason').fill('제명 이유 비공개');
 await page.locator('#editPhone').fill('010-1234-5678');
 await page.locator('#adminMemBtns').getByRole('button',{name:'저장',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.fixture.rosterWrites[1]['clubData/members_acc'][1].withdrawalDate),'2026-12-16');
 await page.evaluate(()=>{window.isOwner=false;window.isAdmin=false;window.accountRole='viewer';window.openModal('2','테스트 둘',{edit:true});});
 assert.match(await page.locator('#memberReadCard').innerText(),/탈회일 2026-12-16/);
 assert.doesNotMatch(await page.locator('#memberReadCard').innerText(),/제명|휴회 이유/);
 assert.equal(await page.locator('#editPhone').inputValue(),'');
 await page.evaluate(()=>{window.accountRole='treasurer';window.isAdmin=true;window.openModal();});
 await page.locator('#editName').fill('테스트 둘');
 await page.locator('#editPhone').fill('010-1234-0000');
 assert.equal(await page.locator('#memberRejoinLookup').isVisible(),false);
 await page.locator('#editPhone').fill('010-1234-5678');
 assert.match(await page.locator('#memberRejoinLookup').innerText(),/이전 제명 기록/);
 await page.getByRole('button',{name:'기존 회원 이력 열기'}).click();
 assert.equal(await page.locator('#memberWithdrawalReason').inputValue(),'제명 이유 비공개');
 assert.match(await page.locator('#memberPrivateHistoryList').innerText(),/휴회 이유 비공개/);
 await page.locator('#editStatus').selectOption('여성');
 await page.locator('#memberPauseDateRows .mem-date-return').fill('2026-12-16');
 await page.locator('#adminMemBtns').getByRole('button',{name:'저장',exact:true}).click();
 const rejoin=await page.evaluate(()=>window.fixture.rosterWrites.at(-1));
 assert.equal(rejoin['clubData/members_acc'][1].status,'여성');
 assert.equal(rejoin['clubData/members_acc'][1].withdrawalHistory[0].kind,'expelled');
 assert.equal(rejoin['clubData/members_acc'][1].withdrawalHistory[0].reason,'제명 이유 비공개');
 assert.doesNotMatch(JSON.stringify(rejoin['clubData/membersPublic']),/expelled|제명 이유|휴회 이유/);
 await page.evaluate(()=>{window.isAdmin=false;window.accountRole='viewer';});
 await page.evaluate(()=>{window.closeModal();window.fixture.setMyDuesMembership(null,true);});
 assert.equal(await button.isVisible(),false);
 assert.equal(await page.locator('#myDuesBody').textContent(),'');
 await page.evaluate(()=>{window.fixture.auth.currentUser={uid:'other'};window.fixture.loaded();window.fixture.setMyDuesMembership({uid:'self',id:'1',name:'테스트 하나'},false);});
 assert.equal(await dialog.isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('Verified member card waits for ledger, shows only matching current-year dues, opens once, reopens, and clears on sign-out; read-only member card hides private fields.');
} finally { await browser.close(); }
