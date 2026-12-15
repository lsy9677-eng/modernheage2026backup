import assert from 'node:assert/strict';
import test from 'node:test';
import {onRequestGet as login} from '../functions/api/social/naver/login.js';
import {onRequestGet as callback} from '../functions/api/social/naver/callback.js';
import {onRequestGet as status} from '../functions/api/social/status.js';
const base='https://modern-app.pages.dev/api/social/';
const rsa=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const key=Buffer.from(await crypto.subtle.exportKey('pkcs8',rsa.privateKey)).toString('base64');
const env={MODERN_FIREBASE_SIGNER_EMAIL:'example@modern-account-2026.iam.gserviceaccount.com',MODERN_FIREBASE_SIGNER_KEY:'-----BEGIN PRIVATE KEY-----\n'+key+'\n-----END PRIVATE KEY-----',MODERN_NAVER_CLIENT_ID:'fake-naver-client-test',MODERN_NAVER_CLIENT_SECRET:'unit-test-!=%+&NoSecret'};
const getStatus=options=>status({request:new Request(base+'status'),env:options}).json();
test('A configured Naver test can be exercised without making a public login button visible',async()=>{
 assert.deepEqual(await getStatus(env),{naver:false,kakao:false});
 assert.deepEqual(await getStatus({...env,MODERN_NAVER_ENABLED:'1'}),{naver:true,kakao:false});
 assert.equal(login({request:new Request(base+'naver/login'),env:{}}).status,303);
});
test('Naver accepts only its own browser state, not a Kakao cookie',async()=>{
 const resp=login({request:new Request(base+'naver/login'),env});
 const provider=new URL(resp.headers.get('Location'));
 const state=provider.searchParams.get('state');
 assert.equal(provider.hostname,'nid.naver.com');
 assert.equal(provider.searchParams.get('redirect_uri'),base+'naver/callback');
 assert.match(resp.headers.get('Set-Cookie'),/^__Host-modern-naver-state=.*HttpOnly; Secure; SameSite=Lax/);
 const result=await callback({request:new Request(base+'naver/callback?state='+state+'&code=codehere',{headers:{Cookie:'__Host-modern-kakao-state='+state}}),env});
 assert.equal(result.status,303);assert.match(result.headers.get('Location'),/social=expired/);
});
test('Naver signs only an app-specific identifier into the Firebase session',async()=>{
 const resp=login({request:new Request(base+'naver/login'),env});
 const state=new URL(resp.headers.get('Location')).searchParams.get('state');
 const cookie=resp.headers.get('Set-Cookie').split(';')[0];
 const orig=globalThis.fetch;
 globalThis.fetch=async (url,opts)=>{
  if(url==='https://nid.naver.com/oauth2.0/token'){
   const p=new URLSearchParams(opts.body);
   assert.deepEqual([...p.keys()].sort(),['client_id','client_secret','code','grant_type','state']); assert.equal(p.get('client_secret'),env.MODERN_NAVER_CLIENT_SECRET); assert.equal(p.get('state'),state);assert.equal(p.get('code'),'fake');
   return Response.json({access_token:'test'});
  }
  if(url==='https://openapi.naver.com/v1/nid/me')return Response.json({resultcode:'00',response:{id:'naver-test-id',email:'not-used@example.invalid',mobile:'not-used'}});
  throw Error('Unexpected network route');
 };
 try{
  const result=await callback({request:new Request(base+'naver/callback?state='+state+'&code=fake',{headers:{cookie}}),env});
  assert.equal(result.status,200);assert.equal(result.headers.get('Location'),null);
  const html=await result.text();
  const [h,p,s]=html.match(/<template id="social-token" data-provider="naver">([^<]+)<\/template>/)[1].split('.');
  const payload=JSON.parse(Buffer.from(p,'base64url'));
  assert.equal(payload.iss,env.MODERN_FIREBASE_SIGNER_EMAIL);
  assert.deepEqual(payload.claims,{modernProvider:'naver'});
  assert.match(payload.uid,/^mn_[\w-]{43}$/);
  assert.doesNotMatch(JSON.stringify(payload),/not-used|naver-test-id/);
  assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',rsa.publicKey,Buffer.from(s,'base64url'),Buffer.from(h+'.'+p)),true);
 }finally{globalThis.fetch=orig;}
});
