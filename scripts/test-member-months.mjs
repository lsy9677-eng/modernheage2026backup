import test from 'node:test';
import assert from 'node:assert/strict';
import {memberYearMonths,memberYearFullyPaid,normalizePausePeriods} from '../member-months.mjs';
import {toPublicAccountMember} from '../member-privacy.js';
const date={year:2026,month:12};
const paid=(...months)=>Array.from({length:12},(_,i)=>months.includes(i+1));
test('December join only owes December; no full payment before the entry is recorded',()=>{
 const m={joinDate:'2026-12-16',status:'남성',paid:paid(12)};
 const cells=memberYearMonths(m,date);
 assert.deepEqual(cells.map(c=>c.num),[1,2,3,4,5,6,7,8,9,10,11,12]);
 assert.deepEqual(cells.slice(0,11).map(c=>c.state),Array(11).fill('outside'));
 assert.equal(cells[11].state,'paid');
 assert.equal(memberYearFullyPaid(m,date),true);
 assert.equal(memberYearFullyPaid({...m,paid:paid()},date),false);
 assert.equal(memberYearFullyPaid({...m,joinDate:''},{...date,joinTransaction:{date:'2026-12-16'}}),true);
 assert.equal(memberYearFullyPaid({...m,joinDate:'2027-01-01'},date),false);
});
test('pause spans keep their actual calendar positions, including between paid months',()=>{
 const m={joinDate:'2026-03-02',status:'여성',pausePeriods:[{start:'2026-05',end:'2026-06'},{start:'2026-09',end:'2026-09'}],paid:paid(3,4,7,9)};
 const cells=memberYearMonths(m,{...date,unpaidMonths:['8월']});
 assert.deepEqual(cells.slice(0,9).map(c=>c.state),['outside','outside','paid','paid','pause','pause','paid','unpaid','pausedPaid']);
});
test('unknown pause dates are not guessed, and future unpaid entries are not marked overdue',()=>{
 const unknown=memberYearMonths({status:'휴회',paid:paid(2)},date);
 assert.equal(unknown[0].state,'unknown');assert.equal(unknown[1].state,'paid');
 assert.equal(unknown[11].state,'unknown');
 assert.equal(memberYearMonths({status:'휴회'}, {...date,month:10})[11].state,'future');
 const paused=memberYearMonths({status:'휴회',pausePeriods:[{start:'2026-11',end:''}],paid:paid(2)},date);
 assert.deepEqual(paused.slice(9).map(c=>c.state),['unknown','pause','pause']);
});
test('safe roster view preserves dates only, not reasons or private contact details',()=>{
 const input={id:1,phone:'01000000000',pausePeriods:[{start:'2026-06',end:'2026-07',reason:'private'},{start:'2026-09',end:'2026-08'}]};
 const pub=toPublicAccountMember(input);
 assert.equal(pub.phone,undefined);
 assert.deepEqual(pub.pausePeriods,[{start:'2026-06',end:'2026-07'}]);
 assert.deepEqual(normalizePausePeriods({3:{start:'2026-07'}}),[{start:'2026-07',end:''}]);
});
