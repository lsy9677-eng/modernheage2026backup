import { config, response, trustedOrigin } from './_common.js';
export function onRequestGet({request,env}) {
 if(!trustedOrigin(request)) return response('Not Found',404);
 return response(JSON.stringify({kakao:Boolean(config(env))}),200,{'Content-Type':'application/json; charset=utf-8'});
}
