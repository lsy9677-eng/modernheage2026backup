
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT||'playwright');
const src=readFileSync('index.html','utf8');
const take=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return src.slice(i,j)};
const markup=take('<section id="memberReportPage"','<div id="page-analysis"');
const dialog=take('<dialog id="withdrawalArchiveDialog"','<div class="modal-wrap" id="memModal">');
const html='<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><style>'+src.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1]+readFileSync('member-roster.css','utf8')+readFileSync('member-report.css','utf8')+'</style><div class="app-container">'+markup+dialog+'</div>';
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:320,height:700}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='https://fixture.invalid')return route.abort();
    if(url.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:html});
    if(!/^\/(member-withdrawal-archive|member-history|member-lifecycle|roster-policy|dues-carryover|dues-exemption|member-months)\.(mjs|js)$/.test(url.pathname))return route.abort();
    return route.fulfill({status:200,contentType:'text/javascript',body:readFileSync(url.pathname.slice(1),'utf8')});
 });
 await page.goto('https://fixture.invalid/');
 const prefix=`
 import {archiveYears,withdrawalsInYear,archiveRoster,collectArchiveMetrics,duesYearOf,archiveHistoryNeedsReview} from './member-withdrawal-archive.mjs';
 import {withdrawalHistory,withdrawalKindLabel} from './member-history.mjs';
 import {memberLifecycleLines,memberDate} from './member-lifecycle.mjs';
 import {priorYearArrears,combineArrears} from './dues-carryover.mjs';
 import {visibleRoster as visible} from './roster-policy.js';
 const visibleRoster=rows=>visible(rows,2027);
 const formatKoreaDateText=()=> '2027년 1월 1일',formatKoreaISODate=()=> '2027-01-01',getKoreaParts=()=>({year:2027,month:1,day:1});
 const escapeHtmlText=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const formatStandard=x=>Number(x).toLocaleString('ko-KR')+'원',formatShort=x=>Number(x).toLocaleString('ko-KR');
 const EXCLUDED_STATUSES=['휴회','탈회'],currentFees={'남성':40000},duesExemptions={},duesExemptionsReady=true;
 const getUnpaidInfo=()=>({amount:0,months:[]}),getLastPaidIndex=m=>m.paid.lastIndexOf(true),duesExemptionKind=()=>'',memberYearFullyPaid=()=>false,memberPaymentNeedsAttention=()=>false;
 const syncMemberSortControls=()=>{},updateChipCounts=()=>{},checkBulkBtnVisibility=()=>{},getRoleRank=()=>0;
 window.accountMembersLoaded=true;window.isAdmin=true;
 window.memFilters={statuses:new Set(['all']),onlyRole:false};window.selectedRoleGroups=new Set();window.sortState={key:'name',order:'asc'};window.excludeInactive=false;
 window.members=[
   {id:1,name:'과거회원',status:'탈회',withdrawnYear:2026,withdrawalDate:'2026-08-01',withdrawalHistory:[{date:'2026-08-01',year:2026,kind:'ordinary',reason:'개인 사유 확인'}]},
   {id:2,name:'복귀회원',status:'남성',withdrawalHistory:[{date:'2026-10-01',year:2026,kind:'expelled',reason:'관리자만 확인'}]},
   {id:3,name:'현회원',status:'남성',phone:'01000000000'},
   {id:4,name:'기존회원',status:'탈회'}
 ];
 window.trans=[
   {memberId:'1',type:'income',cat:'월회비',desc:'과거회원 3월',date:'2026-03-01',amt:40000},
   {memberId:'1',type:'income',cat:'찬조금',desc:'찬조',date:'2026-03-02',amt:10000},
   {memberId:'1',type:'income',cat:'월회비',desc:'과거회원 1월',date:'2027-01-01',amt:99999},
   {memberId:'2',type:'income',cat:'월회비',desc:'복귀회원 3월',date:'2026-03-03',amt:40000},
   {memberId:'2',type:'income',cat:'월회비',desc:'복귀회원 1월',date:'2027-01-01',amt:40001},
   {memberId:'3',type:'income',cat:'월회비',desc:'현회원 12월',date:'2026-12-01',amt:40000},
   {memberId:'3',type:'income',cat:'월회비',desc:'현회원 2027년 1월 선납',date:'2026-12-30',amt:40000}
 ];
 window.openModal=(id,name,options)=>{window.currentOpened={id,name,options}};
 `;
 const code=prefix+take('    function normalizeMemberName(', '    function fillTemplate(')
    +take('    const archivedWithdrawalYear =','    function memberPaymentMeter(')
    +take('    function resolvePersonalDuesMember(', '    function memberReadSummary(')
    +take('    window.renderMembers =','    window.saveMemberReportImage =')
    +'\n window.archiveFixtureReady=true;document.getElementById("page-members").classList.add("active");window.renderMembers();';
 await page.addScriptTag({type:'module',content:code});
 await page.waitForFunction(()=>window.archiveFixtureReady); page.setDefaultTimeout(5000); await page.evaluate(()=>document.querySelectorAll('.admin-only').forEach(el=>el.style.setProperty('display','block','important')));
 assert.equal(await page.locator('#memBody tr').count(),2);
 assert.doesNotMatch(await page.locator('#memBody').innerText(),/과거회원|기존회원/);
 assert.match(await page.locator('#memBody').innerText(),/40,001/);
 assert.doesNotMatch(await page.locator('#memBody').innerText(),/80,001/);
 assert.equal(await page.evaluate(()=>window.members.find(m=>m.id===3).paid[0]),true);
 assert.equal(await page.evaluate(()=>window.members.find(m=>m.id===3).paid[11]),false);
 await page.locator('#memberWithdrawalYear').selectOption('2026');
 assert.equal(await page.locator('#memBody tr').count(),3);
 assert.equal(await page.locator('#memBody .mem-chk').count(),0);
 assert.match(await page.locator('#memBody').innerText(),/40,000/);
 assert.doesNotMatch(await page.locator('#memBody').innerText(),/99,999|개인 사유 확인|관리자만 확인/);
 await page.getByRole('button',{name:'과거회원 개인 현황'}).click();
 const d=page.locator('#withdrawalArchiveDialog');
 assert(await d.isVisible());
 assert.match(await d.innerText(),/2026년 과거회원 탈회 이력/);
 assert.match(await d.innerText(),/개인 사유 확인|40,000원/);
 assert.doesNotMatch(await d.innerText(),/99,999원/);
 assert.equal(await d.locator('.mem-month').count(),12);
 assert.equal(await d.locator('.mem-month--paid').count(),1);
 assert(await d.evaluate(e=>e.scrollWidth<=e.clientWidth));
 await d.getByRole('button',{name:'닫기',exact:true}).click();
 await page.getByRole('button',{name:'복귀회원 개인 현황'}).click();
 assert.match(await d.innerText(),/현재 상태: 남성/);
 assert.match(await d.innerText(),/관리자만 확인/);
 await d.getByRole('button',{name:'현재 회원 정보 관리'}).click();
 assert.equal((await page.evaluate(()=>window.currentOpened)).id,'2');
 await page.evaluate(()=>window.openMemberReport());
 assert.match(await page.locator('#memberReportTitle').innerText(),/2026년 탈회 명부/);
 assert.doesNotMatch(await page.locator('#memReportBodyNew').innerText(),/99,999|관리자만 확인|개인 사유 확인/);
 assert.match(await page.locator('#memReportBodyNew').innerText(),/미집계/);
 await page.evaluate(()=>window.closeMemberReport());
 await page.getByRole('button',{name:'과거회원 개인 현황'}).click();
 await page.evaluate(()=>{window.isAdmin=false;window.accountMembersLoaded=false;window.renderMembers()});
 assert.equal(await d.isVisible(),false);
 assert.equal(await page.locator('#withdrawalArchiveBody').innerText(),'');
 assert.equal(await page.locator('#memberWithdrawalYear option').count(),1);
 assert.doesNotMatch(await page.locator('#memBody').innerText(),/과거회원|기존회원/);
 assert.deepEqual(errors,[]);
 console.log('PASS: 2027 rollover, admin archive, 2026 exact ledger, rejoined member, mobile 320px, report, access loss');
}finally{await browser.close();}
