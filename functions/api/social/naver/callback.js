import { finish, response, trustedOrigin, validState } from '../_common.js';
import { naverConfig, naverRedeem, readState, naverRedirect, stateCookie } from './_flow.js';
export async function onRequestGet({request,env}) {
 if(!trustedOrigin(request))return response('Not Found',404);
 const c=naverConfig(env); if(!c)return naverRedirect('unavailable');
 const query=new URL(request.url).searchParams, state=query.get('state')||'';
 if(!validState(readState(request),state)||query.getAll('state').length!==1)return naverRedirect('expired');
 if(query.has('error')) return naverRedirect('canceled');
 const code=query.get('code');
 if(!code||code.length>2048||query.getAll('code').length!==1)return naverRedirect('expired');
 try {return finish(await naverRedeem(c,code,state),{provider:'naver',clearCookie:stateCookie('')});}
 catch(e){const stage=String(e?.message);return naverRedirect(/^(?:naver-exchange(?:-(?:network|redirect|response|invalid_client|invalid_grant|invalid_request|unauthorized_client|unsupported_grant_type|invalid_request_ip|access_denied))?|naver-profile|firebase-sign)$/.test(stage)?stage:'failed');}
}
