const kst = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'});
function node(doc,tag,text=null,klass='') {
 const e=doc.createElement(tag);
 if(text!==null)e.textContent=text;
 if(klass)e.className=klass;
 return e;
}
function table(doc,caption,head,rows) {
 const t=node(doc,'table',null,'committee-result-table '+(head.length===3?'committee-person-table':'committee-totals-table'));
 t.append(node(doc,'caption',caption));
 const thead=node(doc,'thead'), hr=node(doc,'tr');
 head.forEach(h=>{const th=node(doc,'th',h);th.scope='col';hr.append(th);});
 thead.append(hr);
 const tbody=node(doc,'tbody');
 for (const row of rows){
  const tr=node(doc,'tr');
  row.forEach(cell=>tr.append(node(doc,'td',String(cell))));
  tbody.append(tr);
 }
 t.append(thead,tbody);
 return t;
}
export function disclosureDetails(doc,d) {
 const root=node(doc,'div',null,'committee-result-detail');
 if(d.year)root.append(node(doc,'p',`관련 결산: ${d.year}년도`,'committee-result-meta'));
 root.append(node(doc,'p',`마감: ${kst.format(d.at)} (한국시간)`,'committee-result-meta'));
 if(kst.format(d.deadline)!==kst.format(d.at))root.append(node(doc,'p',`당초 제출 기한: ${kst.format(d.deadline)} (한국시간)`,'committee-result-meta'));
 if(d.description)root.append(node(doc,'h4','안건 내용'),node(doc,'p',d.description,'committee-result-description'));
 const summary=[['요청',d.invited],['응답',d.total],['미응답',d.invited-d.total],
  ...(d.mode==='vote'?[['찬성',d.yes],['반대',d.no],['기권',d.abstain]]:[['서명 확인',d.signed]])];
 root.append(table(doc,'표결·서명 집계',['구분','인원'],summary.map(([a,b])=>[a,`${b}명`])));
 root.append(node(doc,'p','응답 집계입니다. 가결 여부는 운영위원회 의결 기록으로 확인하세요.','committee-result-meta'));
 if(d.agreed.length)root.append(table(doc,`공개에 동의한 제출 기록 · ${d.agreed.length}명`,['직책','이름','제출 시각 (한국시간)'],
  d.agreed.map(r=>[r.role,r.name,kst.format(r.at)])));
 else root.append(node(doc,'p','제출 기록 공개에 동의한 임원이 없습니다.','committee-result-meta'));
 root.append(node(doc,'p','이름·직책·제출 시각은 공개 동의자만 표시합니다. 개인별 찬반·메모·연락처·서명 원본은 비공개입니다.','committee-result-meta'));
 return root;
}
