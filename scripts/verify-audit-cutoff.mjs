import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const {hashAuditReport,auditReportInput,selectAuditApproval}=await import('data:text/javascript;base64,'+fs.readFileSync(process.argv[3]||'audit-report.js').toString('base64'));

const src=fs.readFileSync(process.argv[2]||'index.html','utf8');
const frag=(from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)+from.length));
const dom={};
const reads=[], subs=new Map(), writes=[], snapshots={};
const later=[];
let skipTimers=false;
const mock={
 console, formatStandard:String, formatKoreaISODate:()=> '2026-12-21', getKoreaTimestampISO:()=>'', auth:{currentUser:{uid:'test-owner'}},
 alert:()=>{}, document:{getElementById:id=>dom[id]??=( {style:{},textContent:'', close(){} }) },
 window:{accountRole:'owner',isAdmin:true,isOwner:true,canEditLedger:true, appendAccountingChangeHistory() {},trans:[], receipts:[], updateMonthlyOverviewCards(){}, accountingMonthLocks:{}},
 localStorage:{removeItem(){}}, db:{}, ref:(db,path)=>path||'root',
 get:async path=>{reads.push(path);return {val:()=>snapshots[path]||null,exists:()=>!!snapshots[path]};},
 update:async (path, body)=>{writes.push([path,body]);Object.assign(snapshots,body);},
 onValue:(path,callback,error)=>{
  reads.push(path);
  const entry={callback,error};
  (subs.get(path)??(subs.set(path,new Set()),subs.get(path))).add(entry);
  return ()=>subs.get(path).delete(entry);
 },
 setTimeout:(fn,delay)=>{if(delay===30)later.push(fn);return 1;},clearTimeout(){}, auditReportInput,
 createFilterChips(){},createMemberStatusChips(){},initReportYears(){},initSignaturePad(){},
 clearWithdrawalView(){},refreshMyDues(){},refreshDuesExemptionEditor(){}, setCategories(){},renderAll(){},renderReceipts(){},
 accountMembersPrivate:[],
};
const ctx=vm.createContext(mock);
vm.runInContext(`
const CLUB_ROOT='clubData', SAFETY_ROOT='accountingSafety', MONTH_LOCK_ROOT='locks', DUES_EXEMPTION_PATH='dues';
let duesExemptions, duesExemptionsReady, duesExemptionsSettled, myDuesDataUid, currentFees;
${src.match(/^let receiptViewerPhotos = .*;$/m)?.[0] || ""}
${frag('const PUBLIC_CLUB_KEYS','function accountingMonthKey')}
${frag('function accountingMonthKey','window.appendAccountingChangeHistory')}
${frag('const LEDGER_AMOUNT_KEYS','function cacheCurrentData')}
${frag('function auditWriteScope','window.restoreFromPoint')}
${frag('async function persistTransItem','window.createSafetyBaseline')}
${frag('    const auditRowsFor','    window.openAuditReport')}
function cacheCurrentData(){} function safetyStamp(){return 'test';} function scheduleAutoRestorePoint(){}
Object.assign(globalThis,{receiptReady:()=>receiptsReady,requireReceiptData,auditWriteScope,assertAuditWritable,currentAuditInput,persistTransItem,deleteTransItem,persistReceiptItem,deleteReceiptItem});
`,ctx);
const emit=(p,value)=>{for(const x of subs.get(p)||[])x.callback({val:()=>value});};
const drain=async()=>{while(later.length){await later.shift()();} for(let i=0;i<6;i++)await Promise.resolve();};
const tx=(id,date,amt=0)=>({id,date,type:'income',cat:'찬조금',amt});
const old=tx(1,'2026-12-17',800), fresh=tx(2,'2026-12-18',30);
const r0={id:3,date:'2026-12-19',transactionId:1,img:'old'};
const r1={id:4,date:'2026-12-18',transactionId:2,img:'new'};
const orig={id:5,date:'2026-12-17',img:'standalone'};
const receiptPaths=['clubData/receipts','clubData/receiptItems','clubData/deletedReceipts','accountingSafety/liveMirror/receiptItems'];
mock.window.onload();
emit('clubData/trans',{1:old}); emit('clubData/transItems',{2:fresh});
emit('clubData/deletedTrans',{6:true});
snapshots['accountingSafety/liveMirror/transItems']={6:tx(6,'2026-01-01',900),7:tx(7,'2026-01-01',50)};
for(const key of ['events','settings','auditState','membersPublic'])emit('clubData/'+key,null);
emit('dues',null);
await drain();
assert.equal(dom.dispTotal.textContent,'880');
assert.equal(mock.window.auditDataReady,true);
assert.equal(reads.some(p=>receiptPaths.includes(p)||p==='accountingSafety/liveMirror'),false,'no photos at sign in');
const pending=ctx.requireReceiptData(true);
assert.equal(ctx.receiptReady(),false);
emit(receiptPaths[0],{3:{...r0,img:'legacy'},5:orig});emit(receiptPaths[1],{3:r0,4:r1});
emit(receiptPaths[2],{8:true});emit(receiptPaths[3],{8:{id:8,img:'deleted'},4:{...r1,img:'mirror'}});
assert.equal(await pending,true);
assert.equal(ctx.receiptReady(),true);
assert.deepEqual(Array.from(mock.window.receipts,r=>r.img),['standalone','new','old']);
assert.equal(await mock.window.ensureAccountingMonthEditable('2026-12-17'),false);
assert.equal(await mock.window.ensureAccountingMonthEditable('2026-12-18'),true);
for (const date of ['2025-03-01','2026-12-17'])assert.throws(()=>ctx.assertAuditWritable(date),/감사 완료/);
assert.doesNotThrow(()=>ctx.assertAuditWritable('2026-12-18'));
const scope=ctx.auditWriteScope([old,fresh],[r0,r1,orig],[{...old,date:fresh.date}],[]);
assert.equal(scope.txLocked(1), true); assert.equal(scope.txLocked(2),false);
assert.equal(scope.receiptLocked(3),true);assert.equal(scope.receiptLocked(4),false);assert.equal(scope.receiptLocked(5),true);
snapshots['clubData/transItems/1']=old;
snapshots['clubData/transItems/2']=fresh;
snapshots['clubData/receiptItems/3']=r0;
await assert.rejects(ctx.persistTransItem({...old,date:fresh.date}), /감사 완료/);
await assert.rejects(ctx.persistTransItem({...fresh,date:old.date}), /감사 완료/);
await assert.rejects(ctx.deleteTransItem(1), /감사 완료/);
await assert.rejects(ctx.persistReceiptItem({...r0,transactionId:2}), /감사 완료/);
await assert.rejects(ctx.deleteReceiptItem(3), /감사 완료/);
assert.equal(writes.length,0);
await ctx.persistTransItem({...fresh,desc:'allowed'}); assert.equal(writes.length,1);
const signedInput=ctx.currentAuditInput('2026');
const hash = await hashAuditReport(signedInput);
const signature={name:'Test',checked:true,reportHash:hash,signedAt:Date.now(),sig:'data:image/png;base64,AA=='};
assert.equal(selectAuditApproval({auditor:signature},await hashAuditReport(auditReportInput('2026',mock.window.trans))), null);
assert.equal(selectAuditApproval({auditor:signature},hash),signature);
mock.window.trans.push(tx(42,'2026-12-20',500));
assert.equal(ctx.currentAuditInput('2026'),signedInput);
mock.window.trans.find(t=>t.id===1).amt++;
assert.notEqual(ctx.currentAuditInput('2026'),signedInput);
const stale=[...subs.get(receiptPaths[0])][0].callback;
mock.auth.currentUser={uid:'other'};mock.window.syncLedgerReader();
stale({val:()=>[r0]});
assert.equal(mock.window.receipts.length,0);
assert.equal(ctx.receiptReady(),false);
const failPending=ctx.requireReceiptData(true);
[...subs.get(receiptPaths[0])][0].error();
assert.equal(await failPending,false);assert.equal(ctx.receiptReady(),false);
const retry=ctx.requireReceiptData(true);
for(const path of receiptPaths)emit(path,null);
assert.equal(await retry,true);
assert.match(src,/if \(!\(await createRestorePoint\('복원 직전 긴급 복구점', true\)\)\)/);
console.log('PASS: first screen totals without receipt reads, receipt collection order and retry, logout isolation, audit cutoff & signature check, historical mutations refused, newer transaction allowed, bulk preservation and backup safety.');
