import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const part=(start,end)=>{
    const a=html.indexOf(start),b=html.indexOf(end,a);
    assert(a>=0&&b>a);
    return html.slice(a,b);
};
const formCode=part('const receiptDraftFields =','function renderExpenseReceiptDraft')+
    part('function getLedgerCategoryCandidates','// 2026-09-23 9')+
    part('window.onDescInput = () =>','window.selectLedgerHistoryItem =')+
    part('window.addTrans = async () =>','function createFilterChips');
const fixture=(trans=[])=>{
    const saved=[],events={},visible=new Set(),cats={expense:['식대','간식','기타지출'],income:['월회비','가입비','기타수입']};
    const el=Object.fromEntries(['tDate','tCat','tAmt','tDesc','tType','smartCatRecommend','smartCatChips','acList','ledgerEntryForm','newReceiptTake','newReceiptPick','btnAdd'].map(id=>[id,{
        value:'',options:[],dataset:{},style:{},innerHTML:'',addEventListener:(event,fn)=>{events[id+event]=fn;},
        classList:{add(){visible.add(id);},remove(){visible.delete(id);}},
    }]));
    el.tType.value='expense';el.tDate.value='2026-12-08';el.tAmt.value='5000';
    el.tCat.options=cats.expense.map(value=>({value}));el.tCat.value='식대';
    const w={isAdmin:true,canEditLedger:true,members:[],trans:[...trans],ensureAccountingMonthEditable:async()=>true};
    const c={window:w,CATS:cats,document:{getElementById:id=>el[id]},normalizeLedgerKeyword:v=>v.trim(),
        escapeHtmlText:v=>v,buildLedgerHistorySuggestions:()=>[],setTimeout(){},keepExpenseWhileReceiptAttached:()=>true,
        confirmPossibleDuplicate:()=>true,confirmAmountAnomaly:()=>true,persistTransItem:async row=>saved.push(row),resetSelectedDuesMonths(){},cacheCurrentData(){},renderExpenseReceiptDraft(){},maybeComposeSmsForTrans:async()=>{},console,alert:assert.fail};
    vm.runInNewContext(formCode,c);
    return {el,visible,w,saved,choose:cat=>{el.tCat.value=cat;events.tCatchange();},
        type:val=>{el.tDesc.value=val;w.onDescInput();},blur:()=>w.applyExactLedgerCategory()};
};
const row=(desc,cat,type='expense')=>({desc,cat,type});
test('manual 기타지출 survives even an exact 간식 match and is saved unchanged',async()=>{
    const f=fixture([row('총회 과자','간식')]);
    f.choose('기타지출');f.type('총회 과자');f.blur();
    assert.equal(f.el.tCat.value,'기타지출');
    assert.match(f.el.smartCatChips.innerHTML,/간식/);
    await f.w.addTrans();
    assert.equal(f.saved[0].cat,'기타지출');
});
test('exact same-type description assigns an untouched category, but partial matches only suggest',()=>{
    const f=fixture([row('총회 과자','간식'),row('총회 과자','간식')]);
    f.type('총회');f.blur();
    assert.equal(f.el.tCat.value,'식대');
    assert.match(f.el.smartCatChips.innerHTML,/간식/);
    f.type('총회 과자');f.blur();
    assert.equal(f.el.tCat.value,'간식');
    f.type('총회 과자와 시상품');f.blur();
    assert.equal(f.el.tCat.value,'식대');
});
test('conflicting exact matches do not choose a category, and a match cannot flip expense to income',()=>{
    const f=fixture([row('후원','기타수입','income'),row('총회 비용','간식'),row('총회 비용','기타지출')]);
    f.type('후원');f.blur();assert.equal(f.el.tType.value,'expense');assert.equal(f.el.tCat.value,'식대');
    assert.doesNotMatch(f.el.smartCatChips.innerHTML,/기타수입/);
    f.type('총회 비용');f.blur();assert.equal(f.el.tCat.value,'식대');
    assert.match(f.el.smartCatChips.innerHTML,/기타지출/);
});
test('an explicitly clicked suggestion can replace the selection, but typing cannot override it again',()=>{
    const f=fixture([row('총회 과자','간식'),row('총회 비용','기타지출')]);
    f.choose('기타지출');f.type('총회 과자');
    f.w.selectSmartCategoryRecommendation({dataset:{type:'expense',cat:'간식'}});
    assert.equal(f.el.tCat.value,'간식');
    f.type('총회 비용');f.blur();
    assert.equal(f.el.tCat.value,'간식');
});
test('ledger-only actor can register an expense, then access is removed on revocation',async()=>{
    const f=fixture();
    f.w.isAdmin=false;
    f.w.canEditLedger=true;
    f.choose('기타지출'); f.type('회계 편집자 테스트');
    await f.w.addTrans();
    assert.equal(f.saved.length,1);
    f.w.canEditLedger=false;
    // The warning deliberately prevents a viewer from writing.
    await assert.rejects(f.w.addTrans(),/회계 입력 권한/);
    assert.equal(f.saved.length,1);
});
