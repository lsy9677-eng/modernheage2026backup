import {ledgerTotals} from '../ledger-calendar.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildLedgerBalances,compareLedgerNewestFirst} from '../ledger-balances.mjs';
const row=(id,date,type,amt,cat)=>({id,date,type,amt,cat});

test('each new balance is after the transaction; same-day order follows the creation ID',()=>{
    const a=row(1,'2025-12-31','income',35000,'전년도 이월금');
    const b=row(8,'2026-01-01','income',12000);
    const c=row(10,'2026-01-01','expense',7290);
    const d=row(7,'2026-01-02','expense',1000);
    const rows=[c,a,d,b];
    const balances=buildLedgerBalances(rows);
    assert.deepEqual([...rows].sort(compareLedgerNewestFirst).map(x=>balances.get(x)),[38710,39710,47000,35000]);
    assert.deepEqual(rows,[c,a,d,b]);
});
test('month/search/receipt and page filtering do not affect displayed balance',()=>{
    const a=row(1,'2026-01-01','income','25000'), b=row(2,'2026-02-01','expense',5000);
    const c=row(3,'2026-02-02','expense',31000),d=row(4,'2026-02-03','income',11000);
    const rows=[a,b,c,d], balances=buildLedgerBalances(rows);
    const view=rows.filter(x=>x.date.startsWith('2026-02')&&x.type==='expense').sort(compareLedgerNewestFirst);
    assert.equal(balances.get(view[0]),-11000);
    assert.equal(balances.get(view[1]),20000);
    assert.equal(balances.get(d),0);
    const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
    assert.match(html,/buildLedgerBalances\(window\.trans\)/);
    assert.match(html,/balances\?\.get\(t\)/);
});
test('a backdated edit or deletion recalculates later balances without writing transactions',()=>{
    const old=row(2,'2026-01-02','income',40000),current=row(1,'2026-01-03','expense',5000);
    assert.equal(buildLedgerBalances([current,old]).get(current),35000);
    assert.equal(buildLedgerBalances([current,{...old,amt:80000}]).get(current),75000);
    assert.equal(buildLedgerBalances([current]).get(current),-5000);
});
test('invalid or missing records do not fabricate a balance',()=>{
    assert.equal(buildLedgerBalances([row(1,'2026-01-02','expense','')]),null);
    assert.equal(buildLedgerBalances([row(1,'','expense',10)]),null);
    assert.equal(buildLedgerBalances([row(1,'2026-01-02','transfer',10)]),null);
    assert.equal(buildLedgerBalances([]).size,0);
});

test('ledger renders income on the left, expenses in the middle and balance last without moving receipt actions',async()=>{
    const vm=await import('node:vm');
    const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
    const code=html.slice(html.indexOf('let ledgerCalendarMonth='),html.indexOf('window.goLedgerPage ='));
    const a={...row(1,'2026-01-01','income',80000,'회비'),desc:'수입 예시'};
    const b={...row(2,'2026-01-02','expense',20000,'기타지출'),desc:'지출 예시'};
    const types=[];
    const el=Object.fromEntries(['ledgerSearch','ledgerList','ledgerSummary','ledgerBalanceHint'].map(id=>[id,{innerHTML:'',value:'',appendChild(node){types.push(node.dataset.ledgerType);this.innerHTML+=node.innerHTML;}}]));
    const context={
        window:{trans:[a,b],selectedMonths:new Set(['all']),selectedCats:new Set(['all']),curLedgerPage:1},
        document:{getElementById:id=>el[id],createElement:()=>({style:{},dataset:{}})},
        formatKoreaISODate:()=>"2026-12-17",escapeHtmlText:x=>String(x||""),receiptsReady:true,ITEMS_PER_PAGE:20,buildLedgerBalances,compareLedgerNewestFirst,ledgerTotals,
        getReceiptForTransaction:id=>id===2?{id:3}:null,formatStandard:x=>x.toLocaleString('ko-KR')+'원'
    };
    const auditPolicy=html.slice(html.indexOf('const AUDITED_THROUGH ='),html.indexOf('const isAuditedDate =')).trim()+'\n'+html.match(/^const isAuditedDate =[^\r\n]+/m)[0];
    vm.runInNewContext(auditPolicy+'\n'+code+'\nwindow.renderLedger()',context);
    assert.deepEqual(types,['expense','income']);
    const out=el.ledgerList.innerHTML;
    const [expense,income]=out.split('<div class="ledger-amount-grid">').slice(1);
    for(const rendered of [expense,income])
        assert.match(rendered,/>수입<\/span>[\s\S]*?>지출<\/span>[\s\S]*?>거래 후 잔액<\/span>/);
    assert.match(expense,/value empty">—[\s\S]*?value expense">−20,000원[\s\S]*?value balance">60,000원/);
    assert.match(income,/value income">\+80,000원[\s\S]*?value empty">—[\s\S]*?value balance">80,000원/);
    assert.match(expense,/viewLinkedReceipt\(2,this\)/);
    assert.match(html,/\.ledger-amount-value\.income\s*\{\s*color:var\(--income\)/);
    assert.match(html,/\.ledger-amount-value\.expense\s*\{\s*color:var\(--expense\)/);
});

test('all months shows recent trade dates first, and explicitly includes future dates on request',async()=>{
    const vm=await import('node:vm');
    const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
    const code=html.slice(html.indexOf('window.setLedgerFutureVisibility ='),html.indexOf('window.goLedgerPage ='));
    const trans=[
        {...row(999,'2026-01-16','expense',1),desc:'최근 수정된 과거'},
        {...row(100,'2027-07-18','expense',2),desc:'미래 예제'},
        {...row(10,'2026-12-17','income',20),desc:'오늘'},
        {...row(12,'2026-12-17','expense',4),desc:'같은 날 이후 등록'}
    ];
    const ids=['ledgerSearch','ledgerList','ledgerSummary','ledgerBalanceHint','ledgerFutureOption','ledgerFutureToggle','ledgerFutureLabel'];
    const el=Object.fromEntries(ids.map(id=>[id,{innerHTML:'',value:'',appendChild(node){this.innerHTML+=node.innerHTML;}}]));
    const window={trans,selectedMonths:new Set(['all']),selectedCats:new Set(['all']),curLedgerPage:1};
    const context={window,document:{getElementById:id=>el[id],createElement:()=>({style:{},dataset:{}})},
        escapeHtmlText:x=>String(x||''),receiptsReady:true,ITEMS_PER_PAGE:20,buildLedgerBalances,compareLedgerNewestFirst,ledgerTotals,
        formatKoreaISODate:()=> '2026-12-17',getReceiptForTransaction:()=>null,formatStandard:x=> x+'원'};
    context.renderLedger=()=>window.renderLedger();
    const auditPolicy=html.slice(html.indexOf('const AUDITED_THROUGH ='),html.indexOf('const isAuditedDate =')).trim()+'\n'+html.match(/^const isAuditedDate =[^\r\n]+/m)[0];
    vm.runInNewContext(auditPolicy+'\n'+code+'\nwindow.renderLedger()',context);
    const dates=()=>[...el.ledgerList.innerHTML.matchAll(/class="ti-date">(.*?)</g)].map(m=>m[1]);
    assert.deepEqual(dates(),['2026-12-17','2026-12-17','2026-01-16']);
    assert.match(el.ledgerList.innerHTML,/같은 날 이후 등록[\s\S]+오늘[\s\S]+최근 수정된 과거/);
    assert.equal(el.ledgerFutureOption.hidden,false);
    assert.equal(el.ledgerFutureLabel.textContent,'미래 날짜 1건 포함');
    assert.match(el.ledgerBalanceHint.textContent,/위 합계에는 포함/);
    const originalSummary=el.ledgerSummary.innerHTML;
    window.curLedgerPage=3;
    window.setLedgerFutureVisibility(true);
    assert.equal(window.curLedgerPage,1);
    assert.deepEqual(dates(),['2027-07-18','2026-12-17','2026-12-17','2026-01-16']);
    assert.match(el.ledgerList.innerHTML,/ledger-future-badge">미래 날짜/);
    assert.equal(el.ledgerSummary.innerHTML,originalSummary);
    window.setLedgerFutureVisibility(false);
    window.selectedMonths=new Set(['2027-07']);
    window.renderLedger();
    assert.deepEqual(dates(),['2027-07-18']);
    assert.equal(el.ledgerFutureOption.hidden,true);
    assert.equal(trans[0].date,'2026-01-16');
});
