import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approvalFields, isSheet, selectCommitteeRecord } from '../committee-audit.mjs';
const fields = {date:'2026-12-18',yes:'4',no:'0',abstain:'1',memo:' ok '};
test('only valid meeting dates and explicit nonnegative vote counts are accepted',()=>{
 assert.deepEqual(approvalFields(fields,'2026-12-19'),{date:fields.date,yes:4,no:0,abstain:1,memo:'ok'});
 for (const v of [{date:'2026-02-30'},{date:'2026-12-20'},{yes:'0'},{no:''},{no:'-1'},{yes:'1.5'},{yes:'999'}])
   assert.throws(()=>approvalFields({...fields,...v},'2026-12-19'));
});
test('approval follows only the canonical auditor and signature time',()=>{
 const records={old:{auditUid:'a',auditSignedAt:1,recordedAt:100}, other:{auditUid:'b',auditSignedAt:2,recordedAt:101}, selected:{auditUid:'a',auditSignedAt:2,recordedAt:20}};
 assert.deepEqual(selectCommitteeRecord(records,{uid:'a',signedAt:2}),records.selected);
 assert.equal(selectCommitteeRecord(records,{uid:'a',signedAt:3}),null);
});
test('only JPEG data with a bounded length can be shown and photos stay out of report/export markup',()=>{
 assert.ok(isSheet('data:image/jpeg;base64,/9j/AAAA'));
 assert.ok(!isSheet('data:image/svg+xml;base64,PHN2Zz4='));
 assert.ok(!isSheet('data:image/jpeg;base64,'+'a'.repeat(750001)));
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html, /id="auditReportPaper"[\s\S]*?<section id="committeeAuditPage"/);
 assert.match(html, /#committeeAuditPage:not\(\[hidden\]\) \{ break-before:page/);
 assert.match(html, /id="committeeAuditPrivate" class="audit-controls" data-html2canvas-ignore="true"/);
 assert.match(html, /if \(!committeeEligible\(session\) \|\| committeeBusy \|\| !files.length\) return/);
 assert.match(html, /!session.signedAudit \|\| !session.committeeCanSave/);
});
