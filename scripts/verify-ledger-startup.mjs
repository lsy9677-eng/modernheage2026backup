import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const html=await readFile(process.argv[2]||'index.html','utf8');
const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+a.length));
const body=[section('const LEDGER_AMOUNT_KEYS','function cacheCurrentData'),section('window.updateMonthlyOverviewCards = function','// 2026-09-23 12단계'),section('window.renderStats = ()','window.goTab =')].join('\n');
function setup(){
 const current=new Map(), dom=new Map(), reads=new Map(), timers=[];
 let fullRenders=0, readCalls=[];
 const cell=id=>{if(!dom.has(id))dom.set(id,{textContent:'',style:{},close(){}}); return dom.get(id)};
 const snap=x=>({val:()=>x});
 const fire=(path,value)=>{assert(current.has(path),path);current.get(path).ok(snap(value));};
 const resolve=(path,value)=>reads.get(path).yes(snap(value));
 const reject=path=>reads.get(path).no(Error('unavailable'));
 const noop=()=>{};
 const c={document:{getElementById:cell}, console:{warn:noop},localStorage:{removeItem:noop}, db:{}, auth:{currentUser:{uid:'first'}}, accountRole:'owner', trans:[],members:[],receipts:[],settings:{}, 
 CLUB_ROOT:'clubData',SAFETY_ROOT:'accountingSafety',DUES_EXEMPTION_PATH:'clubData/duesExemptions',
 PUBLIC_CLUB_KEYS:['trans','receipts','transItems','receiptItems','deletedTrans','deletedReceipts','events','settings','auditState','membersPublic'],
 accountMembersPrivate:null, myDuesDataUid:null, duesExemptions:{},duesExemptionsReady:false,duesExemptionsSettled:false,
 currentFees:{},formatKoreaISODate:()=> '2026-12-21',createFilterChips:noop,createMemberStatusChips:noop,initReportYears:noop,initSignaturePad:noop,refreshMyDues:noop,refreshDuesExemptionEditor:noop,setCategories:noop,renderBankInfo:noop,getUnpaidInfo:()=>({amount:30}),
 getReceiptForTransaction:id=>c.receipts.find(r=>r.transactionId===id),
 Date:class extends Date{constructor(...args){super(...(args.length?args:['2026-12-21T05:00:00Z']))}},
 formatStandard:x=>x+'원',
 renderAll:()=>{fullRenders++;c.renderStats();c.updateMonthlyOverviewCards()},
 ref:(_,p)=>p, onValue:(p,ok,no)=>{current.set(p,{ok,no});return()=>current.delete(p)},
 get:p=>{readCalls.push(p);return new Promise((yes,no)=>reads.set(p,{yes,no}))},
 setTimeout:(fn,time)=>timers.push([fn,time]),
 };
 c.window=c;
 vm.runInNewContext(body,c);e(c.onload);c.onload();
 const transaction=(id,amt,type='income',cat='기타수입')=>({id,amt,type,cat,date:'2026-12-21'});
 const light=(legacy=[],items={},deleted={})=>{fire('clubData/trans',legacy);fire('clubData/transItems',items);fire('clubData/deletedTrans',deleted)};
 const heavy=()=>{for(const key of c.PUBLIC_CLUB_KEYS.filter(k=>!['trans','transItems','deletedTrans'].includes(k))) fire('clubData/'+key,key==='membersPublic'?[{name:'Test'}]:null);fire('clubData/duesExemptions',{});while(timers.some(row=>row[1]===30)){const idx=timers.findIndex(row=>row[1]===30);timers.splice(idx,1)[0][0]()}};
 return {c,cell,fire,resolve,reject,transaction,light,heavy,readCalls,fullRenders:()=>fullRenders};
}
function e(x){assert.equal(typeof x,'function')}
const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve()};
const m='accountingSafety/liveMirror', mt=m+'/transItems';
{
 const x=setup(),t=x.transaction; x.c.renderStats(); assert.equal(x.cell('dispTotal').textContent,'—');
 x.fire('clubData/trans',[t(1,100),t(2,900)]);
 x.fire('clubData/transItems',{1:t(1,150,'income','찬조금'),3:t(3,40,'expense')});
 assert.deepEqual(x.readCalls,[]);
 x.fire('clubData/deletedTrans',{2:true,9:true}); assert.deepEqual(x.readCalls,[mt]);
 const mirror={1:t(1,999),4:t(4,25),9:t(9,1000)};
 x.resolve(mt,mirror); await flush();
 assert.equal(x.cell('dispTotal').textContent,'135원');assert.equal(x.cell('dispInc').textContent,'175원');assert.equal(x.cell('dispExp').textContent,'40원');assert.equal(x.cell('dispDon').textContent,'150원');
 assert.equal(x.cell('monthlyOverviewIncome').textContent,'175원');assert.equal(x.cell('monthlyOverviewMissing').textContent,'—');assert.equal(x.cell('dispTotalWithUnpaid').textContent,'');
 assert.equal(x.c.trans.length,0);assert.equal(x.c.auditDataReady,false);assert.equal(x.c.accountMembersLoaded,false);assert.equal(x.fullRenders(),0);
 x.c.renderStats();assert.equal(x.cell('dispTotal').textContent,'135원');
 x.heavy();assert.deepEqual(x.readCalls,[mt,m]);x.resolve(m,{transItems:mirror,receiptItems:{1:{id:1,transactionId:3}}});await flush();
 assert.equal(x.cell('dispTotal').textContent,'135원');assert.equal(x.cell('dispTotalWithUnpaid').innerText,'(미납포함: 165원)');assert.equal(x.cell('monthlyOverviewMissing').textContent,'0건');
 assert.equal(x.c.trans.length,3);assert.equal(x.c.auditDataReady,true);assert.equal(x.fullRenders(),1);
 x.c.auth.currentUser=null;x.c.accountRole=null;x.c.syncLedgerReader();assert.equal(x.cell('dispTotal').textContent,'—');assert.equal(x.cell('monthlyOverviewIncome').textContent,'—');assert.equal(x.c.trans.length,0);
}
{
 // Late reads from a logged-out session cannot paint the next account.
 const x=setup();x.light([x.transaction(1,700)]); x.c.auth.currentUser={uid:'next'};x.c.syncLedgerReader();x.resolve(mt,{});await flush();assert.equal(x.cell('dispTotal').textContent,'—');
 x.light();x.resolve(mt,{});await flush();assert.equal(x.cell('dispTotal').textContent,'0원');
}
{
 // A failed early read leaves a placeholder and lets the existing full path decide.
 const x=setup();x.light([x.transaction(1,100)]);x.reject(mt);await flush();assert.equal(x.cell('dispTotal').textContent,'—');
 x.heavy();x.reject(m);await flush();assert.equal(x.cell('dispTotal').textContent,'100원');assert.equal(x.c.auditDataReady,false);
}
{
 // Full data must win if the smaller read returns later.
 const x=setup();x.light([x.transaction(1,100)]);x.heavy();x.resolve(m,{transItems:{2:x.transaction(2,50)}});await flush();
 x.resolve(mt,{});await flush();assert.equal(x.cell('dispTotal').textContent,'150원');
}
console.log('PASS: header before blocked receipts/roster; merge/tombstones; full summary unchanged; no early writes/state; account changes, fallback and race');
