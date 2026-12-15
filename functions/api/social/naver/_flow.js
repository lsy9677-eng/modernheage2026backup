import { signerConfig, providerFetch, response, signForFirebase } from '../_common.js';
const base='https://modern-app.pages.dev';
const cookie='__Host-modern-naver-state';
export const callbackURL=base+'/api/social/naver/callback';
export function naverConfig(env,{show=false}={}) {
 const signer=signerConfig(env), clientId=String(env.MODERN_NAVER_CLIENT_ID||''), secret=String(env.MODERN_NAVER_CLIENT_SECRET||'');
 const enabled=String(env.MODERN_NAVER_ENABLED||'')==='1';
 if((show&&!enabled)||!signer||!/^[A-Za-z0-9_-]{12,80}$/.test(clientId)||!/^[!-~]{8,128}$/.test(secret))return null;
 return {...signer,clientId,secret};
}
export const stateCookie = value=>cookie+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+(value?300:0);
export const readState = request=>request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)||'';
export function naverRedirect(social) {
 const url=new URL('/?login=1&provider=naver',base);url.searchParams.set('social',social);
 return response(null,303,{Location:url.toString(),'Set-Cookie':stateCookie('')});
}
export async function naverRedeem(c,code,state) {
 // NAVER's legacy /oauth2.0/token contract accepts code and state; redirect_uri is sent at authorization.
 const form=new URLSearchParams({grant_type:'authorization_code',client_id:c.clientId,client_secret:c.secret,code,state});
 let token;
 try {
   let r;
   try { r=await providerFetch('https://nid.naver.com/oauth2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form}); }
   catch { throw Error('naver-exchange-network'); }
   let data;
   try { data=await r.json(); }
   catch { throw Error(r.status>=300&&r.status<400?'naver-exchange-redirect':'naver-exchange-response'); }
   if (['invalid_client','invalid_grant','invalid_request','unauthorized_client','unsupported_grant_type','invalid_request_ip','access_denied'].includes(data?.error)) throw Error('naver-exchange-'+data.error);
   token=data?.access_token;
   if(!r.ok||typeof token!=='string'||!token||token.length>4096) throw Error('naver-exchange');
 } catch(e) { throw Error(/^naver-exchange(?:-(?:network|redirect|response|invalid_client|invalid_grant|invalid_request|unauthorized_client|unsupported_grant_type|invalid_request_ip|access_denied))?$/.test(e?.message)?e.message:'naver-exchange'); }
 let id;
 try {
   const r=await providerFetch('https://openapi.naver.com/v1/nid/me',{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
   if(!r.ok) throw Error();
   const profile=await r.json();
   if(profile.resultcode!=='00'||typeof profile.response?.id!=='string'||!/^[A-Za-z0-9_+=/-]{1,200}$/.test(profile.response.id))throw Error();
   id=profile.response.id;
 } catch { throw Error('naver-profile'); }
 try {
   const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('modern/naver/'+c.clientId+'/'+id));
   const sid='mn_'+btoa(String.fromCharCode(...new Uint8Array(h))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
   return await signForFirebase(c,sid,{modernProvider:'naver'});
 } catch { throw Error('firebase-sign'); }
}
