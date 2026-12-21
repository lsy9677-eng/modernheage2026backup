import fs from 'node:fs';
import assert from 'node:assert/strict';

const source=fs.readFileSync(process.argv[2] || 'index.html','utf8');
const a=source.indexOf('async function fetchPrimaryLedgerReceipt(');
const b=source.indexOf('// 2026-09-23 13단계',a);
assert(a>=0&&b>a);
const logic=source.slice(a,b);
const setup=new Function('config', [
"const {get,auth,window,document,alerts,views,isAuditedDate,batch} = config;",
"const pendingReceiptStatus='unavailable',db={},CLUB_ROOT='clubData',SAFETY_ROOT='accountingSafety';",
"const ref=(_,path)=>path, alert=message=>alerts.push(message);",
"const receiptPhotos=r=>[r.img,...(r.extraPhotos||[])].filter(Boolean);",
"let receiptReadVersion=0,receiptsReady=false;",
"const openSavedReceiptPhotos=(...rows)=>{receiptReadVersion++;views.push(rows);document.getElementById('imgModal').style.display='flex';};",
"const requireReceiptData=async()=>{const ok=await batch();receiptsReady=ok;return ok;};",
"const getAllReceiptsForTransaction=id=>window.receipts.filter(r=>String(r.transactionId)===id);",
"const openLinkedReceiptModal=id=>views.push(['link',id]);",
logic,"return {fetchPrimaryLedgerReceipt};"
].join('\n'));
const main='clubData/receiptItems/99', deleted='clubData/deletedReceipts/99', mirror='accountingSafety/liveMirror/receiptItems/99';
const attached={id:99,transactionId:17,img:'test-photo-1',extraPhotos:['test-photo-2']};
const another={id:100,transactionId:17,img:'another'};
function run({data={},transactions=[{id:17,receiptId:99,date:'2026-12-19'}],batchOk=false}={}){
 const reads=[],views=[],alerts=[],nodes={};
 const auth={currentUser:{uid:'user-a'}},window={accountRole:'owner',isAdmin:true,trans:transactions,receipts:[]};
 let batchCount=0;
 const runtime=setup({auth,window,views,alerts,
  document:{getElementById:id=>nodes[id]??={style:{},textContent:''}},
  get:async path=>{reads.push(path);const value=await data[path];return {val:()=>value??null};},
  isAuditedDate:date=>date<='2026-12-17',
  batch:async()=>{batchCount++;return batchOk;}
 });
 return {reads,views,alerts,nodes,auth,window,...runtime,get batchCount(){return batchCount;}};
}
const primary=run({data:{[main]:attached}});
const button={disabled:false,textContent:'영수증 확인'};
await primary.window.viewLinkedReceipt(17,button);
assert.deepEqual(primary.views,[[attached]]);
assert.deepEqual(primary.reads,[deleted,main]);
assert.equal(primary.batchCount,0);
assert.deepEqual(button,{disabled:false,textContent:'영수증 확인'});
await primary.nodes.receiptViewMore.onclick();
assert.equal(primary.batchCount,1);
assert.deepEqual(primary.views,[[attached]],'bulk read failure must not close the photo');
const many=run({data:{[main]:attached},batchOk:true});
many.window.receipts=[attached,another];
await many.window.viewLinkedReceipt(17);
await many.nodes.receiptViewMore.onclick();
assert.deepEqual(many.views,[[attached],[attached,another]]);
const backup=run({data:{[mirror]:attached}});
await backup.window.viewLinkedReceipt(17);
assert.deepEqual(backup.reads,[deleted,main,mirror]);
assert.deepEqual(backup.views,[[attached]]);
const tombstone=run({data:{[main]:attached,[deleted]:true}});
await tombstone.window.viewLinkedReceipt(17);
assert.equal(tombstone.views.length,0);
assert.equal(tombstone.reads.includes(mirror),false);
const conflict=run({data:{[main]:{...attached,transactionId:123},[mirror]:attached}});
await conflict.window.viewLinkedReceipt(17);
assert.equal(conflict.views.length,0);
const legacy=run({transactions:[{id:17,date:'2026-12-19'}],batchOk:true});
legacy.window.receipts=[another];
await legacy.window.viewLinkedReceipt(17);
assert.deepEqual(legacy.views,[[another]]);
assert.equal(legacy.reads.length,0);
const none=run({transactions:[{id:17,date:'2026-12-17'}],batchOk:true});
await none.window.viewLinkedReceipt(17);
assert.deepEqual(none.alerts,['연결된 영수증이 없습니다.']);
assert.equal(none.views.length,0);
let finish;
const stale=run({data:{[main]:new Promise(r=>finish=r)}});
const pending=stale.window.viewLinkedReceipt(17);
stale.auth.currentUser={uid:'user-b'};
finish(attached);
await pending;
assert.equal(stale.views.length,0);
assert.equal(stale.batchCount,0);
const slow=run({data:{[main]:new Promise(()=>{})}});
await assert.rejects(slow.fetchPrimaryLedgerReceipt(slow.window.trans[0],5),/timed out/);
console.log('PASS: opens only the selected primary receipt; multiple photos, more receipts, fallback copy, deleted/mismatched links, legacy links, timeout and session change.');
