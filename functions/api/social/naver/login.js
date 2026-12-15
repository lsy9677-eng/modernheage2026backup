import { random, response, trustedOrigin } from '../_common.js';
import { callbackURL, naverConfig, naverRedirect, stateCookie } from './_flow.js';
export function onRequestGet({request,env}) {
 if(!trustedOrigin(request))return response('Not Found',404);
 const c=naverConfig(env); if(!c)return naverRedirect('unavailable');
 const state=random();
 const target=new URL('https://nid.naver.com/oauth2.0/authorize');
 target.search=new URLSearchParams({response_type:'code',client_id:c.clientId,redirect_uri:callbackURL,state});
 return response(null,302,{Location:target.toString(),'Set-Cookie':stateCookie(state)});
}
