import { callback, config, random, response, restart, setState, trustedOrigin } from '../_common.js';
export function onRequestGet({request,env}) {
 if(!trustedOrigin(request)) return response('Not Found',404);
 const c=config(env); if(!c) return restart('unavailable');
 const state=random();
 const target=new URL('https://kauth.kakao.com/oauth/authorize');
 target.search=new URLSearchParams({client_id:c.clientId,redirect_uri:callback,response_type:'code',state});
 return response(null,302,{Location:target.toString(),'Set-Cookie':setState(state)});
}
