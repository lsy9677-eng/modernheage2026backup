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
test('Share buttons are beside Copy only for open unanswered invites',()=>{
 const src=readFileSync(new URL('../committee-sign.mjs',import.meta.url),'utf8');
 assert.match(src,/else if\(!m\.closedAt&&Date\.now\(\)<m\.expiresAt\)\{[\s\S]{0,800}개별 링크 복사[\s\S]{0,200}문자 보내기[\s\S]{0,200}카카오톡 보내기/);
});
