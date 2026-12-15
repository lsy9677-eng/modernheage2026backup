// Keep invite links in the device's draft; never call a messaging service or send automatically.
export function inviteMessage(person, deadline, url, common=false) {
 return [
  '[모던 테니스회] 운영위원회 전자서명 요청',
  `${person.name}님, 아래 개인 링크에서 안건을 확인하고 응답해 주세요.`,
  `마감: ${deadline} (한국시간)`,
  url,
  common?'모던 회계에 로그인한 지정 임원만 본인 응답을 제출할 수 있어요.':'본인 전용 링크입니다. 다른 사람에게 전달하지 말아 주세요.'
 ].join('\n');
}
const activeStatuses=new Set(['남성','여성','부부(남)','부부(여)']);
const sameOfficer=(a,b)=>!!a&&!!b&&String(a.name??'').trim()===String(b.name??'').trim()&&String(a.role??'').trim()===String(b.role??'').trim();
export function matchOfficerSlot(person, members) {
 const hits=Object.entries(members||{}).filter(([,m])=>sameOfficer(m,person));
 if(hits.length!==1)return null;
 const [slot,entry]=hits[0];
 const id=String(entry.id??'');
 return activeStatuses.has(entry.status)&&/^\d{1,12}$/.test(slot)&&/^[A-Za-z0-9_-]{1,60}$/.test(id)?{slot,id}:null;
}
function mobileNumber(value) {
 const raw=String(value??'').trim();
 if(!/^\+?[0-9(). -]+$/.test(raw))return '';
 const digits=raw.replace(/[(). -]/g,'').replace(/^\+82/,'0');
 return /^01[016789]\d{7,8}$/.test(digits)?digits:'';
}
export function verifiedOfficerNumber(person, match, current) {
 if(!match||!current||String(current.id??'')!==match.id||!sameOfficer(person,current)||!activeStatuses.has(current.status))return '';
 return mobileNumber(current.phone);
}
export function smsDraftUrl(text, apple=false, phone='') {
 const recipients=[...new Set((Array.isArray(phone)?phone:[phone]).map(mobileNumber).filter(Boolean))].join(',');
 return `sms:${recipients}${apple?'&':'?'}body=${encodeURIComponent(text)}`;
}
export async function tryDeviceShare(nav, text) {
 const data={text};
 if(typeof nav.share!=='function')return 'unavailable';
 try{
  if(typeof nav.canShare==='function'&&!nav.canShare(data))return 'unavailable';
  await nav.share(data);
  // Resolving means the device accepted the handoff, not that a message was sent.
  return 'handed-off';
 }catch(e){return e?.name==='AbortError'?'cancelled':'unavailable';}
}

export function motionPurgePatch(id,motion) {
 if(!/^[a-f0-9]{32}$/.test(id)||!motion?.people)throw new Error('invalid motion');
 const patch={['committeeMotions/'+id]:null,['committeeAudience/'+id]:null,['committeeResponses/'+id]:null};
 for(const token of Object.keys(motion.people)){
  if(!/^[a-f0-9]{48}$/.test(token))throw new Error('invalid invite');
  patch['committeeLinks/'+token]=null;
 }
 return patch;
}
