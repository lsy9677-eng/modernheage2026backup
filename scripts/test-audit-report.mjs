import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canManage, canManageMatch, canSignAudit, canViewSignedAudits, resolveRole, getAuditIdentity } from '../access-policy.js';
import { auditReportInput, hashAuditReport, selectAuditApproval, auditSignaturePoint } from '../audit-report.js';

test('Auditor grant requires matching sign-in and never becomes a manager', () => {
    const user = { uid: 'test-auditor', email: 'audit@example.test' };
    assert.equal(resolveRole(user, { role:'auditor', email:user.email }), 'auditor');
    assert.equal(resolveRole(user, { role:'auditor', email:'other@example.test' }), 'pending');
    assert.equal(resolveRole(user, { role:'revoked', email:user.email }), 'pending');
    const grant = { role:'auditor', email:user.email, name:'테스트 감사' };
    assert.deepEqual(getAuditIdentity({...user,emailVerified:false},grant), {uid:user.uid,email:user.email,name:grant.name});
    const kakao={uid:'kakao-test'};
    const kakaoGrant={...grant,email:''};
    assert.deepEqual(getAuditIdentity(kakao,kakaoGrant), {uid:kakao.uid,email:undefined,name:grant.name});
    assert.equal(getAuditIdentity(kakao),null);
    assert.equal(getAuditIdentity(kakao,grant),null);
    assert.equal(getAuditIdentity(kakao,{...kakaoGrant,name:''}),null);
    assert.equal(getAuditIdentity(kakao,{...kakaoGrant,role:'revoked'}),null);
    assert.deepEqual(getAuditIdentity({...user, emailVerified:true}, grant), {uid:user.uid, email:user.email, name:grant.name});
    assert.equal(canManage('auditor'), false);
    assert.equal(canManageMatch('auditor'), false);
    assert.equal(canViewSignedAudits('auditor'), true);
    for (const role of ['owner', 'treasurer', 'director', 'visitor', 'pending']) assert.equal(canSignAudit(role), false);
});

test('Audit hash is order-stable, distinct by year and invalidated by changed transactions', async () => {
    const a = { id:1, date:'2026-01-05', cat:'회비', amt:30000, type:'income' };
    const b = { id:2, date:'2026-11-20', cat:'시설', amt:20000, type:'expense' };
    const c = { ...a, id:3, date:'2025-12-12' };
    const hash = await hashAuditReport(auditReportInput('2026', [a,b,c]));
    assert.match(hash, /^[a-f0-9]{64}$/);
    assert.equal(hash, await hashAuditReport(auditReportInput('2026', [b,a])));
    assert.notEqual(hash, await hashAuditReport(auditReportInput('2026', [{...a, amt:1},b,c])));
    assert.notEqual(hash, await hashAuditReport(auditReportInput('2025', [a,b,c])));
});

test('Only valid signatures for the current report are presented', () => {
    const valid = { checked:true, name:'감사', sig:'data:image/png;base64,AAAB', signedAt:123, reportHash:'correct' };
    const list = { first:valid, second:{ ...valid, name:'두 번째', signedAt:124 }, third:{ ...valid, signedAt:999, reportHash:'stale' } };
    assert.equal(selectAuditApproval(list, 'correct', 'first').name, '감사');
    assert.equal(selectAuditApproval(list, 'correct').name, '두 번째');
    assert.equal(selectAuditApproval(list, 'other'), null);
    assert.equal(selectAuditApproval({ bad:{...valid, sig:'javascript:bad'} }, 'correct'), null);
});

test('Signature pointer coordinates scale for phone and report viewport', () => {
    const canvas = { width:180, height:90, getBoundingClientRect:()=>({ left:10, top:20, width:360, height:180 }) };
    assert.deepEqual(auditSignaturePoint(canvas, {clientX:190, clientY:110}), {x:90,y:45});
});

test('Settings supply auditor role and UI sends signatures only to the separate path', () => {
    const settings = readFileSync(new URL('../settings-view.js', import.meta.url), 'utf8');
    const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.equal([...settings.matchAll(/<option value="auditor">/g)].length, 1);
    assert.match(settings, /id="staffRole"[^\n]*<option value="auditor">/);
    assert.doesNotMatch(settings, /id="roleRequestForm"[^\n]*<option value="auditor">/);
    assert.match(settings, /id="auditorReportShortcut"/);
    assert.doesNotMatch(settings, /verifyAuditEmailActions/);
    const save = source.split('window.saveAuditData = async () => {')[1].split('window.setUnpaidSort')[0];
    assert.match(save, /!auditCanEdit\(\)/);
    assert.match(save, /if \(!signatureDrawn\)/);
    assert.match(save, /await set\(ref\(db, `auditReports\/\$\{session.year\}\/\$\{session.uid\}`\), approval\)/);
    assert.doesNotMatch(save, /saveToFirebase|members_acc|clubData|matchData/);
});
