
import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveYears,archiveRoster,withdrawalsInYear,collectArchiveMetrics,duesYearOf,archiveHistoryNeedsReview } from '../member-withdrawal-archive.mjs';
import { visibleRoster } from '../roster-policy.js';
import { nextWithdrawalHistory } from '../member-history.mjs';

const legacy={id:1,name:'가회원',status:'탈회'};
const retired={id:2,name:'나회원',status:'탈회',withdrawnYear:2026,withdrawalDate:'2026-08-01',withdrawalHistory:[{date:'2026-08-01',year:2026,kind:'ordinary',reason:'개인'}]};
const returned={id:3,name:'다회원',status:'남성',withdrawalHistory:[{date:'2026-10-01',year:2026,kind:'expelled',reason:'비공개'},{date:'2027-02-03',year:2027,kind:'ordinary',reason:''}]};
const active={id:4,name:'가회원',status:'남성'};
const members=[legacy,retired,returned,active];
const score=(desc,m)=>desc.includes(m.name)?m.name.length:-1;
const paid=t=>t.cat==='월회비'?[Number(t.desc.match(/\d+/)?.[0])-1]:[];
test('annual default roster hides prior withdrawals while archive retains originals and returned members',()=>{
    assert.deepEqual(visibleRoster(members,2027).map(m=>m.id),[3,4]);
    assert.deepEqual(archiveYears(members),[2027,2026]);
    assert.deepEqual(archiveRoster(members,2026).map(m=>m.id),[1,2,3]);
    assert.deepEqual(archiveRoster(members,2027).map(m=>m.id),[3]);
    assert.equal(archiveRoster(members,2026,'나')[0].id,2);
    assert.equal(withdrawalsInYear(returned,2026)[0].reason,'비공개');
});
test('legacy undated withdrawal preserved when the member rejoins',()=>{
    const history=nextWithdrawalHistory(legacy,{status:'남성'});
    assert.equal(history[0].year,2026);
    assert.equal(archiveRoster([{...legacy,status:'남성',withdrawalHistory:history}],2026).length,1);
});
test('historical records isolate years, IDs, ambiguous names and exclude unknown amounts',()=>{
    const tx=[{type:'income',cat:'월회비',memberId:'2',date:'2026-03-01',desc:'3월',amt:40000},
        {type:'income',cat:'찬조금',memberId:'2',date:'2026-04-01',desc:'찬조',amt:10000},
        {type:'income',cat:'월회비',memberId:'2',date:'2027-01-01',desc:'1월',amt:40000},
        {type:'income',cat:'월회비',date:'2026-01-01',desc:'가회원 1월',amt:40000},
        {type:'income',cat:'월회비',memberId:'999',date:'2026-01-01',desc:'나회원 1월',amt:40000},
        {type:'income',cat:'월회비',date:'2026-05-01',desc:'다회원 5월',amt:40000}];
    const before=JSON.stringify([members,tx]);
    const result=collectArchiveMetrics(members,tx,2026,paid,score);
    assert.equal(result.get(retired).dues,40000);
    assert.equal(result.get(retired).donation,10000);
    assert.deepEqual(result.get(retired).paid,[false,false,true,false,false,false,false,false,false,false,false,false]);
    assert.equal(result.get(legacy).dues,0);assert.equal(result.get(active).ambiguous,true);
    assert.equal(result.get(returned).dues,40000);
    assert.equal(result.get(retired).transactions.length,2);
    assert.equal(JSON.stringify([members,tx]),before);
    assert.equal(collectArchiveMetrics(members,tx,2027,paid,score).get(retired).dues,40000);
});


test('explicit dues attribution handles prepayment and late payment without changing ledger amounts',()=>{
    const prepaid={memberId:'2',type:'income',cat:'월회비',date:'2026-12-30',desc:'2027년 1월 회비',amt:40000};
    const late={memberId:'2',type:'income',cat:'월회비',date:'2027-01-03',desc:'2026년 12월 회비',amt:40000};
    const ambiguous={memberId:'2',type:'income',cat:'월회비',date:'2027-01-03',desc:'2026년 12월 2027년 1월',amt:80000};
    const extract=t=>[Number(t.desc.match(/(\d+)월/)?.[1])-1];
    assert.equal(duesYearOf(prepaid),2027);assert.equal(duesYearOf(late),2026);assert.equal(duesYearOf(ambiguous),0);
    const past=collectArchiveMetrics(members,[prepaid,late,ambiguous],2026,extract,score).get(retired);
    assert.equal(past.dues,40000);assert.equal(past.paid[11],true);assert.equal(past.paid[0],false);
    assert.equal(past.transactions[1].countedInLedger,false);
    const next=collectArchiveMetrics(members,[prepaid,late,ambiguous],2027,extract,score).get(retired);
    assert.equal(next.dues,120000);assert.equal(next.paid[0],true);assert.equal(next.paid[11],false);assert.equal(next.ambiguous,true);
});
test('conflicting current withdrawal date never creates a fabricated duplicate event',()=>{
    const changed={...retired,withdrawalDate:'2027-05-01',withdrawnYear:2027};
    assert.equal(withdrawalsInYear(changed,2026).length,1);
    assert.equal(withdrawalsInYear(changed,2027).length,0);
    assert.equal(archiveHistoryNeedsReview(changed),true);
    assert.equal(archiveHistoryNeedsReview(retired),false);
});
