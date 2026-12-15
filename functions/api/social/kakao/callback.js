import { config, finish, getState, redeem, response, restart, trustedOrigin, validState } from '../_common.js';
export async function onRequestGet({request,env}) {
 if(!trustedOrigin(request)) return response('Not Found',404);
 const c=config(env); if(!c) return restart('unavailable');
 const params=new URL(request.url).searchParams;
 if(!validState(getState(request),params.get('state') || '')) return restart('expired');
 if(params.has('error')) return restart('canceled');
 const code=params.get('code');
 if(!code || code.length>2048 || params.getAll('code').length!==1) return restart('expired');
 try { return finish(await redeem(c,code)); }
 catch (e) {
  const stage=String(e?.message||'');
  return restart(/^(?:KOE\d{3}|kakao-exchange|kakao-network|kakao-http-[0-9]{3}|kakao-profile|firebase-sign)$/.test(stage) ? stage : 'failed');
 }
}
