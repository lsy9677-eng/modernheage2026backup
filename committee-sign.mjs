import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import {getDatabase,ref,get,set,update,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js';
import {canManage,resolveRole} from './access-policy.js?v=20261215_social';
import {inviteMessage,smsDraftUrl,tryDeviceShare,matchOfficerSlot,verifiedOfficerNumber} from './committee-share.mjs?v=20261215_common_sign';
import {committeeRoute,rememberCommitteeReturn} from './committee-route.mjs?v=20261215_common_sign';
const app=initializeApp({apiKey:"AIzaSyA3m3yVAGDsG_O-joG2TXAVn8akJJA_Q1s",authDomain:"modern-account-2026.firebaseapp.com",databaseURL:"https://modern-account-2026-default-rtdb.firebaseio.com",projectId:"modern-account-2026",appId:"1:533377628318:web:eef8c36ca949d54e85e38f"});
const db=getDatabase(app),auth=getAuth(app),$=id=>document.getElementById(id), status=s=>$('status').textContent=s;
const r=path=>ref(db,path), read=async path=>(await get(r(path))).val();
const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
const queryHash=new URLSearchParams(location.hash.slice(1));
const invite=queryHash.get('invite'), audienceMotion=queryHash.get('motion');
const routeKind=audienceMotion!==null?'motion':'invite', routeId=audienceMotion??invite;
const motionUrl=id=>new URL(committeeRoute('motion',id),location.origin).href;
const y=new URLSearchParams(location.search).get('year');
const kst=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'});
const shortDate=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const choices={yes:'찬성',no:'반대',abstain:'기권',signed:'서명 확인'};
function elt(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function button(text,fn,cls='secondary'){const b=elt('button',text,cls);b.type='button';b.onclick=fn;return b;}
async function copy(text){try{await navigator.clipboard.writeText(text);status('개별 링크를 복사했습니다. 해당 임원에게만 보내주세요.');}catch{status('자동 복사가 되지 않았습니다. 표시된 주소를 선택해 복사해 주세요.');}}

let shareAttempt=0, currentRoster={};
function showShareDraft(kind, text, name){
 const dialog=$('shareDraft'), sms=kind==='sms';
 $('shareHeading').textContent=`${name}님에게 ${sms?'문자':'카카오톡'} 보내기`;
 $('shareTip').textContent=sms?'회원 명부에서 받는 번호를 확인하고 있어요.':'메시지를 복사한 뒤 카카오톡에서 해당 임원의 1:1 대화에 붙여넣으세요.';
 $('shareText').value=text;$('shareStatus').textContent='';
 $('shareSms').hidden=true;$('shareSms').removeAttribute('href');
 if(!dialog.open)dialog.showModal();
}
async function prepareSms(person,text){
 const attempt=++shareAttempt, user=viewer;
 showShareDraft('sms',text,person.name);
 const match=matchOfficerSlot(person,currentRoster);
 let phone='';
 if(match){
  let timer;
  try{
   const verified=await Promise.race([
    read('clubData/members_acc/'+match.slot),
    new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2500);})
   ]);
   phone=verifiedOfficerNumber(person,match,verified);
  }catch{}finally{clearTimeout(timer);}
 }
 if(attempt!==shareAttempt||!activeManager||viewer!==user||!$('shareDraft').open)return;
 const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 $('shareTip').textContent=phone
  ?`명부에 등록된 번호(끝 ${phone.slice(-4)})를 받는 사람에 넣었어요. 문자 앱에서 번호와 내용을 확인한 뒤 전송하세요.`
  :'받는 번호를 하나로 확인하지 못했어요. 문자 앱에서 받는 사람을 직접 선택하세요.';
 $('shareSms').href=smsDraftUrl(text,apple,phone);$('shareSms').hidden=false;
 if((apple||/Android/i.test(navigator.userAgent))&&navigator.userActivation?.isActive!==false)$('shareSms').click();
}
$('shareClose').onclick=()=>$('shareDraft').close();
$('shareDraft').addEventListener('close',()=>{
 shareAttempt++;
 $('shareText').value='';$('shareStatus').textContent='';$('shareSms').removeAttribute('href');
});
$('shareCopy').onclick=async()=>{
 const message=$('shareText'); const text=message.value;
 if(!text)return;
 try{await navigator.clipboard.writeText(text);$('shareStatus').textContent='메시지를 복사했습니다. 해당 임원 1명에게만 보내 주세요.';}
 catch{message.focus();message.select();$('shareStatus').textContent='자동 복사가 되지 않았습니다. 선택한 메시지를 복사해 주세요.';}
};
async function shareInvite(kind, m, person, url){
 if(!activeManager||m.closedAt||Date.now()>=m.expiresAt)return status('이미 마감된 안건입니다.');
 const text=inviteMessage(person,kst.format(m.expiresAt),url,true);
 if(kind==='sms')return prepareSms(person,text);
 if(kind==='kakao') {
  status('공유 목록에서 카카오톡과 해당 임원의 1:1 대화를 선택하세요.');
  const result=await tryDeviceShare(navigator,text);
  if(result==='cancelled')return status('공유를 취소했습니다.');
  if(result==='handed-off')return;
  if(!activeManager)return;
 }
 shareAttempt++;showShareDraft(kind,text,person.name);
}
function input(label,name,value,limit){const e=elt('label',label), n=document.createElement('input');n.name=name;n.value=value||'';n.required=true;n.maxLength=limit;e.append(n);return e;}
function addRow(m={}){if($('recipients').children.length>=20)return status('한 안건에 최대 20명입니다.');const d=elt('div',null,'row');d.append(input('임원 이름','name',m.name,60),input('직책','role',m.role,40),button('빼기',()=>d.remove()));$('recipients').append(d);}
function report(m,votes,finalized=false){
 const list=Object.values(votes||{});const selected=list.filter(x=>x.share===true);
 const text=m.mode==='vote'?`찬성 ${list.filter(x=>x.choice==='yes').length}명 · 반대 ${list.filter(x=>x.choice==='no').length}명 · 기권 ${list.filter(x=>x.choice==='abstain').length}명`:`서명 ${list.length}명`;
 const out=$('printBody');out.replaceChildren(elt('small','모던 테니스회 · 회원 공유용'),elt('h1',m.title),elt('p',m.body,'pre'),
 elt('p',`${text} / 요청 ${Object.keys(m.people).length}명`),elt('p',finalized?'안건 마감 · 가결 여부는 회칙에 따라 별도 확인':'진행 중 · 중간 집계'));
 if(m.auditYear)out.append(elt('p',`관련 감사보고서: ${m.auditYear}년도`));
 out.append(elt('h2','공개에 동의한 서명'),elt('p','임원별 초대 링크로 제출한 기록입니다. 서명 원본 이미지와 전화번호, 개인별 찬반·메모는 포함하지 않습니다.'));
 selected.sort((a,b)=>a.at-b.at).forEach(x=>out.append(elt('p',`${x.role} ${x.name} · ${kst.format(x.at)}`)));
 if(!selected.length)out.append(elt('p','공개에 동의한 서명이 없습니다.'));
 $('printout').hidden=false;$('printout').scrollIntoView({behavior:'smooth'});
}
let viewer=null, activeManager=false, editing=null, motionBusy=false;
const motionPath=id=>'committeeMotions/'+id;
const audiencePath=id=>'committeeAudience/'+id;
function audienceUpdate(id, people, existing={}){
 const patch={}, missing=[];
 for(const [token,p] of Object.entries(people)){
  const match=matchOfficerSlot(p,currentRoster);
  if(!match||(Object.hasOwn(existing,match.id)&&existing[match.id]!==token)||Object.hasOwn(patch,audiencePath(id)+'/'+match?.id)){
   missing.push(p.name);continue;
  }
  if(!Object.hasOwn(existing,match.id))patch[audiencePath(id)+'/'+match.id]=token;
 }
 return {patch,missing};
}
async function shareCommon(m,id){
 const url=motionUrl(id);
 const text=`[모던 테니스회] 운영위원회 전자서명 요청\n모던 회계에 로그인한 뒤 본인 응답을 제출해 주세요.\n마감: ${kst.format(m.expiresAt)} (한국시간)\n${url}`;
 const result=await tryDeviceShare(navigator,text);
 if(result==='unavailable'&&activeManager){shareAttempt++;showShareDraft('kakao',text,'지정 임원');$('shareTip').textContent='메시지를 복사해 임원 단체 채팅방에 붙여넣으세요. 지정된 임원만 본인 응답을 제출할 수 있어요.';}
}
function archivePatch(id,m){
 const path=motionPath(id);
 return {...(m.closedAt?{}:{[path+'/closedAt']:serverTimestamp()}),[path+'/archivedAt']:serverTimestamp()};
}
function editor(m=null,id=null){
 const f=$('create');
 f.reset();$('recipients').replaceChildren();
 f.elements.deadline.value=shortDate(new Date(Date.now()+2*86400000));
 if(/^20\d{2}$/.test(y||'')) f.elements.auditYear.value=y;
 editing=m?{id,m}:null;
 $('editorTitle').textContent=m?'저장된 안건 수정':'새 서명 링크 만들기';
 $('saveMotion').textContent=m?'수정 저장 및 새 링크 발급':'안건 저장 및 링크 만들기';
 $('editorNote').hidden=$('cancelEdit').hidden=!m;
 if(!m)return;
 for(const field of ['title','body','mode','auditYear'])f.elements[field].value=m[field]||'';
 if(m.expiresAt>Date.now()&&m.expiresAt<Date.now()+14*86400000) f.elements.deadline.value=shortDate(new Date(m.expiresAt));
 Object.values(m.people||{}).forEach(addRow);
 $('editorTitle').scrollIntoView({behavior:'smooth',block:'start'});
 f.elements.title.focus({preventScroll:true});
}
async function archiveMotion(id,m,trigger){
 if(motionBusy||!activeManager||!confirm('이 안건을 목록에서 삭제할까요? 기존 링크는 닫히지만 안건·응답은 보관한 안건에서 확인할 수 있습니다.'))return;
 motionBusy=trigger.disabled=true;
 try{
  await update(ref(db),archivePatch(id,m));
  if(editing?.id===id)editor();
  $('printout').hidden=true;
  await showMotions();status('저장 목록에서 삭제했습니다. 이전 서명은 보관한 안건에서 볼 수 있습니다.');
 }catch{status('삭제하지 못했습니다. 먼저 목록을 새로고침해 주세요.');}
 finally{motionBusy=trigger.disabled=false;}
}
async function showMotions(){
 const container=$('motions');container.replaceChildren(elt('p','불러오는 중…'));
 try{
  const records=Object.entries(await read('committeeMotions')||{}).sort((a,b)=>b[1].createdAt-a[1].createdAt);
  if(!activeManager)return;
  const archived=$('archivedMotions');
  container.replaceChildren();archived.replaceChildren();
  const recent=records.filter(([,m])=>!m.archivedAt);
  $('archiveList').hidden=recent.length===records.length;
  if(!recent.length)container.append(elt('p','저장된 안건이 없습니다.'));
  for(const [id,m] of records){
   const d=elt('article',null,'card'), details=elt('details'), summary=elt('summary',m.title);
   details.append(summary,elt('p',`${m.mode==='vote'?'찬반·기권':'서명만'} · ${m.archivedAt?'보관':m.closedAt?'마감':Date.now()>=m.expiresAt?'기간 종료':'응답 가능'} · ${kst.format(m.expiresAt)}`),elt('p',m.body,'pre'));
   if(m.auditYear)details.append(elt('p',`관련 감사보고서: ${m.auditYear}년도`));
   const area=elt('div');details.append(area);
   const load=async()=>{
    try {
     const [rawResponses,rawAudience]=await Promise.all([read('committeeResponses/'+id),read(audiencePath(id))]);
     const responses=rawResponses||{}, mapped=rawAudience||{};if(!activeManager)return;
     area.replaceChildren(button('회원 공유용 결과표',()=>report(m,responses,!!m.closedAt||Date.now()>=m.expiresAt)));
     if(!m.closedAt&&Date.now()<m.expiresAt){
      const registered=new Set(Object.values(mapped));
      const open=Object.keys(m.people).filter(token=>!responses[token]);
      if(open.length&&open.every(token=>registered.has(token))){
       const url=motionUrl(id), field=document.createElement('input');field.readOnly=true;field.value=url;field.setAttribute('aria-label','공용 서명 링크');
       area.append(elt('p','이 안건의 공용 링크 · 지정 임원만 서명 가능'),field,button('공용 링크 복사',async()=>{try{await navigator.clipboard.writeText(url);status('공용 링크를 복사했습니다. 임원 단톡방에 공유할 수 있어요.');}catch{field.focus();field.select();status('주소가 선택됐습니다. 복사해 주세요.');}}),button('카카오톡으로 공용 링크 보내기',()=>shareCommon(m,id),'kakao-button'));
      }else if(open.length){
       area.append(button('이전 안건의 공용 링크 준비',async e=>{
        const b=e.currentTarget;b.disabled=true;
        try{
         const {patch,missing}=audienceUpdate(id,Object.fromEntries(Object.entries(m.people).filter(([t])=>open.includes(t))),mapped);
         if(missing.length)return status('명부에서 다시 확인할 임원: '+missing.join(', ')+' · 안건 수정에서 현재 임원을 지정해 주세요.');
         if(Object.keys(patch).length)await update(ref(db),patch);
         await load();status('공용 링크를 준비했습니다. 기존 응답은 그대로입니다.');
        }catch{status('공용 링크를 준비하지 못했습니다. 목록을 새로고침해 주세요.');}
        finally{b.disabled=false;}
       }));
      }
     }
     if(!m.archivedAt)area.append(button('수정',()=>{if(!motionBusy)editor(m,id);}),button('삭제 (보관)',event=>archiveMotion(id,m,event.currentTarget)));
     if(!m.closedAt&&Date.now()<m.expiresAt)area.append(button('응답 마감',async()=>{if(!confirm('지금 마감하면 임원들이 더 이상 제출할 수 없습니다. 마감할까요?'))return;try{await set(r('committeeMotions/'+id+'/closedAt'),serverTimestamp());$('printout').hidden=true;await showMotions();status('안건을 마감했습니다.');}catch{status('마감하지 못했습니다. 다시 확인해 주세요.');}}));
     for(const [key, person] of Object.entries(m.people)){
      const vote=responses[key], line=elt('div',null,'row');
      line.append(elt('strong',`${person.role} ${person.name}`));
      if(vote){line.append(elt('span',`${choices[vote.choice]} · ${kst.format(vote.at)}`));if(vote.memo)line.append(elt('p',vote.memo,'pre'));}
      else if(!m.closedAt&&Date.now()<m.expiresAt&&Object.values(mapped).includes(key)){
       const url=motionUrl(id), actions=elt('div',null,'tools');
       actions.append(button('문자 안내',()=>shareInvite('sms',m,person,url)));
       line.append(elt('span','미응답'),actions);
      }
      else line.append(elt('span','미응답'));
      area.append(line);
     }
    }catch{status('응답 내역을 불러오지 못했습니다.');}
   };
   details.addEventListener('toggle',()=>{if(details.open)void load();});
   d.append(details);(m.archivedAt?archived:container).append(d);
  }
 }catch{if(activeManager){container.replaceChildren();status('안건을 불러오지 못했습니다. 관리자·총무 권한과 연결을 확인하세요.');}}
}
let signerGeneration=0;
async function loadSigner(user){
 const version=++signerGeneration;
 for(const id of ['recipient','recipientVerify','recipientLogin'])$(id).hidden=true;
 $('respond').reset();
 $('respond').onsubmit=null;
 const valid=committeeRoute(routeKind,routeId);
 if(!valid)return status('올바른 서명 링크가 아닙니다.');
 if(!user){
  $('recipientLogin').hidden=false;status('');
  $('signInForMotion').onclick=()=>{try{rememberCommitteeReturn(window.sessionStorage,routeKind,routeId);}catch{}};
  return;
 }
 status('서명 대상 확인 중…');
 try{
  const proof=await read('accountAccess/memberAutoRoles/'+user.uid);
  if(version!==signerGeneration)return;
  if(!/^[A-Za-z0-9_-]{1,60}$/.test(String(proof?.id??''))){
   $('recipientVerify').hidden=false;return status('이 계정에서 처음 한 번 본인 회원 정보를 확인해 주세요.');
  }
  const token=routeKind==='motion'?await read(audiencePath(routeId)+'/'+String(proof.id)):routeId;
  if(!/^[a-f0-9]{48}$/.test(token||''))return status('이 계정은 이 안건의 서명 대상이 아닙니다.');
  if(routeKind==='motion'){
   const submitted=await read('committeeResponses/'+routeId+'/'+token);
   if(version!==signerGeneration)return;
   if(submitted)return status('이미 본인 응답을 제출했습니다.');
  }
  const l=await read('committeeLinks/'+token);
  if(version!==signerGeneration)return;
  if(!l||Date.now()>=l.expiresAt||(routeKind==='motion'&&l.motionId!==routeId))return status('마감됐거나 유효하지 않은 안건입니다.');
  const form=$('respond');
  $('recipient').hidden=false;$('choices').hidden=l.mode==='sign';$('choices').disabled=l.mode==='sign';
  $('motionTitle').textContent=l.title;$('motionBody').textContent=l.body;
  $('recipientInfo').textContent=`${l.role} ${l.name}님 본인 응답`;
  $('recipientDeadline').textContent=`제출 기한: ${kst.format(l.expiresAt)} · 로그인 확인됨`;
  form.hidden=false;form.elements.name.value=l.name;
  status('');
  form.onsubmit=async e=>{
   e.preventDefault();const f=new FormData(e.currentTarget), b=e.submitter;
   if(auth.currentUser?.uid!==user.uid||!f.has('confirm'))return;
   b.disabled=true;status('제출 중…');
   try{
    await set(r(`committeeResponses/${l.motionId}/${token}`),{name:l.name,role:l.role,choice:l.mode==='sign'?'signed':f.get('choice'),memo:f.get('memo').trim(),share:f.has('share'),at:serverTimestamp()});
    if(version!==signerGeneration)return;
    form.hidden=true;status('본인 응답을 제출했습니다.');
   }catch{if(version===signerGeneration)status('제출하지 못했습니다. 중복 제출, 서명 자격 또는 안건 마감 여부를 확인하세요.');}
   finally{b.disabled=false;}
  };
 }catch{
  if(version===signerGeneration)status(routeKind==='invite'?'사용할 수 없는 이전 링크입니다. 공용 링크를 받았는지 확인해 주세요.':'마감된 안건이거나 이 계정으로 서명할 수 없습니다.');
 }
}
if(routeId!==null){
 const verify=$('verifySigner');
 verify.onsubmit=async e=>{
  e.preventDefault();const user=auth.currentUser,b=e.submitter;
  if(!user)return;const f=new FormData(verify);
  b.disabled=true;status('회원 정보 확인 중…');
  try{
   const response=await fetch('/api/membership/verify',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await user.getIdToken()},body:JSON.stringify({name:f.get('name'),phone:f.get('phone')})});
   if(auth.currentUser?.uid!==user.uid)return;
   if(response.ok){verify.reset();await loadSigner(user);}
   else status(response.status===429?'확인 요청이 많아요. 잠시 후 다시 시도해 주세요.':'명부에 등록된 이름과 휴대폰 번호를 확인해 주세요.');
  }catch{status('회원 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');}
  finally{b.disabled=false;}
 };
 onAuthStateChanged(auth,user=>{void loadSigner(user);});
}else{
 const form=$('create');
 form.elements.deadline.min=shortDate(new Date());form.elements.deadline.max=shortDate(new Date(Date.now()+13*86400000));
 editor();
 $('cancelEdit').onclick=()=>{if(!motionBusy)editor();};
 $('add').onclick=()=>addRow();$('refresh').onclick=showMotions;
 const rolePattern=/회장|총무|이사/;
 let roster=[];
 $('roster').onchange=e=>{if(e.target.value!=='')addRow(roster[Number(e.target.value)]);e.target.value='';};
 onAuthStateChanged(auth,async user=>{
   viewer=user;activeManager=false;currentRoster={};if($('shareDraft').open)$('shareDraft').close();$('admin').hidden=true;$('needAccess').hidden=true;$('printout').hidden=true;$('motions').replaceChildren();$('archivedMotions').replaceChildren();$('archiveList').hidden=true;$('printBody').replaceChildren();editor();
   let grant=null;
   if(user)try{grant=await read('accountAccess/roles/'+user.uid);}catch{}
   if(user!==viewer)return;
   if(!user||!canManage(resolveRole(user,grant))) {$('needAccess').hidden=false;return;}
   activeManager=true;$('admin').hidden=false;void showMotions();
   try{
    const publicMembers=await read('clubData/membersPublic')||{};
    if(!activeManager||viewer!==user)return;
    currentRoster=publicMembers;
    roster=Object.values(currentRoster).filter(x=>rolePattern.test(x?.role||'')&&!/전회장|전년회장|고문/.test(x.role)&&!/탈퇴|제명|휴회|탈퇴회원/.test(x.status||'')&&x.name);
    const drop=$('roster');drop.replaceChildren(new Option('임원 선택',''));
    roster.forEach((m,i)=>drop.append(new Option(m.role+' '+m.name,String(i))));
   }catch{}
 });
 form.onsubmit=async e=>{
   e.preventDefault();if(!activeManager||motionBusy)return;
   const f=new FormData(form), deadline=String(f.get('deadline')), expiresAt=Date.parse(deadline+'T23:59:59+09:00');
   const title=f.get('title').trim(), body=f.get('body').trim(), mode=f.get('mode'), auditYear=f.get('auditYear').trim();
   const peopleInput=[...$('recipients').children].map(el=>Object.fromEntries([...el.querySelectorAll('input')].map(n=>[n.name,n.value.trim()])));
   if(!title||!body||!Number.isFinite(expiresAt)||expiresAt<=Date.now()||expiresAt>Date.now()+14*86400000)return status('제목·내용과 14일 이내 마감일을 확인하세요.');
   if(!peopleInput.length||peopleInput.some(v=>!v.name||!v.role)||new Set(peopleInput.map(v=>v.name+'\n'+v.role)).size!==peopleInput.length)return status('대상 임원을 한 명 이상 입력하고 중복을 확인하세요.');
   const previous=editing;
   if(previous&&!confirm('기존 링크를 닫고 새 링크를 발급할까요? 기존 제출 내역은 원본에 보관됩니다.'))return;
   const id=hex(16), people={}, patch=previous?archivePatch(previous.id,previous.m):{};
   for(const p of peopleInput){
    const token=hex(24);people[token]=p;
    patch['committeeLinks/'+token]={...p,motionId:id,title,body,mode,expiresAt};
   }
   const mapping=audienceUpdate(id,people);
   if(mapping.missing.length)return status('임원 명부에서 한 명으로 확인되지 않습니다: '+mapping.missing.join(', '));
   Object.assign(patch,mapping.patch);
   patch['committeeMotions/'+id]={title,body,mode,expiresAt,people,createdAt:serverTimestamp(),createdBy:viewer.uid,...(auditYear?{auditYear}:{})};
   const submit=e.submitter;
   motionBusy=true;submit.disabled=true;status('안건과 개별 링크 저장 중…');
   try{await update(ref(db),patch);editor();$('printout').hidden=true;await showMotions();status(previous?'수정했습니다. 새 공용 링크를 다시 공유해 주세요. 이전 응답은 보관했습니다.':'저장했습니다. 아래 안건에서 공용 링크를 복사하세요.');}
   catch{status('저장하지 못했습니다. 권한 및 연결을 확인하세요.');}
   finally{motionBusy=false;submit.disabled=false;}
 };
}
