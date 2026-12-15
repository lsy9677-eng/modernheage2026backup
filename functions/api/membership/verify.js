import {config, signForFirebase, response, trustedOrigin} from '../social/_common.js';

const ORIGIN='https://modern-app.pages.dev';
const API='https://identitytoolkit.googleapis.com/v1/';
const WEB_KEY='AIzaSyA3m3yVAGDsG_O-joG2TXAVn8akJJA_Q1s';
const DB='https://modern-account-2026-default-rtdb.firebaseio.com/';
const SERVICE_UID='modern_member_verify_service_v1';
const ACTIVE=new Set(['남성','여성','부부(남)','부부(여)']);
const enc=new TextEncoder();
const safeUid=/^[A-Za-z0-9_-]{4,128}$/;
const nameKey=s=>typeof s==='string'?s.normalize('NFKC').replace(/\s+/gu,'').trim():'';
export function phoneKey(s) {
 if(typeof s!=='string'||s.length>30||!/^[+\d().\s-]+$/.test(s)) return '';
 let digits=s.replace(/\D/g,'');
 if(digits.startsWith('8210')) digits='0'+digits.slice(2);
 return /^010\d{8}$/.test(digits)?digits:'';
}
export function phoneVariants(p) {
 const a=p.slice(0,3),b=p.slice(3,7),c=p.slice(7);
 return [p,[a,b,c].join('-'),[a,b,c].join(' '),'+82'+p.slice(1),'+82-10-'+b+'-'+c];
}
export function verifiedRow(results,name,phone) {
 const bySlot=new Map();
 for(const result of results) for(const [slot,m] of Object.entries(result||{})){
  if(!m||!/^\d{1,12}$/.test(slot)||nameKey(m.name)!==name||phoneKey(m.phone)!==phone) continue;
  bySlot.set(slot,m);
 }
 if(bySlot.size!==1) return null;
 const [slot,m]=bySlot.entries().next().value;
 if(!ACTIVE.has(m.status)||m.id==null||!(/^[a-zA-Z0-9_-]{1,60}$/.test(String(m.id)))) return null;
 return {slot,id:m.id,name:m.name,phone:m.phone};
}
const out=(s,code)=>response(JSON.stringify({code}),s,{'Content-Type':'application/json; charset=utf-8'});
export function identityCall(action,body) {
 return fetch(API+action+'?key='+WEB_KEY,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
}
let service=null;
async function serviceToken(credentials) {
 if(service?.signer===credentials.email&&service.until>Date.now()+30000)return service.token;
 const encoded=await signForFirebase(credentials,SERVICE_UID,{modernMemberVerifier:true});
 const res=await identityCall('accounts:signInWithCustomToken',{token:encoded,returnSecureToken:true});
 if(!res.ok)throw Error('service');
 const data=await res.json();
 if(typeof data.idToken!=='string')throw Error('service');
 const payload=data.idToken.split('.')[1]?.replaceAll('-','+').replaceAll('_','/')||'';
 const jwt=JSON.parse(atob(payload));
 if(jwt.sub!==SERVICE_UID||jwt.modernMemberVerifier!==true||jwt.aud!=='modern-account-2026')throw Error('service');
 service={signer:credentials.email,token:data.idToken,until:Date.now()+Math.min(Number(data.expiresIn)||3000,3500)*1000};
 return service.token;
}
export function dbURL(token,path,params={}) {
 const u=new URL(path+'.json',DB);u.searchParams.set('auth',token);
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,JSON.stringify(v));
 return u;
}
async function consume(token,key,limit) {
 const u=dbURL(token,'memberVerifyRate/'+key);
 for(let i=0;i<3;i++){
  const r=await fetch(u,{redirect:'manual',headers:{'X-Firebase-ETag':'true'}});
  if(!r.ok||!r.headers.get('etag'))throw Error('rate');
  const old=await r.json(), now=Date.now(), step=900000;
  const next=(old&&Number.isFinite(old.since)&&now-old.since<step) ? {since:old.since,n:old.n+1} : {since:now,n:1};
  if(next.n>limit) return false;
  const w=await fetch(u,{method:'PUT',redirect:'manual',headers:{'If-Match':r.headers.get('etag'),'Content-Type':'application/json'},body:JSON.stringify(next)});
  if(w.ok) return true;
  if(w.status!==412)throw Error('rate');
 }
 return false;
}
export async function onRequestPost({request,env}) {
 if(!trustedOrigin(request)||request.headers.get('Origin')!==ORIGIN) return out(403,'origin');
 const conf=config(env);if(!conf) return out(503,'unavailable');
 const auth=request.headers.get('Authorization')||'';
 const firebaseToken=auth.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/)?.[1];
 if(!firebaseToken||firebaseToken.length>8000)return out(401,'login');
 let input;
 try {
  const r=request.body?.getReader();if(!r) return out(400,'input');
  const parts=[];let size=0;
  for(;;){const {done,value}=await r.read();if(done)break;size+=value.length;if(size>512){await r.cancel();return out(400,'input');}parts.push(value);}
  const bytes=new Uint8Array(size);let offset=0;
  for(const p of parts){bytes.set(p,offset);offset+=p.length;}
  input=JSON.parse(new TextDecoder().decode(bytes));
 } catch { return out(400,'input'); }
 const name=nameKey(input?.name), phone=phoneKey(input?.phone);
 if(name.length<2||name.length>45||!phone)return out(400,'input');
 try {
  const lookup=await identityCall('accounts:lookup',{idToken:firebaseToken});
  if(!lookup.ok)return out(401,'login');
  const user=(await lookup.json()).users?.[0];
  const uid=user?.localId;
  if(!safeUid.test(uid||'')||uid===SERVICE_UID||user.disabled)return out(401,'login');
  const token=await serviceToken(conf);
  const ip=String(request.headers.get('CF-Connecting-IP')||'unknown');
  const hkey=await crypto.subtle.importKey('raw',enc.encode(conf.pem),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const opaque=async text=>[...new Uint8Array(await crypto.subtle.sign('HMAC',hkey,enc.encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(!await consume(token,'u_'+uid,5))return out(429,'wait');
  if(!await consume(token,'p_'+await opaque('ip:'+ip),20))return out(429,'wait');
  if(!await consume(token,'t_'+await opaque('phone:'+phone),8))return out(429,'wait');
  const pieces=await Promise.all(phoneVariants(phone).map(async value=>{
   const r=await fetch(dbURL(token,'clubData/members_acc',{orderBy:'phone',equalTo:value,limitToFirst:4}),{redirect:'manual'});
   if(!r.ok)throw Error('roster');
   const group=await r.json();
   if(Object.keys(group||{}).length>=4)throw Error('ambiguous');
   return group;
  }));
  const record=verifiedRow(pieces,name,phone);
  if(!record)return out(403,'not-matched');
  const saved=await fetch(dbURL(token,'accountAccess/memberAutoRoles/'+uid),{method:'PUT',redirect:'manual',headers:{'Content-Type':'application/json'},body:JSON.stringify({...record,checkedAt:{'.sv':'timestamp'}})});
  if(!saved.ok)return out(403,'not-matched');
  return out(200,'verified');
 } catch { return out(503,'unavailable'); }
}
