import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {priorYearArrears,combineArrears,BASE_YEAR_RATES} from '../dues-carryover.mjs';
import {duesYearOf} from '../member-withdrawal-archive.mjs';
import {hasDuesExemption,duesExemptionKind} from '../dues-exemption.mjs';
import {memberDate} from '../member-lifecycle.mjs';
import {memberYearFullyPaid,memberPaymentNeedsAttention} from '../member-months.mjs';
const normal={id:'M1',name:'테스트가',status:'남성',joinDate:'2025-05-01'};
const marks=(...p)=>Array.from({length:12},(_,i)=>p.includes(i+1));
const allBut=(...p)=>Array.from({length:12},(_,i)=>!p.includes(i+1));
const calc=(m=normal,paid=allBut(11,12),extra={})=>priorYearArrears(m,{year:2027,paidByYear:new Map([[2026,paid]]),currentRates:BASE_YEAR_RATES,...extra});
test('January 1 retains November and December debt from 2026',()=>{
 const previous=calc();assert.equal(previous.amount,80000);assert.deepEqual(previous.months,['2026년 11월','2026년 12월']);
 assert.equal(combineArrears({amount:0,months:[]},previous,2027).amount,80000);
});
test('full prior-year paid, dated late join, new 2027 join and yearly waivers do not overcharge',()=>{
 assert.equal(calc(normal,allBut()).amount,0);
 assert.deepEqual(calc({...normal,joinDate:'2026-11-01'},marks(11)).months,['2026년 12월']);
 assert.equal(calc({...normal,joinDate:'2027-01-01'},marks()).amount,0);
 assert.equal(calc(normal,marks(),{exemptions:{2026:{M1:true}}}).amount,0);
 assert.equal(calc({...normal,role:'총무'},allBut(11,12),{exemptions:{2027:{M1:true}}}).amount,80000);
});
test('verified 2026 couple bill is 40k + 10k, current fee edits do not change it',()=>{
 assert.equal(calc({...normal,status:'부부(남)'},allBut(12),{currentRates:{'부부(남)':90000}}).amount,40000);
 assert.equal(calc({...normal,status:'부부(여)'},allBut(12)).amount,10000);
});
test('dated pause, archived withdrawal, unverified prior membership or ambiguous record',()=>{
 assert.equal(calc({...normal,status:'휴회'}).amount,0);
 assert.equal(calc({...normal,status:'탈회'}).amount,0);
 assert.equal(calc({...normal,pauseDatePeriods:[{startDate:'2026-11-01',returnDate:'2027-01-01'}]}).amount,0);
 const unknown=calc({...normal,joinDate:''},marks());
 assert.equal(unknown.amount,0);assert.deepEqual(unknown.reviewYears,[2026]);
 assert.deepEqual(calc(normal,allBut(11),{exemptionsReady:false}).reviewYears,[2026]);
 assert.deepEqual(calc(normal,allBut(11),{ambiguousYears:new Set([2026])}).reviewYears,[2026]);
});
test('multiple prior years remain distinct without charging an unknown later rate',()=>{
 const prior=priorYearArrears(normal,{year:2028,paidByYear:new Map([[2026,allBut(12)],[2027,allBut(11)]]),currentRates:BASE_YEAR_RATES});
 assert.equal(prior.amount,80000);assert.deepEqual(prior.months,['2026년 12월','2027년 11월']);
 const changed=priorYearArrears(normal,{year:2028,paidByYear:new Map([[2026,allBut(12)],[2027,allBut(11)]]),currentRates:{'남성':50000}});
 assert.equal(changed.amount,40000);assert.deepEqual(changed.reviewYears,[2027]);
});
const src=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const take=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return src.slice(i,j)};
const fixture=()=>{
 const c={members:[{...normal},{id:'M2',name:'테스트나',status:'남성',joinDate:'2026-01-01',role:'총무'},{id:'M3',name:'테스트다',status:'남성',joinDate:'2025-01-01',role:'경기이사'}],trans:[],calendar:{year:2027,month:1,day:1},EXCLUDED_STATUSES:['휴회','탈회'],duesExemptions:{2026:{M3:true}},duesExemptionsReady:true,currentFees:BASE_YEAR_RATES,duesYearOf,memberDate,priorYearArrears,combineArrears,hasDuesExemption,duesExemptionKind,memberYearFullyPaid,memberPaymentNeedsAttention,getLastPaidIndex:m=>m.paid.lastIndexOf(true)};
 c.window=c;c.getKoreaParts=()=>c.calendar;
 vm.runInNewContext([take('    function normalizeMemberName(', '    function fillTemplate('),take('    function buildMemberViewMetrics(', '    function archiveMetrics('),take('    function resolvePersonalDuesMember(', '    let myDuesProof'),take('    window.getUnpaidInfo =', '    window.openFeeSettings')].join('\n')+'\nwindow.metrics=buildMemberViewMetrics;',c);
 return c;
};
const tx=(id,desc,date='2026-12-31',amt=40000)=>({memberId:id,type:'income',cat:'월회비',desc,date,amt});
test('actual application metrics preserve ledger dates and credit late payment only to 2026',()=>{
 const c=fixture();
 c.trans=[tx('M1','테스트가 1~10월','2026-11-01',400000),tx('M2','테스트나 1~11월','2026-11-01',440000)];
 let row=c.metrics().get(c.members[0]);assert.equal(row.unpaid.amount,80000);assert.equal(row.dues,0);assert.equal(row.lastPaid,-1);
 assert.equal(c.metrics().get(c.members[1]).unpaid.amount,40000);
 assert.equal(c.metrics().get(c.members[2]).unpaid.amount,0);
 c.trans.push(tx('M1','테스트가 2026년 11~12월 회비','2027-01-01',80000));
 row=c.metrics().get(c.members[0]);assert.equal(row.unpaid.amount,0);assert.equal(row.dues,80000);assert.equal(row.lastPaid,-1);
 c.trans.push(tx('M1','테스트가 2027년 1월 회비','2027-01-01'));
 row=c.metrics().get(c.members[0]);assert.equal(row.lastPaid,0);assert.equal(row.dues,120000);
 assert.equal(c.getUnpaidInfo(c.members[0]).amount,0);
});
test('January current month is not overdue; personal and roster metrics agree',()=>{
 const c=fixture();c.trans=[tx('M1','테스트가 1~11월','2026-11-01',440000)];
 assert.equal(c.metrics({personal:true}).get(c.members[0]).unpaid.amount,40000);
 c.calendar={year:2027,month:2,day:1};
 const row=c.metrics().get(c.members[0]);
 assert.equal(row.unpaid.currentAmount,40000);assert.equal(row.unpaid.carryAmount,40000);assert.equal(row.unpaid.amount,80000);
 assert.deepEqual(Array.from(row.unpaid.months),['2026년 12월','2027년 1월']);
});

test('unknown join has only confirmed debt from membership evidence forward',()=>{
 const m={...normal,joinDate:'',id:'legacy'};
 const info=calc(m,marks(8,9,10));
 assert.equal(info.amount,80000);
 assert.deepEqual(info.months,['2026년 11월','2026년 12월']);
 assert.deepEqual(info.reviewYears,[2026]);
});
