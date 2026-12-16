const STAFF=new Set(['treasurer','director','auditor','viewer','ledgerEditor']);
const TITLE_ROLE=new Map([
 ['총무','treasurer'], ['부총무','ledgerEditor'], ['(부)총무','ledgerEditor'], ['재무이사','ledgerEditor'],
 ['경기이사','director'], ['부경기이사','director'], ['(부)경기이사','director'], ['감사','auditor']
]);
export const recommendedAppRole = item => item?.auto && !['owner','revoked'].includes(item.state)
    ? TITLE_ROLE.get(String(item.rosterRole||'').replace(/\s/g,'')) || '' : '';
export const hasRoleReview = item => {
 const suggested = recommendedAppRole(item);
 return !!suggested && suggested!==item.state;
};
export const isAccessException = item => item?.state==='requested' && !item.auto;
const ACTIVE=new Set(['남성','여성','부부(남)','부부(여)']);
const PROVIDERS={google:'Google',kakao:'카카오',naver:'네이버',email:'이메일'};
const prefix=uid=>/^mk_[a-zA-Z0-9_-]{43}$/.test(uid)?'kakao':/^mn_[a-zA-Z0-9_-]{43}$/.test(uid)?'naver':'';
export function sessionLogin(result){
 const c=result?.claims||{}, sp=result?.signInProvider||c.firebase?.sign_in_provider;
 const method=sp==='google.com'?'google':sp==='password'?'email':sp==='custom'&&['kakao','naver'].includes(c.modernProvider)?c.modernProvider:'';
 const at=Number(c.auth_time)*1000;
 if(!method||!Number.isSafeInteger(at)||at<=0)return null;
 return {method,at,email:typeof c.email==='string'?c.email:''};
}
export function directoryRows({roles={},requests={},logins={},members={},roster={},ownerUid='',ownerName='관리자'}={}){
 const current=new Map();
 for(const entry of Object.values(roster)){
  if(entry?.id==null)continue;
  const key=String(entry.id);if(current.has(key))current.set(key,null);else current.set(key,entry);
 }
 const uids=new Set([...Object.keys(roles),...Object.keys(requests),...Object.keys(logins),...Object.keys(members),...(ownerUid?[ownerUid]:[])]);
 return [...uids].map(uid=>{
  const grant=roles[uid], request=requests[uid], member=members[uid], person=current.get(String(member?.id));
  const methods=Object.entries(logins[uid]||{}).filter(([provider,event])=>Object.hasOwn(PROVIDERS,provider)&&Number.isFinite(event?.at)).sort((a,b)=>b[1].at-a[1].at);
  const last=methods[0], kind=prefix(uid);
  const names=new Set(methods.map(([p])=>PROVIDERS[p]));if(kind)names.add(PROVIDERS[kind]);
  const emailKnown=!!last||!!grant?.email||!!request?.email||!!kind;
  const email=last?.[1].email??grant?.email??request?.email??'';
  const auto=!!member&&person?.name===member.name&&ACTIVE.has(person?.status);
  const state=uid===ownerUid?'owner':grant?.role==='revoked'?'revoked':STAFF.has(grant?.role)?grant.role:auto?'auto':member?'inactive':request?.status==='pending'?'requested':'pending';
  const rosterRole=auto && typeof person.role==='string' ? person.role.trim() : '';
  const rosterMemberId=member && person?.name===member.name ? String(member.id) : "";
  return {uid,rosterMemberId,rosterRole,name:member?.name||grant?.name||request?.name||(uid===ownerUid?ownerName:`미확인 계정 (…${uid.slice(-6)})`),email,emailKnown,methods:[...names],lastMethod:last&&PROVIDERS[last[0]],lastAt:last?.[1].at||0,memberStatus:person?.status||'',state,auto};
 }).sort((a,b)=>Number(b.state==='owner')-Number(a.state==='owner')||a.name.localeCompare(b.name,'ko')||a.uid.localeCompare(b.uid));
}

/** Display categories only. Account grants remain independent from positions in the roster. */
export function directoryCategory(item) {
 if (['revoked','pending','requested','inactive'].includes(item.state)) return 'other';
 const title=item.rosterRole || '';
 if (item.state==='auditor' || /감사/.test(title)) return 'audit';
 if (['owner','treasurer','director','ledgerEditor'].includes(item.state) ||
   (/회장|총무|이사/.test(title) && !/고문|전년|전임|전회장|역대/.test(title))) return 'executive';
 return 'member';
}
