const PROJECT = 'modern-account-2026';
const PRODUCTION = 'https://modern-app.pages.dev';
const HEADER = { 'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer', 'X-Content-Type-Options':'nosniff', 'X-Frame-Options':'DENY' };
const enc = new TextEncoder();
function b64(bytes) { return btoa(String.fromCharCode(...bytes)).replace(/=+$/,'').replaceAll('+','-').replaceAll('/','_'); }
export function random() { return b64(crypto.getRandomValues(new Uint8Array(32))); }
export const trustedOrigin = request => new URL(request.url).origin === PRODUCTION;
export const signerConfig = env => {
 const email = String(env.MODERN_FIREBASE_SIGNER_EMAIL || '');
 const pem = String(env.MODERN_FIREBASE_SIGNER_KEY || '').replaceAll('\\n','\n').trim();
 return email.endsWith('@' + PROJECT + '.iam.gserviceaccount.com') && pem.startsWith('-----BEGIN PRIVATE KEY-----')
     ? {email,pem} : null;
};
export const config = env => {
 const clientId = String(env.MODERN_KAKAO_CLIENT_ID || '');
 const secret = String(env.MODERN_KAKAO_CLIENT_SECRET || '');
 const signer = signerConfig(env);
 return signer && /^[a-f0-9]{32}$/i.test(clientId) && secret.length >= 12
   ? {...signer,clientId,secret} : null;
};
export const cookieName = '__Host-modern-kakao-state';
export const setState = state => cookieName + '=' + state + '; Path=/; Max-Age=' + (state ? '300' : '0') + '; HttpOnly; Secure; SameSite=Lax';
export const getState = request => request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1) || '';
export function validState(a,b) {
 if (!/^[\w-]{43}$/.test(a) || !/^[\w-]{43}$/.test(b)) return false;
 let diff=0; for(let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i); return diff===0;
}
export const callback = PRODUCTION + '/api/social/kakao/callback';
export function response(body, status, headers={}) { return new Response(body,{status,headers:{...HEADER,...headers}}); }
export function restart(code) {
 const target = new URL('/?login=1',PRODUCTION); target.searchParams.set('social',code);
 return response(null,303,{'Location':target.toString(),'Set-Cookie':setState('')});
}
export async function providerFetch(url, options) {
 const controller = new AbortController();
 const timer = setTimeout(() => controller.abort(), 10000);
 try { return await fetch(url, {...options, redirect:'manual', signal:controller.signal}); }
 finally { clearTimeout(timer); }
}
export async function redeem(c, code) {
 const form = new URLSearchParams({grant_type:'authorization_code',client_id:c.clientId,client_secret:c.secret,redirect_uri:callback,code});
 let exchange, exchanged;
 try {
   exchange = await providerFetch('https://kauth.kakao.com/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8',Accept:'application/json'},body:form.toString()});
 } catch { throw Error('kakao-network'); }
 try { exchanged = await exchange.json(); }
 catch { throw Error('kakao-http-'+exchange.status); }
 if(!exchange.ok) {
   const code=String(exchanged?.error_code || '');
   throw Error(/^KOE\d{3}$/.test(code) ? code : 'kakao-http-'+exchange.status);
 }
 const token = exchanged?.access_token;
 if(typeof token !== 'string' || !token || token.length > 4096) throw Error('kakao-exchange');
 let identity,data;
 try {
   identity = await providerFetch('https://kapi.kakao.com/v2/user/me',{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
   if(!identity.ok) throw Error();
   data = await identity.text();
 } catch { throw Error('kakao-profile'); }
 // Kakao IDs are 64-bit integers: keep exact decimal text rather than rounding in JavaScript.
 const directId = data.match(/^\s*\{\s*"id"\s*:\s*("?)([1-9]\d{0,19})\1\s*(?:,|\})/)?.[2];
 const id = JSON.parse(data)?.id;
 const subject = directId || (typeof id==='string' && /^[1-9]\d{0,19}$/.test(id) ? id : Number.isSafeInteger(id)&&id>0 ? String(id) : '');
 if(!subject) throw Error('kakao-profile');
 try { return await sign(c,subject); } catch { throw Error('firebase-sign'); }
}
async function sign(c, subject) {
 const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('modern/kakao/'+c.clientId+'/'+subject)));
 return signForFirebase(c,'mk_'+b64(hash),{modernProvider:'kakao'});
}
export async function signForFirebase(c,uid,claims) {
 const now = Math.floor(Date.now()/1000);
 const payload = {iss:c.email,sub:c.email,aud:'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',iat:now,exp:now+300,uid,claims};
 const compact = b64(enc.encode(JSON.stringify({alg:'RS256',typ:'JWT'})))+'.'+b64(enc.encode(JSON.stringify(payload)));
 const material = Uint8Array.from(atob(c.pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'')),x=>x.charCodeAt(0));
 const key = await crypto.subtle.importKey('pkcs8',material,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(compact));
 return compact+'.'+b64(new Uint8Array(sig));
}
export function finish(token,{provider='kakao', clearCookie=setState('')}={}) {
 const service=provider==='naver'?'네이버':'카카오';
 const providerId=provider==='naver'?'naver':'kakao';
 if(!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token)) throw Error('invalid handoff');
 const html = '<!doctype html><html lang="ko"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>모던 회계 '+service+' 로그인</title><p>'+service+' 계정을 확인하고 있습니다.</p><template id="social-token" data-provider="'+providerId+'">'+token+'</template><script type="module" src="/social-redeem.mjs"></script></html>';
 return response(html,200,{'Content-Type':'text/html; charset=utf-8','Set-Cookie':clearCookie,'Content-Security-Policy':"default-src 'none'; script-src 'self' https://www.gstatic.com; connect-src https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
}
