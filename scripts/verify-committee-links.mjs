import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OWNER_EMAIL, OWNER_UID} from '../access-policy.js';
const require=createRequire(process.env.AUDIT_EMULATOR_DEPS+'/package.json');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {ref,get,set,update,serverTimestamp}=require('firebase/database');
if(!process.env.FIREBASE_DATABASE_EMULATOR_HOST?.startsWith('127.0.0.1:'))throw new Error('emulator only');
const env=await initializeTestEnvironment({projectId:'demo-modern-audit',database:{rules:readFileSync('database.rules.json','utf8')}});
const mgr=env.authenticatedContext(OWNER_UID,{email:OWNER_EMAIL}).database(), guest=env.unauthenticatedContext().database();
const account=id=>env.authenticatedContext(id).database();
const amy=account('amy-auth'), bea=account('bea-auth'), charlie=account('charlie-auth'), outsider=account('outsider-auth'), unverified=account('unverified-auth'), otherAmyAccount=account('amy-second-auth');
const id='1'.repeat(32), a='a'.repeat(48), b='b'.repeat(48), c='c'.repeat(48);
const root='committeeMotions/'+id, audience='committeeAudience/'+id, responses='committeeResponses/'+id;
const title='Synthetic only',body='Test meeting',mode='vote',expiresAt=Date.now()+3600000;
const persons=Object.fromEntries([[a,'A'],[b,'B'],[c,'C']].map(([t,name])=>[t,{name,role:'임원'}]));
const links=Object.fromEntries(Object.entries(persons).map(([t,p])=>['committeeLinks/'+t,{...p,motionId:id,title,body,mode,expiresAt}]));
const vote=(token,choice='yes')=>({...persons[token],choice,share:false,at:serverTimestamp()});
try{
 await env.clearDatabase();
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.database(), seed={};
  for(const [slot,user,memberId,name] of [['11','amy-auth','m_amy','A'],['12','bea-auth',12345,'B'],['13','charlie-auth','m_charlie','C'],['14','outsider-auth','m_outsider','D']]){
   const person={id:memberId,name,phone:'010000000'+slot};
   seed['clubData/members_acc/'+slot]={...person,role:'임원',status:'남성'};
   seed['accountAccess/memberAutoRoles/'+user]={...person,slot,checkedAt:1};
   if(user==='amy-auth')seed['accountAccess/memberAutoRoles/amy-second-auth']={...person,slot,checkedAt:1};
  }
  // A response received before login became required must remain unchanged.
  seed[responses+'/'+c]={...persons[c],choice:'no',share:false,at:1};
  await update(ref(db),seed);
 });
 const defaults='committeeStandingMembers';
 const cashier=env.authenticatedContext('cashier',{email:'cashier@example.test'}).database();
 await assertSucceeds(set(ref(mgr,'accountAccess/roles/cashier'),{
   role:'treasurer',email:'cashier@example.test',name:'총무',grantedAt:serverTimestamp(),grantedBy:OWNER_UID
 }));
 await assertFails(set(ref(mgr,defaults),{'m_amy':false}));
 await assertFails(set(ref(mgr,defaults),{'*':true}));
 await assertSucceeds(set(ref(mgr,defaults),{'m_amy':true,'m_never_signed_in':true}));
 assert.deepEqual((await assertSucceeds(get(ref(cashier,defaults)))).val(),{'m_amy':true,'m_never_signed_in':true});
 await assertFails(set(ref(cashier,defaults),{'m_charlie':true}));
 for(const actor of [guest,unverified,amy]){
   await assertFails(get(ref(actor,defaults)));
   await assertFails(set(ref(actor,defaults),{'m_amy':true}));
 }
 // Standing designation alone doesn't disclose an unrelated motion or let an unverified login submit.
 await assertFails(get(ref(amy,'committeeLinks/'+a)));
 await assertSucceeds(update(ref(mgr),{[root]:{title,body,mode,expiresAt,people:persons,createdAt:serverTimestamp(),createdBy:OWNER_UID},...links,[audience+'/m_amy']:a,[audience+'/12345']:b,[audience+'/m_charlie']:c}));
 for(const db of [guest,unverified,outsider]){
  await assertFails(get(ref(db,'committeeLinks/'+a)));
  await assertFails(get(ref(db,audience+'/m_amy')));
  await assertFails(set(ref(db,responses+'/'+a),vote(a)));
 }
 await assertFails(get(ref(amy,audience)));
 await assertFails(get(ref(amy,root)));
 assert.equal((await assertSucceeds(get(ref(amy,audience+'/m_amy')))).val(),a);
 assert.equal((await assertSucceeds(get(ref(bea,audience+'/12345')))).val(),b);
 await assertFails(set(ref(amy,audience+'/m_amy'),b));
 await assertFails(get(ref(amy,'committeeLinks/'+b)));
 await assertSucceeds(get(ref(amy,'committeeLinks/'+a)));
 await assertFails(set(ref(amy,responses+'/'+b),vote(b)));
 await assertFails(set(ref(amy,responses+'/'+a),vote(a,'signed')));
 await assertSucceeds(set(ref(amy,responses+'/'+a),vote(a)));
 assert.equal((await get(ref(amy,responses+'/'+a))).val().name,'A');
 await assertFails(get(ref(bea,responses+'/'+a)));
 await assertFails(set(ref(otherAmyAccount,responses+'/'+a),vote(a,'no')));
 await assertFails(set(ref(charlie,responses+'/'+c),vote(c,'yes')));
 assert.equal((await get(ref(mgr,responses+'/'+c))).val().choice,'no');
 await env.withSecurityRulesDisabled(async ctx=>set(ref(ctx.database(),'clubData/members_acc/12/status'),'휴회'));
 await assertFails(set(ref(bea,responses+'/'+b),vote(b)));
 await env.withSecurityRulesDisabled(async ctx=>set(ref(ctx.database(),'clubData/members_acc/12/status'),'남성'));
 await assertFails(set(ref(mgr,root+'/archivedAt'),serverTimestamp()));
 await assertFails(set(ref(mgr,root+'/title'),'retroactive edit'));
 const revision='2'.repeat(32), newToken='d'.repeat(48), newTitle='Corrected synthetic motion';
 await assertSucceeds(update(ref(mgr),{
   [root+'/closedAt']:serverTimestamp(),[root+'/archivedAt']:serverTimestamp(),
   ['committeeMotions/'+revision]:{title:newTitle,body,mode,expiresAt,people:{[newToken]:persons[b]},createdAt:serverTimestamp(),createdBy:OWNER_UID},
   ['committeeAudience/'+revision+'/12345']:newToken,
   ['committeeLinks/'+newToken]:{...persons[b],motionId:revision,title:newTitle,body,mode,expiresAt}
 }));
 assert.equal((await assertSucceeds(get(ref(bea,'committeeLinks/'+newToken)))).val().title,newTitle);
 await assertFails(get(ref(bea,'committeeLinks/'+b)));
 await assertFails(set(ref(bea,responses+'/'+b),vote(b)));
 assert.equal((await get(ref(mgr,responses+'/'+a))).val().choice,'yes');
 const purge={[root]:null,[audience]:null,[responses]:null,['committeeLinks/'+a]:null,['committeeLinks/'+b]:null,['committeeLinks/'+c]:null};
 await assertFails(set(ref(mgr,root),null));
 await assertFails(set(ref(mgr,responses),null));
 await assertFails(set(ref(mgr,audience),null));
 await assertFails(set(ref(mgr,'committeeLinks/'+a),null));
 await assertFails(update(ref(amy),purge));
 await assertSucceeds(update(ref(mgr),purge));
 for(const p of Object.keys(purge))assert.equal((await assertSucceeds(get(ref(mgr,p)))).val(),null);
 await assertFails(get(ref(amy,'committeeLinks/'+a)));
 assert.equal((await get(ref(mgr,'committeeMotions/'+revision))).val().title,newTitle);

 console.log('Committee: login, unique roster identity, numeric IDs, audience privacy, no impersonation/duplicate/anonymous submission, revision preservation, atomic manager purge, and unrelated motion preservation passed.');
}finally{await env.cleanup();}
