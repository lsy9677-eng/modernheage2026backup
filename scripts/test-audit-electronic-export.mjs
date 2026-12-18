import test from 'node:test';
import assert from 'node:assert/strict';
import { auditMotionChoices, publicAuditMotion } from '../audit-electronic-export.mjs';
const id = 'a'.repeat(32);
const second = 'b'.repeat(32);
const now = Date.UTC(2026, 11, 16);
const basic = {
    title:'감사보고 승인', auditYear:'2026', mode:'vote',
    expiresAt:now+3000, closedAt:now-1000, people:{one:{},two:{},three:{},four:{}}
};
test('only closed active-revision motions from the same year or without a year are offered', () => {
    for (const patch of [{closedAt:null}, {archivedAt:now}, {auditYear:'2025'}, {mode:'bad'}]) {
        assert.deepEqual(auditMotionChoices({[id]:{...basic,...patch}}, '2026', now), []);
    }
    const result = auditMotionChoices({[id]:basic, [second]:{...basic,auditYear:'',closedAt:0,expiresAt:now-500}}, '2026', now);
    assert.deepEqual(result.map(([key])=>key), [second,id]);
});
test('aggregate contains no responses for uninvited members or personal identifiers', () => {
    const response = Object.fromEntries(['yes','no','abstain','signed','yes'].map((choice,i)=>
        [['one','two','three','four','uninvited'][i],{choice, name:'PRIVATE_NAME', memo:'PRIVATE_MEMO',share:true}]));
    assert.deepEqual(publicAuditMotion(id,{[id]:basic},response,'2026',now), {
        title:'감사보고 승인', mode:'vote', at:now-1000, invited:4, total:3, yes:1, no:1, abstain:1, signed:0
    });
    assert.equal(publicAuditMotion(id,{[id]:basic},null,'2026',now),null);
    assert.equal(publicAuditMotion(id,{[id]:{...basic,mode:'sign'}},response,'2026',now).signed,1);
});

test('fresh devices attach only the uniquely matched closed vote and honor explicit exclusion',async()=>{
    const {initialAuditMotion,AUDIT_MOTION_EXCLUDED}=await import('../audit-electronic-export.mjs');
    const single=[[id,basic],[second,{...basic,auditYear:''}]];
    assert.equal(initialAuditMotion(single,2026),id);
    assert.equal(initialAuditMotion(single,2026,second),second);
    assert.equal(initialAuditMotion(single,2026,AUDIT_MOTION_EXCLUDED),'');
    assert.equal(initialAuditMotion([[id,basic],[second,{...basic}]],2026),'');
    assert.equal(initialAuditMotion([[id,{...basic,mode:'sign'}]],2026),'');
    assert.equal(initialAuditMotion(single,2027),'');
});
