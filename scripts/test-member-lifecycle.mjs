import test from 'node:test';
import assert from 'node:assert/strict';
import {memberDate,exactPausePeriods,validateDatedPauses,elapsedPauseDays,memberLifecycleLines,pauseMonthsFromDates,withdrawalYear} from '../member-lifecycle.mjs';
import {toPublicAccountMember} from '../member-privacy.js';
import {visibleRoster} from '../roster-policy.js';
import {memberYearMonths} from '../member-months.mjs';
test('Korean calendar dates handle leap years and compute elapsed days without clock time',()=>{
 assert.equal(memberDate('2026-02-29'),'');
 assert.equal(memberDate('2028-02-29'),'2028-02-29');
 assert.equal(elapsedPauseDays('2026-12-17','2026-12-17'),0);
 assert.equal(elapsedPauseDays('2026-12-31','2027-01-02'),2);
 assert.equal(elapsedPauseDays('2026-02-29','2026-03-01'),null);
});
test('Open pause and actual return cannot overlap, and an active member has no unresolved scheduled return',()=>{
 const today='2026-12-17';
 assert.throws(()=>validateDatedPauses([{startDate:'2026-12-18',returnDate:''}],{status:'휴회',today}),/오늘/);
 assert.throws(()=>validateDatedPauses([{startDate:'2026-12-13',returnDate:''},{startDate:'2026-12-15',returnDate:''}],{status:'휴회',today}),/겹칩니다/);
 assert.throws(()=>validateDatedPauses([{startDate:'2026-12-09',returnDate:'2026-12-20'}],{status:'여성',today}),/실제 복귀일/);
 assert.equal(validateDatedPauses([{startDate:'2026-12-09',returnDate:'2026-12-17'}],{status:'여성',today}).length,1);
});
test('Known pause duration and planned return display without assuming a day for legacy data',()=>{
 const today='2026-12-17',m={status:'휴회',pauseDatePeriods:[{startDate:'2026-12-09',returnDate:'2027-01-01'}]};
 assert.deepEqual(memberLifecycleLines(m,today),['2026-12-09부터 · 8일 경과','복귀 예정 · 2027-01-01']);
 assert.deepEqual(pauseMonthsFromDates(m.pauseDatePeriods),[{start:'2026-12',end:'2026-12'}]);
 assert.match(memberLifecycleLines({...m,status:'남성'},today)[0],/최근 복귀/);
 assert.deepEqual(memberLifecycleLines({status:'휴회',pausePeriods:[{start:'2026-01'}]},today),['휴회 시작월 2026-01 · 상세일 미등록']);
 assert.match(memberLifecycleLines({status:'휴회'},today)[0],/미등록/);
 assert.equal(memberYearMonths({...m,pausePeriods:[{start:'2026-12',end:''}]},{year:2027,month:2})[0].state,'unknown');
});
test('Retirement year is explicit and old records stay in storage for archive review',()=>{
 const prev={id:1,status:'탈회',withdrawalDate:'2025-04-01',withdrawnYear:2025};
 const current={id:2,status:'탈회',withdrawalDate:'2026-12-15',withdrawnYear:2026};
 const rows=[prev,current];
 assert.deepEqual(visibleRoster(rows,2026),[current]);
 assert.deepEqual(rows.filter(m=>withdrawalYear(m)===2025),[prev]);
 assert.equal(memberLifecycleLines(prev,'2026-12-17')[0],'탈회일 2025-04-01');
});
test('Authenticated roster projection includes date fields only, not private contact or pause reason',()=>{
 const p=toPublicAccountMember({id:1,phone:'01000000000',spouse:'숨김',status:'탈회',withdrawalDate:'2026-05-06',pauseDatePeriods:[{startDate:'2026-01-01',returnDate:'2026-03-01',reason:'숨김'}]});
 assert.deepEqual(p,{id:1,status:'탈회',withdrawalDate:'2026-05-06',pauseDatePeriods:[{startDate:'2026-01-01',returnDate:'2026-03-01'}]});
 assert.deepEqual(exactPausePeriods([{startDate:'2026-04-18',returnDate:'2026-04-01'}]),[]);
});
