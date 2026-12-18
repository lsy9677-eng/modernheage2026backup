import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import {getDatabase,ref,get,set,update,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js';
import {canManage,resolveRole,OWNER_UID} from './access-policy.js?v=20261215_social';
import {inviteMessage,smsDraftUrl,tryDeviceShare,matchOfficerSlot,verifiedOfficerNumber,motionPurgePatch} from './committee-share.mjs?v=20261215_committee_batch';
import {standingIdsFromRecord,eligibleCommitteeMembers,standingMembersForMotion} from './committee-standing.mjs?v=20261217';
import {NOTICE_ROOT, disclosureFor, memberDisclosures} from './committee-disclosure.mjs?v=20261218_public';
import {disclosureDetails} from './committee-disclosure-view.mjs?v=20261218_public';
import {committeeRoute,rememberCommitteeReturn} from './committee-route.mjs?v=20261215_common_sign';
const app=initializeApp({apiKey:"AIzaSyA3m3yVAGDsG_O-joG2TXAVn8akJJA_Q1s",authDomain:"modern-account-2026.firebaseapp.com",databaseURL:"https://modern-account-2026-default-rtdb.firebaseio.com",projectId:"modern-account-2026",appId:"1:533377628318:web:eef8c36ca949d54e85e38f"});
const db=getDatabase(app),auth=getAuth(app),$=id=>document.getElementById(id), status=s=>$('status').textContent=s;
const r=path=>ref(db,path), read=async path=>(await get(r(path))).val();
const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
const queryHash=new URLSearchParams(location.hash.slice(1));
const invite=queryHash.get('invite'), audienceMotion=queryHash.get('motion');
const routeKind=audienceMotion!==null?'motion':'invite', routeId=audienceMotion??invite;
const motionUrl=id=>new URL(committeeRoute('motion',id),location.origin).href;
const search=new URLSearchParams(location.search);
const y=search.get('year');
const kst=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'});
const shortDate=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const choices={yes:'찬성',no:'반대',abstain:'기권',signed:'서명 확인'};
function elt(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function button(text,fn,cls='secondary'){const b=elt('button',text,cls);b.type='button';b.onclick=fn;return b;}


let shareAttempt=0, currentRoster={};
function showShareDraft(kind, text, name){
 const dialog=$('shareDraft'), sms=kind==='sms';
 $('shareHeading').textContent=`${name}님에게 ${sms?'문자':'카카오톡'} 보내기`;
 $('shareTip').textContent=sms?'회원 명부에서 받는 번호를 확인하고 있어요.':'메시지를 복사한 뒤 카카오톡에서 해당 임원의 1:1 대화에 붙여넣으세요.';
 $('shareText').value=text;$('shareStatus').textContent='';
 $('shareSms').hidden=true;$('shareSms').removeAttribute('href');
 if(!dialog.open)dialog.showModal();
}
async function readOfficerPhone(person){
 const match=matchOfficerSlot(person,currentRoster);
 if(!match)return '';
 let timer;
 try{
  const privateRecord=await Promise.race([read('clubData/members_acc/'+match.slot),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2200);})]);
  return verifiedOfficerNumber(person,match,privateRecord);
 }catch{return '';}finally{clearTimeout(timer);}
}
async function prepareSms(person,text,batch=null){
 const attempt=++shareAttempt, user=viewer;
 showShareDraft('sms',text,batch?'미응답 임원':person.name);
 const names=batch||[person], resolved=await Promise.all(names.map(readOfficerPhone));
 if(attempt!==shareAttempt||!activeManager||viewer!==user||!$('shareDraft').open)return;
 const phones=[...new Set(resolved.filter(Boolean))];
 const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const missing=names.filter((_,i)=>!resolved[i]).map(p=>p.name);
 if(batch){
  $('shareHeading').textContent='단체 문자 작성';
  $('shareTip').textContent=`미응답 임원 ${names.length}명 중 받는 번호 ${phones.length}개를 넣었어요.`+
   (missing.length?` 번호를 직접 확인할 임원: ${missing.join(', ')}.`:'')+
   ' 문자 앱에서 받는 사람과 내용을 확인하세요. 단체 대화로 보내면 수신자끼리 번호가 보일 수 있습니다.';
 }else{
  const phone=phones[0];
  $('shareTip').textContent=phone
   ?`명부에 등록된 번호(끝 ${phone.slice(-4)})를 받는 사람에 넣었어요. 문자 앱에서 번호와 내용을 확인한 뒤 전송하세요.`
   :'받는 번호를 하나로 확인하지 못했어요. 문자 앱에서 받는 사람을 직접 선택하세요.';
 }
 $('shareSms').href=smsDraftUrl(text,apple,phones);$('shareSms').hidden=false;
 if(!batch&&(apple||/Android/i.test(navigator.userAgent))&&navigator.userActivation?.isActive!==false)$('shareSms').click();
}
$('shareClose').onclick=()=>$('shareDraft').close();
$('shareDraft').addEventListener('close',()=>{
 shareAttempt++;
 $('shareText').value='';$('shareStatus').textContent='';$('shareSms').removeAttribute('href');
});
$('shareCopy').onclick=async()=>{
 const message=$('shareText'); const text=message.value;
 if(!text)return;
 try{await navigator.clipboard.writeText(text);$('shareStatus').textContent='메시지를 복사했습니다. 지정된 임원에게 보내 주세요.';}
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
let roster=[], rosterReady=false;
const maxOfficers=50;
const officerKey=m=>`${String(m?.name||'').trim()}\n${String(m?.role||'').trim()}`;
const checkedBoxes=()=>[...$('roster').querySelectorAll('input:checked')];
const standingPath='committeeStandingMembers';
let standingIds=new Set(), standingReady=false, standingBusy=false;
const standingChecks=()=>[...$('standingRoster').querySelectorAll('input')];
const selectedStanding=()=>standingChecks().filter(e=>e.checked).map(e=>e.value);
const hasOwner=()=>activeManager&&viewer?.uid===OWNER_UID&&auth.currentUser?.uid===OWNER_UID;
function updateStandingCount(){
 const count=selectedStanding().length;
 $('standingCount').textContent=`· ${count}명 선택`;
 $('standingSave').disabled=!hasOwner()||!standingReady||standingBusy;
 $('standingSelectAll').disabled=!roster.length||standingBusy;
 $('standingClear').disabled=!roster.length||standingBusy;
}
function drawStanding(){
 const box=$('standingRoster');box.replaceChildren();
 for(const m of roster){
  const label=elt('label',null,'officer-option'), check=document.createElement('input');
  check.type='checkbox';check.value=m.memberId;check.checked=standingIds.has(m.memberId);
  check.addEventListener('change',updateStandingCount);
  label.append(check,document.createTextNode(`${m.role} ${m.name}`));box.append(label);
 }
 updateStandingCount();
}
function updateCount(){
 const count=checkedBoxes().length, listed=roster.length;
 $('rosterAll').checked=listed>0&&count===listed;
 $('rosterAll').indeterminate=count>0&&count<listed;
 $('rosterAll').disabled=!listed;
 $('rosterClear').disabled=!listed;
 $('selectionCount').textContent=`${count+$('recipients').childElementCount}명 선택`;
}
function renderRoster(people=[]){
 const selected=new Set(people.map(officerKey));
 const box=$('roster');box.replaceChildren();
 for(const [i,m] of roster.entries()){
  const label=elt('label',null,'officer-option'), check=document.createElement('input');
  check.type='checkbox';check.value=String(i);check.checked=selected.has(officerKey(m));
  check.addEventListener('change',updateCount);label.append(check,document.createTextNode(`${m.role} ${m.name}`));box.append(label);
 }
 updateCount();
}
function addRow(m={}){
 if($('recipients').childElementCount+checkedBoxes().length>=maxOfficers)return editorFeedback('한 안건에 최대 50명입니다.',true);
 const d=elt('div',null,'row');d.append(input('임원 이름','name',m.name,60),input('직책','role',m.role,40),button('빼기',()=>{d.remove();updateCount();}));$('recipients').append(d);updateCount();
}
function editorFeedback(message,error=false){
 const out=$('editorStatus');out.textContent=message;out.style.color=error?'#962b27':'';
}
function groupDraft(m,id,people){
 if(!activeManager||m.closedAt||Date.now()>=m.expiresAt)return status('이미 마감된 안건입니다.');
 const text=`[모던 테니스회] 운영위원회 전자서명 요청\n모던 회계에 로그인한 뒤 본인 응답을 제출해 주세요.\n마감: ${kst.format(m.expiresAt)} (한국시간)\n${motionUrl(id)}`;
 return prepareSms(null,text,people);
}
function report(d, published=false){
 const out=$('printBody');
 out.replaceChildren(elt('small','모던 테니스회 · 회원 공유용'),elt('h1',d.title),
  elt('p',published?'마감 · 회원 게시 기록':'마감 · 회원 공지용'),disclosureDetails(document,d));
 $('printout').hidden=false;$('printout').scrollIntoView({behavior:'smooth'});
}
function directResultLink(id){
 return './committee-sign.html?view=results#result='+id;
}
async function saveDisclosure(id, label, existing=false){
 const user=viewer;
 if(!activeManager||!user||auth.currentUser?.uid!==user.uid||motionBusy)return;
 const message=existing?'이 안건을 회원 공지에서 내릴까요? 기존 제출 기록과 이미 저장한 PDF는 변경되지 않습니다.'
  :'이 안건의 내용, 응답 집계와 공개 동의자의 제출 기록을 앱에서 로그인한 열람 회원에게 게시할까요?';
 if(!confirm(message))return;
 motionBusy=true;
 try{
  if(existing){
   await set(r(NOTICE_ROOT+'/'+id),null);
  }else{
   const [motion,answers]=await Promise.all([read(motionPath(id)),read('committeeResponses/'+id)]);
   if(!activeManager||viewer!==user||auth.currentUser?.uid!==user.uid)return;
   const result=disclosureFor(id,motion,answers);
   if(!result){status('마감되고 응답이 있는 안건만 게시할 수 있습니다.');return;}
   await set(r(NOTICE_ROOT+'/'+id),result);
  }
  if(viewer!==user)return;
  $('printout').hidden=true;$('printBody').replaceChildren();
  await showMotions(id);
  status(existing?'회원 공지에서 내렸습니다.':`「${label}」을 회원 공지에 게시했습니다.`);
 }catch{status('회원 공지를 저장하지 못했습니다. 로그인과 연결을 확인해 주세요.');}
 finally{motionBusy=false;}
}
async function openMemberResults(user,generation){
 const list=$('memberResultList');
 list.replaceChildren();
 if(!user){
  const a=elt('a','모던 회계에서 로그인','button');a.href='./?login=1';
  list.append(elt('p','로그인한 열람 회원만 승인 기록을 볼 수 있습니다.'),a);
  return;
 }
 list.append(elt('p','승인 기록을 불러오는 중…'));
 try{
  const records=await read(NOTICE_ROOT);
  if(generation!==memberGeneration||auth.currentUser?.uid!==user.uid)return;
  const items=memberDisclosures(records),selected=queryHash.get('result');
  list.replaceChildren();
  if(!items.length){list.append(elt('p','아직 회원 공지에 게시된 승인 기록이 없습니다.'));return;}
  if(selected&&!items.some(([id])=>id===selected))list.append(elt('p','요청한 승인 기록은 회원 공지에 게시되어 있지 않습니다.'));
  const arranged=selected?[...items.filter(([id])=>id===selected),...items.filter(([id])=>id!==selected)]:items;
  for(const [i,[id,d]] of arranged.entries()){
   const details=elt('details',null,'card');details.open=selected?id===selected:i===0;
   details.append(elt('summary',d.title),disclosureDetails(document,d),
    button('결과표 인쇄 · PDF 저장',()=>report(d,true)));
   list.append(details);
  }
 }catch{
  if(generation!==memberGeneration||auth.currentUser?.uid!==user.uid)return;
  list.replaceChildren(elt('p','승인 기록을 불러오지 못했습니다. 장부 열람 권한이나 연결 상태를 확인해 주세요.'),
   button('다시 시도',()=>void openMemberResults(user,++memberGeneration)));
 }
}
let memberGeneration=0;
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
function showAdminPanel(panel){
 const create=panel==='create';
 $('signCreatePanel').hidden=!create;
 $('signStatusPanel').hidden=create;
 for(const [id,active] of [['showSignCreate',create],['showSignStatus',!create]]){
  const button=$(id);button.setAttribute('aria-pressed',String(active));button.classList.toggle('secondary',!active);
 }
 if(create)$('printout').hidden=true;
}
function editor(m=null,id=null){
 const f=$('create');
 f.reset();$('recipients').replaceChildren();editorFeedback('');
 f.elements.deadline.value=shortDate(new Date(Date.now()+2*86400000));
 if(/^20\d{2}$/.test(y||'')) f.elements.auditYear.value=y;
 editing=m?{id,m}:null;
 $('editorTitle').textContent=m?'저장된 안건 수정':'새 서명 링크 만들기';
 $('saveMotion').textContent=m?'수정 저장 및 새 링크 발급':'안건 저장 및 링크 만들기';
 $('editorNote').hidden=$('cancelEdit').hidden=!m;
 const previousPeople=Object.values(m?.people||{});
 renderRoster(m ? previousPeople : standingMembersForMotion(roster,standingIds));
 if(!m)return;
 showAdminPanel('create');
 for(const field of ['title','body','mode','auditYear'])f.elements[field].value=m[field]||'';
 const currentDate=shortDate(new Date(m.expiresAt));
 if(currentDate>=f.elements.deadline.min&&currentDate<=f.elements.deadline.max&&m.expiresAt>Date.now())f.elements.deadline.value=currentDate;
 for(const p of previousPeople)if(!roster.some(m=>officerKey(m)===officerKey(p)))addRow(p);
 $('editorTitle').scrollIntoView({behavior:'smooth',block:'start'});
 f.elements.title.focus({preventScroll:true});
}
let purgeRequest=null;
function askPurge(id,m,count){
 if(motionBusy||!activeManager)return;
 purgeRequest={id,m,user:viewer};
 $('purgeWarning').textContent=`‘${m.title}’의 안건, 링크와 서명·찬반 응답 ${count}건을 모두 지웁니다. 되돌릴 수 없습니다.`;
 $('purgeConfirm').value='';$('purgeCommit').disabled=true;$('purgeStatus').textContent='';
 $('purgeDialog').showModal();
}
$('purgeCancel').onclick=()=>{if(!motionBusy)$('purgeDialog').close();};
$('purgeDialog').addEventListener('cancel',e=>{if(motionBusy)e.preventDefault();});
$('purgeConfirm').oninput=()=>{$('purgeCommit').disabled=$('purgeConfirm').value.trim()!=='삭제'||motionBusy;};
$('purgeForm').onsubmit=async e=>{
 e.preventDefault();
 if(!activeManager||motionBusy||!purgeRequest||purgeRequest.user!==viewer||$('purgeConfirm').value.trim()!=='삭제')return;
 const {id,m}=purgeRequest;
 motionBusy=$('purgeCommit').disabled=$('purgeCancel').disabled=true;
 $('purgeStatus').textContent='삭제 중…';
 try{
  await update(ref(db),{...motionPurgePatch(id,m),[NOTICE_ROOT+'/'+id]:null});
  if(editing?.id===id)editor();
  $('printout').hidden=true;$('printBody').replaceChildren();
  $('purgeDialog').close();purgeRequest=null;
  await showMotions();status('안건, 링크, 응답 기록을 완전히 삭제했습니다.');
 }catch{$('purgeStatus').textContent='삭제하지 못했습니다. 연결 상태와 새로고침 후 목록을 확인해 주세요.';}
 finally{motionBusy=$('purgeCancel').disabled=false;$('purgeConfirm').oninput();}
};
async function showMotions(expandId=null){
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
     const [rawResponses,rawAudience,notice]=await Promise.all([read('committeeResponses/'+id),read(audiencePath(id)),
      read(NOTICE_ROOT+'/'+id).then(value=>({value})).catch(()=>null)]);
     const responses=rawResponses||{}, mapped=rawAudience||{};if(!activeManager)return;
     const keys=Object.keys(m.people);
     const answered=keys.filter(key=>responses[key]).length;
     area.replaceChildren(elt('p',`응답 ${answered}명 / 대상 ${keys.length}명 · 미응답 ${keys.length-answered}명`,'count'));
     const result=disclosureFor(id,m,responses);
     if(result)area.append(button('회원 공지용 결과표',()=>report(result,!!notice?.value)));
     if(notice?.value){
      const a=elt('a','회원 공개 화면 보기','button secondary');a.href=directResultLink(id);
      area.append(elt('p','회원 공지에 게시됨','count'),a,button('회원 공개 내리기',()=>void saveDisclosure(id,m.title,true)));
     }else if(result&&notice)area.append(button('회원 공지에 게시',()=>void saveDisclosure(id,m.title)));
     else if(result)area.append(elt('p','게시 상태를 확인하지 못했습니다. 새로고침해 주세요.'));
     if(!m.closedAt&&Date.now()<m.expiresAt){
      const registered=new Set(Object.values(mapped));
      const open=Object.keys(m.people).filter(token=>!responses[token]);
      if(open.length&&open.every(token=>registered.has(token))){
       const url=motionUrl(id), field=document.createElement('input');field.readOnly=true;field.value=url;field.setAttribute('aria-label','공용 서명 링크');
       area.append(elt('p','이 안건의 공용 링크 · 지정 임원만 서명 가능'),field,button('공용 링크 복사',async()=>{try{await navigator.clipboard.writeText(url);status('공용 링크를 복사했습니다. 임원 단톡방에 공유할 수 있어요.');}catch{field.focus();field.select();status('주소가 선택됐습니다. 복사해 주세요.');}}),button('카카오톡으로 공용 링크 보내기',()=>shareCommon(m,id),'kakao-button'),button('단체 문자 보내기',()=>groupDraft(m,id,open.map(token=>m.people[token]))));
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
     if(!m.archivedAt)area.append(button('수정',()=>{if(!motionBusy)editor(m,id);}));
     area.append(button('완전 삭제',()=>askPurge(id,m,Object.keys(responses).length),'danger'));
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
   if(id===expandId){details.open=true;d.scrollIntoView({behavior:'smooth',block:'start'});}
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
if(routeId===null&&search.get('view')==='results'){
 document.title='운영위원회 승인 기록 | 모던 회계';
 document.querySelector('header h1').textContent='회원 공지';
 $('memberResults').hidden=false;
 onAuthStateChanged(auth,user=>{
  $('printout').hidden=true;$('printBody').replaceChildren();
  void openMemberResults(user,++memberGeneration);
 });
}else if(routeId!==null){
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
 $('cancelEdit').onclick=()=>{if(!motionBusy){editor();showAdminPanel('status');$('showSignStatus').focus();}};
 $('showSignStatus').onclick=()=>{if(!motionBusy)showAdminPanel('status');};
 $('showSignCreate').onclick=()=>{if(!motionBusy)showAdminPanel('create');};
 $('add').onclick=()=>addRow();$('refresh').onclick=()=>showMotions();
 $('standingSelectAll').onclick=()=>{standingChecks().forEach((box,i)=>{box.checked=i<maxOfficers;});updateStandingCount();};
 $('standingClear').onclick=()=>{standingChecks().forEach(box=>{box.checked=false;});updateStandingCount();};
 $('standingSave').onclick=async()=>{
   if(!hasOwner()||!standingReady||standingBusy||motionBusy)return;
   const ids=selectedStanding();
   if(ids.length>maxOfficers){$('standingStatus').textContent='운영위원은 최대 50명까지 지정할 수 있습니다.';return;}
   const user=viewer, previous=new Set(standingIds);
   const next=Object.fromEntries(ids.map(id=>[id,true]));
   standingBusy=true;updateStandingCount();$('standingStatus').textContent='저장 중…';
   try{
    await set(r(standingPath),ids.length?next:null);
    if(viewer!==user||!hasOwner())return;
    standingIds=new Set(ids);
    if(!editing){
     // Keep in-progress manual selections; only replace the old defaults.
     const manuallySelected=checkedBoxes().map(box=>roster[Number(box.value)]).filter(p=>p&&!previous.has(p.memberId));
     renderRoster([...manuallySelected,...standingMembersForMotion(roster,standingIds)].slice(0,maxOfficers-$('recipients').childElementCount));
    }
    $('standingStatus').textContent=ids.length?`운영위원 ${ids.length}명 저장 완료 · 새 안건에 적용됩니다.`:'사전 지정 해제 완료 · 새 안건에서 직접 선택할 수 있어요.';
   }catch{if(viewer===user)$('standingStatus').textContent='저장하지 못했습니다. 권한과 연결을 확인해 주세요.';}
   finally{if(viewer===user){standingBusy=false;updateStandingCount();}}
 };
 $('rosterAll').onchange=e=>{
  const enable=e.target.checked;
  $('roster').querySelectorAll('input').forEach((box,i)=>{box.checked=enable&&i<maxOfficers-$('recipients').childElementCount;});
  updateCount();
 };
 $('rosterClear').onclick=()=>{$('roster').querySelectorAll('input').forEach(box=>{box.checked=false;});updateCount();};
 onAuthStateChanged(auth,async user=>{
   viewer=user;activeManager=false;currentRoster={};roster=[];rosterReady=false;standingIds=new Set();standingReady=standingBusy=false;$('standingPanel').hidden=true;$('standingPanel').open=false;$('standingStatus').textContent='';drawStanding();if($('purgeDialog').open)$('purgeDialog').close();if($('shareDraft').open)$('shareDraft').close();$('admin').hidden=true;$('needAccess').hidden=true;$('printout').hidden=true;$('motions').replaceChildren();$('archivedMotions').replaceChildren();$('archiveList').hidden=true;$('printBody').replaceChildren();editor();
   let grant=null;
   if(user)try{grant=await read('accountAccess/roles/'+user.uid);}catch{}
   if(user!==viewer)return;
   if(!user||!canManage(resolveRole(user,grant))) {$('needAccess').hidden=false;return;}
   activeManager=true;showAdminPanel(search.get('view'));$('admin').hidden=false;void showMotions();editorFeedback('임원 명부를 불러오는 중…');
   try{
    const [publicMembers,saved]=await Promise.all([
      read('clubData/membersPublic'),
      read(standingPath).then(data=>({data})).catch(()=>null)
    ]);
    if(!activeManager||viewer!==user)return;
    currentRoster=publicMembers||{};
    roster=eligibleCommitteeMembers(currentRoster);
    rosterReady=true;
    standingReady=!!saved;
    standingIds=standingIdsFromRecord(saved?.data);
    if(hasOwner()){
      $('standingPanel').hidden=false;
      $('standingPanel').open=search.get('setup')==='1';
      if(!saved)$('standingStatus').textContent='사전 지정 명단을 불러오지 못했어요. 새로고침해 주세요.';
      drawStanding();
      if($('standingPanel').open)$('standingPanel').scrollIntoView({block:'start'});
    }
    renderRoster(editing ? Object.values(editing.m.people||{}) : standingMembersForMotion(roster,standingIds));
    editorFeedback(saved?'':'사전 지정 명단을 불러오지 못했습니다. 이 안건의 대상을 직접 선택할 수 있어요.');
   }catch{if(viewer===user)editorFeedback('임원 명부를 불러오지 못했습니다. 페이지를 새로고침해 주세요.',true);}
 });
 form.onsubmit=async e=>{
   e.preventDefault();if(!activeManager||motionBusy||standingBusy)return;
   if(!rosterReady)return editorFeedback('임원 명부를 불러온 뒤 다시 눌러 주세요.',true);
   if(!form.reportValidity())return editorFeedback('제목·내용·마감일과 임원 입력란을 확인해 주세요.',true);
   const f=new FormData(form), deadline=String(f.get('deadline')), expiresAt=Date.parse(deadline+'T23:59:59+09:00');
   const title=f.get('title').trim(), body=f.get('body').trim(), mode=f.get('mode'), auditYear=f.get('auditYear').trim();
   const peopleInput=[
    ...checkedBoxes().map(box=>roster[Number(box.value)]).filter(Boolean).map(p=>({name:p.name.trim(),role:p.role.trim()})),
    ...[...$('recipients').children].map(el=>Object.fromEntries([...el.querySelectorAll('input')].map(n=>[n.name,n.value.trim()])))
   ];
   if(!title||!body||!Number.isFinite(expiresAt)||expiresAt<=Date.now()||expiresAt>Date.now()+14*86400000)return editorFeedback('제목·내용과 14일 이내 마감일을 확인하세요.',true);
   if(auditYear&&!/^20\d{2}$/.test(auditYear))return editorFeedback('결산 연도는 20으로 시작하는 네 자리 숫자입니다.',true);
   if(!peopleInput.length||peopleInput.length>maxOfficers||peopleInput.some(v=>!v.name||!v.role)||new Set(peopleInput.map(officerKey)).size!==peopleInput.length)return editorFeedback('대상 임원을 1~50명 선택하고 중복을 확인하세요.',true);
   const previous=editing,id=hex(16), people={}, patch=previous?archivePatch(previous.id,previous.m):{};
   for(const p of peopleInput){
    const token=hex(24);people[token]=p;
    patch['committeeLinks/'+token]={...p,motionId:id,title,body,mode,expiresAt};
   }
   const mapping=audienceUpdate(id,people);
   if(mapping.missing.length)return editorFeedback('현재 임원 명부에서 확인되지 않습니다: '+mapping.missing.join(', ')+' · 이름·직책을 확인해 주세요.',true);
   Object.assign(patch,mapping.patch);
   patch['committeeMotions/'+id]={title,body,mode,expiresAt,people,createdAt:serverTimestamp(),createdBy:viewer.uid,...(auditYear?{auditYear}:{})};
   const submit=$('saveMotion');
   motionBusy=true;submit.disabled=true;submit.textContent='저장 중…';editorFeedback('서버에 저장하고 있어요.');
   try{
    await update(ref(db),patch);editor();showAdminPanel('status');$('printout').hidden=true;
    await showMotions(id);status(previous?'수정했습니다. 열린 안건의 새 공용 링크를 공유해 주세요. 이전 응답은 보존했습니다.':'저장했습니다. 열린 안건에서 공용 링크를 복사하세요.');
   }catch{editorFeedback('저장하지 못했습니다. 다른 관리자 화면에서 먼저 수정·마감했다면 새로고침한 뒤 다시 시도하세요.',true);}
   finally{motionBusy=false;submit.disabled=false;submit.textContent=editing?'수정 저장 및 새 링크 발급':'안건 저장 및 링크 만들기';}
 };
}
