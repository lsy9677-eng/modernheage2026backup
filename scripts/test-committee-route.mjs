import {test} from 'node:test';
import assert from 'node:assert/strict';
import {committeeRoute,rememberCommitteeReturn,popCommitteeReturn} from '../committee-route.mjs';
function storage(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};}
const id='a'.repeat(32);
test('Login continuation stays on the single internal motion link and can be used once',()=>{
 const s=storage();
 assert.equal(rememberCommitteeReturn(s,'motion',id,0),true);
 assert.equal(popCommitteeReturn(s,120),'/committee-sign#motion='+id);
 assert.equal(popCommitteeReturn(s,121),'');
});
test('Invalid and expired continuations are ignored',()=>{
 const s=storage();
 assert.equal(rememberCommitteeReturn(s,'motion','https://example.invalid/'),false);
 assert.equal(committeeRoute('toString',id),'');
 assert.equal(committeeRoute('invite',id),'');
 assert.ok(committeeRoute('invite','a'.repeat(48)).startsWith('/committee-sign#invite='));
 assert.equal(rememberCommitteeReturn(s,'motion',id,0),true);
 assert.equal(popCommitteeReturn(s,1200001),'');
});
