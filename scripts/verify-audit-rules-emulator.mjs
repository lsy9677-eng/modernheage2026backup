import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OWNER_EMAIL, OWNER_UID } from '../access-policy.js';

const require = process.env.AUDIT_EMULATOR_DEPS
    ? createRequire(process.env.AUDIT_EMULATOR_DEPS + '/package.json')
    : createRequire(import.meta.url);
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { ref, get, set, serverTimestamp } = require('firebase/database');
const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if (!host?.startsWith('127.0.0.1:')) throw new Error('Need a local Realtime Database Emulator.');
const env = await initializeTestEnvironment({
    projectId:'demo-modern-audit',
    database: { rules:readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8') }
});
const login = (uid,email,verified = true) => env.authenticatedContext(uid, {email,email_verified:verified}).database();
const owner = login(OWNER_UID, OWNER_EMAIL);
const audit = login('audit', 'audit@example.test');
const another = login('another', 'another@example.test');
const unverified = login('email', 'unverified@example.test', false);
const google = env.authenticatedContext('google', {email:'google@example.test',email_verified:true}).database();
const kakao = env.authenticatedContext('kakao', {modernProvider:'kakao'}).database();
const noGrantKakao = env.authenticatedContext('other-kakao', {modernProvider:'kakao'}).database();
const noGrantSameEmail = login('another-uid','unverified@example.test',false);
const mismatch = login('audit', 'mismatch@example.test');
const treasurer = login('finance', 'finance@example.test');
const director = login('match', 'match@example.test');
const pending = login('pending', 'pending@example.test');
const guest = env.unauthenticatedContext().database();
const grant = (uid, role, email, name) => set(ref(owner, 'accountAccess/roles/' + uid), {
    role,email,name,grantedAt:serverTimestamp(),grantedBy:OWNER_UID
});
const yearPath = 'auditReports/2026';
const path = yearPath + '/audit';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ';
const record = { checked:true, name:'감사 A', sig:png, signedAt:serverTimestamp(), reportHash:'a'.repeat(64) };
try {
    await env.clearDatabase();
    for (const [uid, role, email, name] of [
        ['audit','auditor','audit@example.test','감사 A'],
        ['another','auditor','another@example.test','감사 B'],
        ['email','auditor','unverified@example.test','이메일 감사'],
        ['google','auditor','google@example.test','구글 감사'],
        ['kakao','auditor','','카카오 감사'],
        ['viewer','viewer','viewer@example.test','열람 회원'],
        ['finance','treasurer','finance@example.test','총무'],
        ['match','director','match@example.test','경기이사']
    ]) await assertSucceeds(grant(uid,role,email,name));
    await assertSucceeds(set(ref(pending,'accountAccess/requests/pending'), {
        uid:'pending',name:'테스트',email:'pending@example.test',requestedRole:'auditor',status:'pending',requestedAt:serverTimestamp()
    }));
    await assertFails(set(ref(pending,'accountAccess/roles/pending'), {role:'auditor',email:'pending@example.test',name:'test',grantedAt:serverTimestamp(),grantedBy:'pending'}));
    for (const bad of [
        { ...record, checked:false }, { ...record, name:'다른 감사' }, { ...record, signedAt:0 },
        { ...record, sig:'data:text/html;base64,AAAB' }, { ...record, reportHash:'bad' }, { ...record, extra:'unexpected' }, null
    ]) await assertFails(set(ref(audit,path),bad));
    for (const badActor of [owner,another,treasurer,director,pending,guest,mismatch,unverified,kakao,google,noGrantKakao,noGrantSameEmail,login('viewer','viewer@example.test')]) await assertFails(set(ref(badActor,path),record));
    await assertFails(set(ref(audit,'auditReports/not-a-year/audit'),record));
    await assertSucceeds(set(ref(audit,path),record));
    assert.equal((await get(ref(audit,path))).val().name,'감사 A');
    await assertSucceeds(set(ref(another,yearPath + '/another'), { ...record, name:'감사 B' }));
    for (const [actor,uid,name] of [[unverified,'email','이메일 감사'],[kakao,'kakao','카카오 감사'],[google,'google','구글 감사']]) {
        const target = yearPath + '/' + uid;
        await assertFails(set(ref(actor,target),record));
        await assertSucceeds(set(ref(actor,target),{...record,name}));
        assert.equal((await get(ref(actor,target))).val().name,name);
    }
    for (const reader of [audit,another,owner,treasurer,unverified,kakao,google]) await assertSucceeds(get(ref(reader,yearPath)));
    for (const nonReader of [guest,pending,director,mismatch,noGrantKakao,noGrantSameEmail,login('viewer','viewer@example.test')]) await assertFails(get(ref(nonReader,yearPath)));
    await assertFails(get(ref(audit,'auditReports')));
    for (const key of ['clubData/transItems/demo','clubData/receiptItems/demo','clubData/settings','clubData/members_acc','clubData/auditState','matchData/demo','matchPrivate/demo','accountingSafety/restorePoints/demo']) {
        await assertFails(set(ref(audit,key), { test:true }));
    }
    for (const key of ['clubData/members_acc','matchPrivate','accountingSafety/restorePoints','accountAccess/roles']) await assertFails(get(ref(audit,key)));
    await assertSucceeds(set(ref(treasurer,'clubData/transItems/demo'),{ test:true }));
    await assertSucceeds(set(ref(director,'matchData/demo'),{ test:true }));
    await assertFails(set(ref(treasurer,'matchData/demo'),{ test:true }));
    await assertFails(set(ref(director,'clubData/transItems/demo'),{ test:true }));
    const hash = 'a'.repeat(64);
    const committee = `auditCommittee/2026/${hash}`;
    const auditSignedAt = (await get(ref(owner,path))).val().signedAt;
    const decision = { auditUid:'audit', auditSignedAt, date:'2026-12-18', yes:4,no:0,abstain:1,
        recordedBy:'finance', recordedAt:serverTimestamp(), sheets:{0:'data:image/jpeg;base64,/9j/QUJDREVGR0hJSktMTU5PUA=='} };
    for (const [key,change] of Object.entries({ badHash:{auditUid:'director'}, stale:{auditSignedAt:auditSignedAt-1}, noImage:{sheets:{}},
        fourthImage:{sheets:{...decision.sheets,3:decision.sheets[0]}}, badImage:{sheets:{0:'data:image/svg+xml;base64,PGh0bWw+'}},
        wrongUid:{recordedBy:'owner'}, noVotes:{yes:0}, fractional:{yes:2.5}, extra:{extra:'test'}
    })) await assertFails(set(ref(treasurer,committee+'/'+key),{...decision,...change}));
    await assertSucceeds(set(ref(treasurer,committee+'/first'),decision));
    await assertSucceeds(set(ref(owner,committee+'/second'),{...decision,recordedBy:OWNER_UID}));
    await assertFails(set(ref(treasurer,committee+'/first'),decision));
    await assertFails(set(ref(treasurer,committee+'/first'),null));
    for (const reader of [owner,treasurer]) await assertSucceeds(get(ref(reader,committee)));
    for (const actor of [audit,director,pending,guest]) {
        await assertFails(get(ref(actor,committee)));
        await assertFails(set(ref(actor,committee+'/denied'),decision));
    }
    await assertSucceeds(grant('audit','revoked','audit@example.test','감사 A'));
    await assertFails(get(ref(audit,yearPath)));
    await assertFails(set(ref(audit,path),record));
    await assertSucceeds(grant('kakao','revoked','','카카오 감사'));
    await assertFails(get(ref(kakao,yearPath)));
    await assertFails(set(ref(kakao,yearPath+'/kakao'),{...record,name:'카카오 감사'}));
    console.log('Audit database rules pass: approved grant, signed report, role isolation, denial, and revocation.');
} finally {
    await env.cleanup();
}
