import {OWNER_UID} from '../../../access-policy.js';
import {dbURL, identityCall} from './verify.js';
const ORIGIN='https://modern-app.pages.dev';
const uidPattern=/^[A-Za-z0-9_-]{4,128}$/;
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export function projectProofs(records){
 const out=Object.create(null);
 for(const [uid,m] of Object.entries(records||{})){
  if(!uidPattern.test(uid)||!m||!/^[A-Za-z0-9_-]{1,60}$/.test(String(m.id??''))||typeof m.name!=='string'||!m.name||m.name.length>80)continue;
  out[uid]={id:String(m.id),name:m.name};
 }
 return out;
}
export async function onRequestPost({request}){
 if(new URL(request.url).origin!==ORIGIN||request.headers.get('origin')!==ORIGIN)return json({code:'origin'},403);
 const token=(request.headers.get('authorization')||'').match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/)?.[1];
 if(!token||token.length>8000)return json({code:'login'},401);
 try{
  const auth=await identityCall('accounts:lookup',{idToken:token});
  if(!auth.ok)return json({code:'login'},401);
  const account=(await auth.json()).users?.[0];
  if(account?.localId!==OWNER_UID||account.disabled===true)return json({code:'owner'},403);
  let cursor='', done=false;
  const members=Object.create(null);
  for(let i=0;i<11;i++){
   const query={orderBy:'$key',limitToFirst:100,...(cursor?{startAt:cursor}:{})};
   const response=await fetch(dbURL(token,'accountAccess/memberAutoRoles',query),{redirect:'manual'});
   if(!response.ok)return json({code:'directory'},503);
   const page=await response.json(), rows=Object.keys(page||{}).sort();
   for(const [uid,entry] of Object.entries(projectProofs(page)))members[uid]=entry;
   const last=rows.at(-1);
   if(rows.length<100||!last||last===cursor){done=true;break;}
   cursor=last;
  }
  return json({members,partial:!done});
 }catch{return json({code:'directory'},503);}
}
