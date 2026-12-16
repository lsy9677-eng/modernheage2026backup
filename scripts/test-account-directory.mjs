import assert from 'node:assert/strict';
import test from 'node:test';
import {directoryRows,sessionLogin} from '../account-directory.mjs';
import {projectProofs,onRequestPost} from '../functions/api/membership/directory.js';
import {OWNER_UID} from '../access-policy.js';
test('Recognizes only signed known login method and auth timestamp',()=>{
 assert.deepEqual(sessionLogin({signInProvider:'google.com',claims:{auth_time:123456,email:'test@example.invalid'}}),{method:'google',at:123456000,email:'test@example.invalid'});
 assert.deepEqual(sessionLogin({signInProvider:'custom',claims:{auth_time:123456,modernProvider:'kakao'}}),{method:'kakao',at:123456000,email:''});
 assert.equal(sessionLogin({signInProvider:'custom',claims:{auth_time:123456,modernProvider:'other'}}),null);
});
test('Owner, automatic roles, revoked and unconfirmed records stay distinct',()=>{
 const items=directoryRows({ownerUid:'owner',roles:{blocked:{role:'revoked',name:'Blocked',email:''}},logins:{user:{google:{at:20,email:'a@b.invalid'},email:{at:10,email:'a@b.invalid'}}},members:{user:{id:'m_1',name:'A'},blocked:{id:'m_2',name:'B'},inactive:{id:'m_3',name:'C'}},roster:[{id:'m_1',name:'A',status:'남성'},{id:'m_2',name:'B',status:'남성'},{id:'m_3',name:'C',status:'휴회'}]});
 const by=Object.fromEntries(items.map(entry=>[entry.uid,entry]));
 assert.equal(items[0].state,'owner');assert.equal(by.user.state,'auto');assert.equal(by.blocked.state,'revoked');assert.equal(by.inactive.state,'inactive');
 assert.equal(by.user.lastMethod,'Google');assert.equal(by.user.lastAt,20);assert.equal(by.blocked.emailKnown,false);
});
test('API summary never includes phone, slot, or bearer token',()=>{
 const p=projectProofs({signedUser:{id:123,name:'테스트',phone:'01012345678',slot:'7',checkedAt:4}});
 assert.equal(JSON.stringify(p),'{"signedUser":{"id":"123","name":"테스트"}}');
});
test('Directory request requires owner authorization and returns projected data only',async()=>{
 const request=()=>new Request('https://modern-app.pages.dev/api/membership/directory',{method:'POST',headers:{origin:'https://modern-app.pages.dev',authorization:'Bearer aaa.bbb.ccc'}});
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async ()=>Response.json({users:[{localId:'someone-else'}]});
  assert.equal((await onRequestPost({request:request()})).status,403);
  let calls=0;
  globalThis.fetch=async url=>{
   calls++;
   if(String(url).includes('accounts:lookup'))return Response.json({users:[{localId:OWNER_UID}]});
   assert.equal(new URL(url).searchParams.get('limitToFirst'),'100');
   return Response.json({historic:{id:'m_historic',name:'기존 회원',phone:'01012345678'}});
  };
  const res=await onRequestPost({request:request()});assert.equal(res.status,200);
  assert.equal(calls,2);
  assert.deepEqual(await res.json(),{members:{historic:{id:'m_historic',name:'기존 회원'}},partial:false});
 }finally{globalThis.fetch=original;}
});

test('Role badges distinguish app privileges from confirmed positions in the roster',async()=>{
 const {directoryCategory}=await import('../account-directory.mjs');
 const {head, advisor, audit, missed, blocked}=Object.fromEntries(directoryRows({
  roles:{blocked:{role:'revoked'},missed:{role:'viewer',name:'Chair'}},
  members:{head:{id:1,name:'Chair'},advisor:{id:2,name:'Former'},audit:{id:3,name:'Auditor'},blocked:{id:1,name:'Chair'}},
  roster:[{id:1,name:'Chair',role:'회장',status:'남성'},{id:2,name:'Former',role:'전년회장',status:'남성'},{id:3,name:'Auditor',role:'감사',status:'남성'}]
 }).map(x=>[x.uid,x]));
 assert.equal(head.state,'auto');
 assert.equal(head.rosterRole,'회장');
 assert.equal(directoryCategory(head),'executive');
 assert.equal(directoryCategory(advisor),'member');
 assert.equal(directoryCategory(audit),'audit');
 assert.equal(directoryCategory(missed),'member');
 assert.equal(directoryCategory(blocked),'other');
 assert.equal(directoryCategory({state:'auditor'}),'audit');
 assert.equal(directoryCategory({state:'director'}),'executive');
});

test('Roster-confirmed accounts leave the pending queue and get only role suggestions',async()=>{
 const {recommendedAppRole,hasRoleReview,isAccessException}=await import('../account-directory.mjs');
 const pending={status:'pending',requestedRole:'treasurer',email:''};
 const items=directoryRows({roles:{auditor:{role:'auditor',email:'audit@example.invalid'}},
  requests:{normal:pending,auditor:pending,deputy:pending,outsider:pending},
  members:{normal:{id:1,name:'회원'},auditor:{id:2,name:'감사'},deputy:{id:3,name:'부총무'}},
  roster:[{id:1,name:'회원',status:'남성'},{id:2,name:'감사',status:'여성',role:'감사'},{id:3,name:'부총무',status:'남성',role:'(부)총무'}]});
 assert.deepEqual(items.filter(isAccessException).map(m=>m.uid),['outsider']);
 const deputy=items.find(x=>x.uid==='deputy');
 assert.equal(deputy.state,'auto');
 assert.equal(recommendedAppRole(deputy),'ledgerEditor');
 assert.equal(hasRoleReview(deputy),true);
 assert.equal(hasRoleReview(items.find(x=>x.uid==='auditor')),false);
 assert.equal(recommendedAppRole({...deputy,state:'revoked'}),'');
 assert.equal(recommendedAppRole({...deputy,rosterRole:'전임총무'}),'');
});
