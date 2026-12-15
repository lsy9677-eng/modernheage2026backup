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
const id='1'.repeat(32), a='a'.repeat(48), b='b'.repeat(48), c='c'.repeat(48);
const title='Synthetic only',body='Test meeting',mode='vote',expiresAt=Date.now()+3600000;
const persons=Object.fromEntries([[a,'A'],[b,'B'],[c,'C']].map(([t,name])=>[t,{name,role:'임원'}]));
const links=Object.fromEntries(Object.entries(persons).map(([t,p])=>['committeeLinks/'+t,{...p,motionId:id,title,body,mode,expiresAt}]));
const vote=(token,choice='yes')=>({...persons[token],choice,share:false,at:serverTimestamp()});
try{
 await env.clearDatabase();
 await assertSucceeds(update(ref(mgr),{['committeeMotions/'+id]:{title,body,mode,expiresAt,people:persons,createdAt:serverTimestamp(),createdBy:OWNER_UID},...links}));
 await assertFails(get(ref(guest,'committeeLinks')));
 await assertFails(get(ref(guest,'committeeMotions/'+id)));
 await assertSucceeds(get(ref(guest,'committeeLinks/'+a)));
 await assertFails(set(ref(guest,'committeeResponses/'+id+'/'+b),vote(a)));
 await assertFails(set(ref(guest,'committeeResponses/'+id+'/'+a),vote(a,'signed')));
 await assertSucceeds(set(ref(guest,'committeeResponses/'+id+'/'+a),vote(a)));
 await assertFails(get(ref(guest,'committeeLinks/'+a)));
 await assertFails(get(ref(guest,'committeeResponses/'+id+'/'+a)));
 await assertFails(set(ref(guest,'committeeResponses/'+id+'/'+a),vote(a,'no')));
 await assertSucceeds(set(ref(guest,'committeeResponses/'+id+'/'+b),vote(b,'abstain')));
 assert.equal((await get(ref(mgr,'committeeResponses/'+id))).val()[b].choice,'abstain');
 const original='committeeMotions/'+id;
 const replacement='2'.repeat(32), nextToken='d'.repeat(48);
 await assertFails(set(ref(guest,original+'/archivedAt'),serverTimestamp()));
 await assertFails(set(ref(mgr,original+'/archivedAt'),serverTimestamp()));
 await assertFails(set(ref(mgr,original+'/title'),'retroactive edit'));
 await assertFails(set(ref(mgr,original),null));
 await assertSucceeds(update(ref(mgr),{
   [original+'/closedAt']:serverTimestamp(),[original+'/archivedAt']:serverTimestamp(),
   ['committeeMotions/'+replacement]:{title:'New revision',body,mode,expiresAt,people:{[nextToken]:persons[c]},createdAt:serverTimestamp(),createdBy:OWNER_UID},
   ['committeeLinks/'+nextToken]:{...persons[c],motionId:replacement,title:'New revision',body,mode,expiresAt}
 }));
 assert.equal((await get(ref(mgr,original))).val().title,title);
 assert.equal((await get(ref(mgr,'committeeResponses/'+id))).val()[b].choice,'abstain');
 assert.equal((await get(ref(guest,'committeeLinks/'+nextToken))).val().title,'New revision');
 await assertFails(set(ref(mgr,original+'/archivedAt'),null));
 await assertFails(get(ref(guest,'committeeLinks/'+c)));
 await assertFails(set(ref(guest,'committeeResponses/'+id+'/'+c),vote(c)));
 console.log('Committee: manager creates, token-only anonymous reply, privacy, one response, and close gate passed.');
}finally{await env.cleanup();}
