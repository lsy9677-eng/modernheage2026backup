import assert from 'node:assert/strict';
import test from 'node:test';
import {onRequestGet as login} from '../functions/api/social/kakao/login.js';
import {onRequestGet as callback} from '../functions/api/social/kakao/callback.js';
import {onRequestGet as status} from '../functions/api/social/status.js';
const host='https://modern-app.pages.dev';
const base=host+'/api/social/kakao';
const rsa=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const key=Buffer.from(await crypto.subtle.exportKey('pkcs8',rsa.privateKey)).toString('base64');
const env={MODERN_FIREBASE_SIGNER_EMAIL:'example@modern-account-2026.iam.gserviceaccount.com',MODERN_FIREBASE_SIGNER_KEY:'-----BEGIN PRIVATE KEY-----\n'+key+'\n-----END PRIVATE KEY-----',MODERN_KAKAO_CLIENT_ID:'0'.repeat(32),MODERN_KAKAO_CLIENT_SECRET:'unit-test-placeholder'};
const start = () => {
 const res=login({request:new Request(base+'/login'),env});
 const redirect=new URL(res.headers.get('Location'));
 const cookie=res.headers.get('Set-Cookie');
 return {res,redirect,cookie,state:redirect.searchParams.get('state')};
};
test('Only a fully configured modern production deployment advertises Kakao',async()=>{
 for(const bad of [{}, {...env,MODERN_FIREBASE_SIGNER_EMAIL:'name@open-match-manager.iam.gserviceaccount.com'}]){
  assert.deepEqual(await status({request:new Request(host+'/api/social/status'),env:bad}).json(),{kakao:false,naver:false});
 }
 assert.deepEqual(await status({request:new Request(host+'/api/social/status'),env}).json(),{kakao:true,naver:false});
 assert.equal((await callback({request:new Request('https://another.test/api/social/kakao/callback'),env})).status,404);
});
test('Authorization is same-app and bound to a secure browser cookie',()=>{
 const a=start(),b=start();
 assert.equal(a.res.status,302); assert.equal(a.redirect.hostname,'kauth.kakao.com');
 assert.equal(a.redirect.searchParams.get('redirect_uri'),base+'/callback');
 assert.notEqual(a.state,b.state);
 assert.match(a.cookie,/^__Host-modern-kakao-state=.{43}; Path=\/; Max-Age=300; HttpOnly; Secure; SameSite=Lax$/);
 assert.equal(a.res.headers.get('Cache-Control'),'no-store');
});
test('Callback refuses missing or mismatched browser state and erases consumed state',async()=>{
 const a=start();
 const r=await callback({request:new Request(base+'/callback?state='+a.state+'&code=demo'),env});
 assert.equal(r.status,303); assert.match(r.headers.get('Location'),/social=expired/);
 assert.match(r.headers.get('Set-Cookie'),/Max-Age=0/);
});
test('Kakao profile creates a verifiable project token, kept out of the redirect URL',async()=>{
 const a=start(), cookie=a.cookie.split(';')[0];
 const orig=globalThis.fetch;
 let calls=[];
 globalThis.fetch=async (url, opts)=>{
   calls.push(url);
   if(url==='https://kauth.kakao.com/oauth/token'){
     assert.equal(new URLSearchParams(opts.body).get('code'),'fake');
     return Response.json({access_token:'fake'});
   }
   if(url==='https://kapi.kakao.com/v2/user/me'){
     assert.equal(opts.headers.Authorization,'Bearer fake');
     return new Response('{"id":9223372036854775807,"ignored":"private-test-field"}');
   }
   throw Error('Unexpected network route');
 };
 try {
  const r=await callback({request:new Request(base+'/callback?state='+a.state+'&code=fake',{headers:{cookie}}),env});
  assert.deepEqual(calls,['https://kauth.kakao.com/oauth/token','https://kapi.kakao.com/v2/user/me']);
  assert.equal(r.status,200); assert.equal(r.headers.get('Location'),null); assert.match(r.headers.get('Set-Cookie'),/Max-Age=0/);
  assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  const html=await r.text();
  const token=html.match(/<template id="social-token" data-provider="kakao">([^<]+)<\/template>/)[1];
  const [h,p,s]=token.split('.');
  assert.equal(JSON.parse(Buffer.from(h,'base64url')).alg,'RS256');
  const data=JSON.parse(Buffer.from(p,'base64url'));
  assert.equal(data.iss,env.MODERN_FIREBASE_SIGNER_EMAIL);
  assert.equal(data.exp-data.iat,300); assert.equal(data.claims.modernProvider,'kakao');
  const expected=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('modern/kakao/'+env.MODERN_KAKAO_CLIENT_ID+'/9223372036854775807'))).toString('base64url');
  assert.equal(data.uid,'mk_'+expected);
  assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',rsa.publicKey,Buffer.from(s,'base64url'),Buffer.from(h+'.'+p)),true);
  assert.doesNotMatch(html,/private-test-field/);
 } finally { globalThis.fetch=orig; }
});
