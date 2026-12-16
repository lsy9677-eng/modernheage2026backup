import test from 'node:test';
import assert from 'node:assert/strict';
import {planReceiptLinks} from '../receipt-match.mjs';
const t=(id,cat='코트비',extras={})=>({id,type:'expense',date:'2026-12-16',cat,desc:'저녁 코트',amt:5000,...extras});
const r=(id,extras={})=>({id,date:'2026-12-16',img:'stored-image',desc:'저녁 코트',...extras});
test('a unique same-date category, or legacy exact text, links with the original record IDs',()=>{
 assert.deepEqual(planReceiptLinks([t(1)],[r(2)]).matches.map(x=>[x.t.id,x.r.id]),[[1,2]]);
 assert.equal(planReceiptLinks([t(1)],[r(2,{desc:'영수증',transactionCategory:'코트비',amount:'5,000원'})]).matches.length,1);
});
test('same date alone, duplicates on either side and amount disagreements are not enough',()=>{
 assert.equal(planReceiptLinks([t(1)],[r(2,{desc:''})]).matches.length,0);
 assert.equal(planReceiptLinks([t(1),t(3,'코트비',{desc:'다른 지출'})],[r(2)]).matches.length,0);
 assert.equal(planReceiptLinks([t(1)],[r(2),r(4)]).matches.length,0);
 assert.equal(planReceiptLinks([t(1)],[r(2,{amount:1000})]).matches.length,0);
});
test('already linked, omitted, different month and locked are excluded',()=>{
 assert.equal(planReceiptLinks([t(1)],[r(2,{transactionId:3})]).matches.length,0);
 assert.equal(planReceiptLinks([t(1,"코트비",{receiptId:8})],[r(2)]).matches.length,0);
 assert.equal(planReceiptLinks([t(1,'코트비',{receiptOmitted:true})],[r(2)]).matches.length,0);
 assert.equal(planReceiptLinks([t(1)],[r(2)],{month:'2026-11'}).matches.length,0);
 assert.equal(planReceiptLinks([t(1)],[r(2)],{isLocked:()=>true}).locked,1);
});
