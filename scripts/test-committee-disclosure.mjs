import test from 'node:test';
import assert from 'node:assert/strict';
import {disclosureFor, memberDisclosures, preserveNoticeSettings, readDisclosure, NOTICE_ROOT} from '../committee-disclosure.mjs';
import fs from 'node:fs';
const id = 'd'.repeat(32), now=Date.UTC(2026,11,18,6), at=now-1000;
const motion={title:'연말 결산',body:'결산 안건 내용',auditYear:'2026',mode:'vote',closedAt:at,expiresAt:now+60000,people:{
 yes:{name:'공개 이름',role:'공개 직책'},no:{name:'비공개 이름',role:'비공개 직책'},late:{name:'늦은 제출',role:'임원'}
}};
const response={
 yes:{name:'공개 이름',role:'공개 직책',choice:'yes',at:at-50,share:true,memo:'비공개 메모'},
 no:{name:'비공개 이름',role:'비공개 직책',choice:'no',at:at-80,share:false},
 late:{name:'늦은 제출',role:'임원',choice:'abstain',at:now+5,share:true},
 unknown:{name:'명부 밖',choice:'yes',at:at-90,share:true}
};
test('only invited votes are counted and only valid opt-in rows are shared, never individual choices',()=>{
 const d=disclosureFor(id,motion,response,now);
 assert.deepEqual(d.agreed,[{name:'공개 이름',role:'공개 직책',at:at-50}]);
 assert.equal(d.total,3); assert.equal(d.yes,1); assert.equal(d.no,1); assert.equal(d.invited,3);
 assert.equal(d.year,'2026'); assert.equal(d.deadline,motion.expiresAt);
 assert.doesNotMatch(JSON.stringify(d),/비공개 메모|비공개 이름|명부 밖|늦은 제출|"choice"|"share"/);
});
test('in progress, archived and empty motions cannot be published',()=>{
 for(const m of [{...motion,closedAt:null},{...motion,archivedAt:at}])assert.equal(disclosureFor(id,m,response,now),null);
 assert.equal(disclosureFor(id,motion,{},now),null);
 assert.equal(disclosureFor('bad',motion,response,now),null);
});
test('untrusted stored projections cannot inject additional fields or broken totals',()=>{
 const sample=disclosureFor(id,motion,response,now);
 assert.equal(readDisclosure({...sample,total:4}),null);
 const input={...sample,tokens:{secret:true},agreed:[{...sample.agreed[0],memo:'secret',choice:'yes'}]};
 assert.deepEqual(memberDisclosures({[id]:input}),[[id,sample]]);
 assert.equal(memberDisclosures({unknown:input}).length,0);
});
test('ordinary settings writes skip the publication subtree and respect the existing permission gate',()=>{
 const p={};preserveNoticeSettings(p,'clubData/settings',{fees:{},bankAccount:'example',committeeNotices:{},adminPwd:'skip'});
 assert.deepEqual(Object.keys(p),['clubData/settings/fees','clubData/settings/bankAccount']);
 assert.equal(NOTICE_ROOT,'clubData/settings/committeeNotices');
 const db=JSON.parse(fs.readFileSync(new URL('../database.rules.json',import.meta.url))).rules;
 const {'.read':read,'.write':write}=db.clubData.settings;
 assert.match(read,/auth != null/); assert.match(read,/'viewer'/); assert.match(read,/memberAutoRoles/);
 assert.match(write,/'treasurer'/); assert.doesNotMatch(write,/'viewer'/);
 assert.equal(db['.read'],false);
});
