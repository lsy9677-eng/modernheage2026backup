import assert from 'node:assert/strict';
import test from 'node:test';
import {eligibleCommitteeMembers,standingIdsFromRecord,standingMembersForMotion} from '../committee-standing.mjs';

test('standing designation uses unique active roster IDs, not login status or a name alone',()=>{
 const active={status:'남성',role:'경기이사'};
 const roster={
   1:{...active,id:1,name:'아직 로그인 안 한 임원'},
   2:{...active,id:'paused',name:'휴회',status:'휴회'},
   3:{...active,id:'left',name:'탈회',status:'탈회'},
   4:{...active,id:'former',name:'전임',role:'전년회장'},
   5:{...active,id:'dup',name:'동명이인'},
   6:{...active,id:'dup2',name:'동명이인'},
   7:{...active,id:'m_8',name:'권한 등록 후보',role:'운영위원'}
 };
 const rows=eligibleCommitteeMembers(roster);
 assert.deepEqual(rows.map(m=>m.memberId),['1','m_8']);
 const ids=standingIdsFromRecord({'1':true,paused:true,left:true,m_8:false,former:'yes','*':true});
 assert.deepEqual(standingMembersForMotion(rows,ids).map(m=>m.memberId),['1']);
 assert.deepEqual(standingMembersForMotion(rows,standingIdsFromRecord(null)),[]);
});
test('a role label or missing ID never grants a default, and an ID stays matched across role changes',()=>{
 const rows=eligibleCommitteeMembers({
   1:{status:'여성',id:1,name:'변경 후',role:'홍보이사'},
   2:{status:'남성',name:'ID 없음',role:'경기이사'},
   3:{status:'남성',id:3,name:'운영위원 미지정',role:'운영위원'}
 });
 assert.deepEqual(standingMembersForMotion(rows,new Set(['1'])),[{memberId:'1',name:'변경 후',role:'홍보이사'}]);
});
