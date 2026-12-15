import test from 'node:test';
import assert from 'node:assert/strict';
import {phoneKey, phoneVariants, verifiedRow, onRequestPost} from '../functions/api/membership/verify.js';
const number='01012345678', name='가나다';
const row={id:33,name,phone:'010-1234-5678',status:'부부(여)'};
test('Local and international Korean mobile formats compare identically',()=>{
 for(const x of phoneVariants(number)) assert.equal(phoneKey(x),number);
 assert.equal(phoneKey('010TEST45678'),'');
 assert.equal(phoneKey('0511234567'),'');
});
test('Only a unique active member matching both name and phone is accepted',()=>{
 assert.deepEqual(verifiedRow([{3:row},{3:row}],name,number),{slot:'3',id:33,name,phone:row.phone});
 assert.equal(verifiedRow([{3:row}],name,'01087654321'),null);
 assert.equal(verifiedRow([{3:row}],'다른사람',number),null);
 for(const status of ['휴회','탈회','제명',''])assert.equal(verifiedRow([{3:{...row,status}}],name,number),null);
 assert.equal(verifiedRow([{3:row,4:{...row,id:8}}],name,number),null);
 assert.equal(verifiedRow([{3:{...row,id:null}}],name,number),null);
});
test('Membership endpoint does not allow cross-origin requests',async()=>{
 const req=new Request('https://modern-app.pages.dev/api/membership/verify',{method:'POST',headers:{Origin:'https://external.example'},body:'{}'});
 const out=await onRequestPost({request:req,env:{}});
 assert.equal(out.status,403);
});
