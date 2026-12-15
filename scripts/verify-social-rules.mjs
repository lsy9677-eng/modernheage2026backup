import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { OWNER_UID, OWNER_EMAIL } from '../access-policy.js';
const require = createRequire(process.env.AUDIT_EMULATOR_DEPS + '/package.json');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { ref, get, set, serverTimestamp } = require('firebase/database');
if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST?.startsWith('127.0.0.1:')) throw Error('Emulator only');
const env = await initializeTestEnvironment({projectId:'demo-modern-audit',database:{rules:readFileSync('database.rules.json','utf8')}});
const ctx = (uid, email) => env.authenticatedContext(uid, email === undefined ? {} : {email}).database();
const owner = ctx(OWNER_UID,'owner-linked@example.test'), google = ctx('google','google@example.test'), kakao = ctx('kakao'), sameEmail = ctx('fakeowner',OWNER_EMAIL), anonymous = env.unauthenticatedContext().database();
const read = (db, path) => get(ref(db,path));
const write = (db, path, value) => set(ref(db,path),value);
const ledger = 'clubData/transItems';
const role = 'accountAccess/roles/kakao';
const request = 'accountAccess/requests/kakao';
const grant = name => ({role:name,email:'',name:'테스트',grantedBy:OWNER_UID,grantedAt:serverTimestamp()});
try {
 await env.clearDatabase();
 for(const db of [anonymous, google, kakao, sameEmail]) {
  await assertFails(read(db,ledger));
  await assertFails(read(db,'accountingSafety/liveMirror'));
  await assertFails(read(db,'accountAccess/requests'));
 }
 await assertFails(write(kakao,role,grant('viewer')));
 await assertFails(write(kakao,request,{uid:'kakao',email:'spoof@example.test',status:'pending',requestedRole:'viewer',name:'테스트',requestedAt:serverTimestamp()}));
 await assertSucceeds(write(kakao,request,{uid:'kakao',email:'',status:'pending',requestedRole:'viewer',name:'테스트',requestedAt:serverTimestamp()}));
 await assertSucceeds(read(owner,request));
 await assertSucceeds(write(owner,role,grant('viewer')));
 await assertSucceeds(read(kakao,ledger));
 await assertFails(write(kakao,ledger+'/fake',{test:true}));
 await assertFails(read(kakao,'clubData/members_acc'));
 await assertSucceeds(write(owner,role,grant('revoked')));
 await assertFails(read(kakao,ledger));
 await assertSucceeds(read(owner,ledger));
 await assertSucceeds(read(anonymous,'matchData'));
 console.log('Role boundaries, linked owner identity, email-less applicant, approval and revocation passed.');
} finally { await env.cleanup(); }
