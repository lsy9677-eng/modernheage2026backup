import test from 'node:test';
import assert from 'node:assert/strict';
import {toPublicAccountMember} from '../member-privacy.js';
import {withdrawalHistory,nextWithdrawalHistory,privateReason,redactRosterReasons,rosterIdentityMatches} from '../member-history.mjs';
import {directoryRows} from '../account-directory.mjs';

test('Withdrawal kinds, dates and reasons survive re-admission and subsequent exits',()=>{
    const first=nextWithdrawalHistory(null,{status:'탈회',date:'2026-09-17',kind:'expelled',reason:'비공개 기록'});
    assert.deepEqual(first,[{date:'2026-09-17',year:2026,kind:'expelled',reason:'비공개 기록'}]);
    const returned=nextWithdrawalHistory({status:'탈회',withdrawalHistory:first},{status:'남성'});
    assert.deepEqual(returned,first);
    const second=nextWithdrawalHistory({status:'남성',withdrawalHistory:returned},{status:'탈회',date:'2027-02-09',kind:'ordinary',reason:'자진 탈회'});
    assert.equal(second.length,2);
    assert.equal(second[0].kind,'expelled');
    assert.equal(second[1].kind,'ordinary');
    assert.equal(nextWithdrawalHistory({status:'탈회',withdrawalHistory:second},{status:'탈회',date:'2027-02-10',kind:'ordinary'}).length,2);
    assert.deepEqual(withdrawalHistory({status:'탈회',withdrawnYear:2026}),[{date:'',year:2026,kind:'',reason:''}]);
});
test('Reasons and disciplinary types are not present in the regular roster or browser cache',()=>{
    const m={id:1,status:'탈회',withdrawalDate:'2026-12-17',withdrawalHistory:[{kind:'expelled',reason:'제명 사유 비공개'}],
      pauseDatePeriods:[{startDate:'2026-04-01',returnDate:'2026-08-02',reason:'휴회 사유 비공개'}],
      pausePeriods:[{start:'2025-12',end:'2026-01',reason:'이전 휴회 이유'}]};
    for(const projected of [toPublicAccountMember(m),redactRosterReasons(m)]){
      assert.match(JSON.stringify(projected),/2026-04-01/);
      assert.doesNotMatch(JSON.stringify(projected),/reason|withdrawalHistory|expelled|사유|이유/);
    }
    assert.equal(privateReason('x'.repeat(500)).length,400);
});
test('A prior record is only identified by both hand-entered name and the phone, or earlier confirmed account ID',()=>{
    const records=[{id:1,name:'동 명인',phone:'010-1234-5678'},{id:2,name:'동명인',phone:'01012340000'}];
    assert.equal(rosterIdentityMatches(records,'동명인','+82-10-1234-5678')[0].id,1);
    assert.deepEqual(rosterIdentityMatches(records,'동명인',''),[]);
    assert.deepEqual(rosterIdentityMatches(records,'다른 회원','01012345678'),[]);
    assert.equal(rosterIdentityMatches([...records,records[0]],'동명인','01012345678').length,2);
    const by=directoryRows({members:{known:{id:1,name:'동 명인'},incorrect:{id:2,name:'다른 사람'}},roster:records});
    assert.equal(by.find(x=>x.uid==='known').rosterMemberId,'1');
    assert.equal(by.find(x=>x.uid==='incorrect').rosterMemberId,'');
});
