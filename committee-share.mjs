// Keep invite links in the device's draft; never call a messaging service or send automatically.
export function inviteMessage(person, deadline, url) {
 return [
  '[모던 테니스회] 운영위원회 전자서명 요청',
  `${person.name}님, 아래 개인 링크에서 안건을 확인하고 응답해 주세요.`,
  `마감: ${deadline} (한국시간)`,
  url,
  '본인 전용 링크입니다. 다른 사람에게 전달하지 말아 주세요.'
 ].join('\n');
}
export function smsDraftUrl(text, apple=false) {
 return `sms:${apple?'&':'?'}body=${encodeURIComponent(text)}`;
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
