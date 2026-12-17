import test from 'node:test';
import assert from 'node:assert/strict';
import {ledgerMonth,summarizeLedgerMonth,koreaLedgerHoliday,calendarBirthdays,ledgerTotals,ledgerPeriodLabel} from '../ledger-calendar.mjs';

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
    assert.deepEqual(model.days[28],{date:'2024-02-29',day:29,income:150000,expense:80000,count:3,categories:['월회비','코트 대관'],schedules:['모던 대회'],birthdays:[]});
    assert.equal(model.days[27].count,0);
    assert.equal(summarizeLedgerMonth('2025-02',[]).days.length,28);
});

test('official holiday labels distinguish alternate holidays and ordinary weekend dates',()=>{
    assert.equal(koreaLedgerHoliday('2026-12-25'),'성탄절');
    assert.equal(koreaLedgerHoliday('2026-05-01'),'노동절');
    assert.equal(koreaLedgerHoliday('2026-07-17'),'제헌절');
    assert.equal(koreaLedgerHoliday('2026-02-16'),'설 연휴');
    assert.equal(koreaLedgerHoliday('2026-02-19'),'');
    assert.equal(koreaLedgerHoliday('2027-02-09'),'설날 대체공휴일');
    assert.equal(koreaLedgerHoliday('2027-07-19'),'제헌절 대체공휴일');
    assert.equal(koreaLedgerHoliday('2026-12-19'),'');
});
test('birthday entries respect the viewed month and leap-day validity',()=>{
    const members=[{name:'테스트 A',birthday:'2000-02-29'},{name:'테스트 B',birthday:'1990-02-22'},{name:'테스트 C',birthday:'1995-03-01'}];
    const  leap=summarizeLedgerMonth('2024-02',[],[],calendarBirthdays('2024-02',members));
    assert.deepEqual(leap.days.at(-1).birthdays,['테스트 A']);
    const normal=summarizeLedgerMonth('2026-02',[],[],calendarBirthdays('2026-02',members));
    assert.deepEqual(normal.days.flatMap(x=>x.birthdays),['테스트 B']);
});

test('month scope labels identify contiguous and noncontiguous months and have an explicit year',()=>{
    assert.equal(ledgerPeriodLabel([]),'전체 기간');
    assert.equal(ledgerPeriodLabel(['2027-01']),'2027년 1월');
    assert.equal(ledgerPeriodLabel(['2026-03','2026-01','2026-02']),'2026년 1~3월');
    assert.equal(ledgerPeriodLabel(['2026-01','2026-03']),'2026년 1·3월');
    assert.deepEqual(ledgerTotals([{type:'income',amt:'40000'},{type:'expense',amt:12000},{type:'expense',amt:'500'}]),{income:40000,expense:12500,net:27500});
});
