import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {inviteMessage,smsDraftUrl,tryDeviceShare} from '../committee-share.mjs';
const invite='https://modern-app.pages.dev/committee-sign#invite='+'a'.repeat(48);
const msg=inviteMessage({name:'테스트',phone:'01000000000'},'2026. 12. 20. 오후 11:59',invite);
test('A single personal link and deadline are placed in the message, without a phone number or private agenda',()=>{
 assert.match(msg,/테스트님/);assert.match(msg,/마감:/);assert.ok(msg.endsWith('전달하지 말아 주세요.'));
 assert.equal(msg.split(invite).length,2);assert.doesNotMatch(msg,/01000000000/);
});
test('SMS composers encode the entire personal link as body data and never assign a recipient by name',()=>{
 for(const apple of [false,true]){
  const draft=smsDraftUrl(msg,apple);
  assert.ok(draft.startsWith(apple?'sms:&body=':'sms:?body='));
  assert.equal(decodeURIComponent(draft.split('body=')[1]),msg);
  assert.ok(!draft.includes('#'));
 }
});
test('Device share uses text and has explicit unavailable and cancel handling',async()=>{
 let sent;
 assert.equal(await tryDeviceShare({share:async data=>{sent=data;}},msg),'handed-off');
 assert.deepEqual(sent,{text:msg});
 assert.equal(await tryDeviceShare({},msg),'unavailable');
 assert.equal(await tryDeviceShare({canShare:()=>false,share:()=>assert.fail()},msg),'unavailable');
 assert.equal(await tryDeviceShare({share:()=>{throw {name:'AbortError'};}},msg),'cancelled');
 assert.equal(await tryDeviceShare({share:()=>{throw Error('unavailable');}},msg),'unavailable');
});
test('Single common link plus individual SMS reminder; no anonymous recipient form',()=>{
 const src=readFileSync(new URL('../committee-sign.mjs',import.meta.url),'utf8');
 assert.match(src,/공용 링크 복사/);assert.match(src,/카카오톡으로 공용 링크 보내기/);assert.match(src,/단체 문자 보내기/);assert.match(src,/문자 안내/);
 assert.match(src,/onAuthStateChanged\(auth,user=>\{void loadSigner\(user\);\}\)/);
});
test('Only one active roster match and the same private member can supply a mobile number',async()=>{
 const {matchOfficerSlot,verifiedOfficerNumber}=await import('../committee-share.mjs');
 const person={name:'테스트',role:'총무'};
 const member={...person,id:'m_test',status:'남성',phone:'010-1234-5678'};
 const roster={7:{...person,id:'m_test',status:'남성'}};
 const match=matchOfficerSlot(person,roster);
 assert.deepEqual(match,{slot:'7',id:'m_test'});
 assert.equal(verifiedOfficerNumber(person,match,member),'01012345678');
 assert.equal(verifiedOfficerNumber(person,match,{...member,phone:'+82 10-1234-5678'}),'01012345678');
 for(const entry of [{...member,id:'different'},{...member,status:'휴회'},{...member,role:'회장'},{...member,phone:'01012345678?cc=other'},{...member,phone:'0201234567'}]){
  assert.equal(verifiedOfficerNumber(person,match,entry),'');
 }
 assert.equal(matchOfficerSlot(person,{...roster,8:{...member,id:'different'}}),null);
 assert.equal(matchOfficerSlot(person,{7:{...member,status:'탈회'}}),null);
 assert.equal(matchOfficerSlot(person,{7:{...member,id:null}}),null);
 assert.equal(smsDraftUrl(msg,false,member.phone),`sms:01012345678?body=${encodeURIComponent(msg)}`);
 assert.equal(smsDraftUrl(msg,true,member.phone),`sms:01012345678&body=${encodeURIComponent(msg)}`);
 assert.ok(smsDraftUrl(msg,false,'01012345678?evil').startsWith('sms:?body='));
});

test('Group SMS uses explicit deduplicated recipients and one common message',()=>{
 const common=inviteMessage({name:'테스트'},'12월 20일',invite,true);
 assert.match(common,/로그인한 지정 임원/);
 const url=smsDraftUrl(common,false,['010-1234-5678','01099998888','01012345678','bad']);
 assert.ok(url.startsWith('sms:01012345678,01099998888?body='));
 assert.equal(decodeURIComponent(url.split('body=')[1]),common);
});
test('Purge deletes the selected agenda, all its tokens, responses and audience only',async()=>{
 const {motionPurgePatch}=await import('../committee-share.mjs');
 const id='a'.repeat(32), x='b'.repeat(48), y='c'.repeat(48);
 assert.deepEqual(motionPurgePatch(id,{people:{[x]:{},[y]:{}}}),{
  ['committeeMotions/'+id]:null,['committeeAudience/'+id]:null,['committeeResponses/'+id]:null,
  ['committeeLinks/'+x]:null,['committeeLinks/'+y]:null
 });
 assert.throws(()=>motionPurgePatch('../wrong',{people:{}}));
});
test('Validation feedback is beside edit submit and successful save opens the replacement',()=>{
 const src=readFileSync(new URL('../committee-sign.mjs',import.meta.url),'utf8');
 const html=readFileSync(new URL('../committee-sign.html',import.meta.url),'utf8');
 assert.match(html,/id="create" novalidate/);
 assert.match(html,/id="rosterAll"/);assert.match(html,/id="purgeConfirm"/);
 assert.match(src,/if\(!form\.reportValidity\(\)\)return editorFeedback/);
 assert.match(src,/await showMotions\(id\);status\(previous\?/);
 assert.doesNotMatch(src,/previous&&!confirm/);
});
