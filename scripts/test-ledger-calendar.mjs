import test from 'node:test';
import assert from 'node:assert/strict';
import {ledgerMonth,summarizeLedgerMonth} from '../ledger-calendar.mjs';

test('month navigation crosses the year boundary and validates date keys',()=>{
    assert.equal(ledgerMonth('2026-12',1),'2027-01');
    assert.equal(ledgerMonth('2026-01',-1),'2025-12');
    assert.equal(ledgerMonth('2026-13'),null);
    assert.equal(ledgerMonth('1900-01',-1),null);
});
test('February leap days and independent income/expense totals reflect the transaction date',()=>{
    const model=summarizeLedgerMonth('2024-02',[
        {date:'2024-02-29',type:'income',amt:150000,cat:'월회비'},
        {date:'2024-02-29',type:'expense',amt:60000,cat:'코트 대관'},
        {date:'2024-02-29',type:'expense',amt:'20000'},
        {date:'2025-02-28',type:'income',amt:450000},
        {date:'2024-02-31',type:'income',amt:9000},
        {date:'2024-01-29',type:'income',amt:222000}
    ],[{date:"2024-02-29",title:"모던 대회"},{date:"2025-02-28",title:"다른 연도"},{date:"2024-02-31",title:"잘못된 날짜"}]);
    assert.equal(model.first,4);
    assert.equal(model.days.length,29);
    assert.deepEqual(model.days[28],{date:'2024-02-29',day:29,income:150000,expense:80000,count:3,categories:['월회비','코트 대관'],schedules:['모던 대회']});
    assert.equal(model.days[27].count,0);
    assert.equal(summarizeLedgerMonth('2025-02',[]).days.length,28);
});
