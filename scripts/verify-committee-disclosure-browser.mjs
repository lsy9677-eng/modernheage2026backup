import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT||'playwright');
const id='d'.repeat(32), key='a'.repeat(48), another='b'.repeat(48);
const time=Date.now()-10000, deadline=time+20000;
const motion={title:'연말 결산 상세 검증',body:'안건 본문 상세',auditYear:'2026',mode:'vote',closedAt:time,expiresAt:deadline,createdAt:time-10000,
 people:{[key]:{name:'공개테스트',role:'총무'},[another]:{name:'비공개테스트',role:'임원'}}};
const answer={...motion.people[key],choice:'yes',share:true,at:time-1,memo:'내부 의견'};
const hidden={...motion.people[another],choice:'no',share:false,at:time-1,memo:'숨김 의견'};
const data={'committeeMotions':{[id]:motion},'committeeResponses':{[id]:{[key]:answer,[another]:hidden}}};
const route=(p)=>p.split('/').reduce((v,k)=>v?.[k],data);
const put=(p,v)=>{const path=p.split('/'),last=path.pop();let t=data;for(const k of path)t=t[k]??={}; if(v==null)delete t[last];else t[last]=v;};
const server=http.createServer((req,res)=>{
 const d=new URL(req.url,'http://localhost');
 if(d.pathname==='/mock'){
  res.setHeader('Content-Type','application/json');
  const p=d.searchParams.get('key'), who=d.searchParams.get('actor');
  const memberPath=p.startsWith('clubData/settings/committeeNotices');
  if((who!=='manager'&&(!memberPath||who!=='member'))||(req.method!=='GET'&&who!=='manager')){res.statusCode=403;return res.end('{}');}
  if(req.method==='PUT'){
   let b='';req.on('data',c=>b+=c);return req.on('end',()=>{put(p,JSON.parse(b));res.end('{}')});
  }
  return res.end(JSON.stringify(route(p)??null));
 }
 const f=d.pathname.slice(1);
 if(!/^[\w.-]+$/.test(f)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
 const type=f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript';
 res.setHeader('Content-Type',type+';charset=utf-8');res.end(fs.readFileSync(f));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://localhost:'+server.address().port;
let browser;
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,args:['--no-sandbox']});
 const tests=[];
 async function open(who,view,width){
  const page=await browser.newPage({viewport:{width,height:800}});
  page.on('pageerror',e=>tests.push(e.message));
  page.on('dialog',d=>d.accept());
  await page.route('https://www.gstatic.com/firebasejs/**',route=>{
   const url=route.request().url();
   const code=url.endsWith('firebase-app.js')?'export const initializeApp=()=>({});':url.endsWith('firebase-auth.js')?
    `const user=${who==='guest'?'null':JSON.stringify({uid:who==='manager'?'KiGSLePv2NXMuQqBponbsOv88u13':who})};export const getAuth=()=>({currentUser:user});export const onAuthStateChanged=(a,cb)=>void cb(user);`:
    `export const getDatabase=()=>({});export const ref=(_,p)=>p;export const serverTimestamp=()=>Date.now(); export const update=()=>{}; const q=p=>'/mock?actor=${who}&key='+encodeURIComponent(p);
     export async function get(p){const r=await fetch(q(p));if(!r.ok)throw Error('denied');const v=await r.json();return {val:()=>v};}
     export async function set(p,v){const r=await fetch(q(p),{method:'PUT',body:JSON.stringify(v)});if(!r.ok)throw Error('denied');}`;
   return route.fulfill({contentType:'application/javascript',body:code});
  });
  await page.goto(base+'/committee-sign.html?view='+view);
  return page;
 }
 const manager=await open('manager','status',992);
 await manager.locator('#motions summary').click();
 await manager.getByRole('button',{name:'회원 공지에 게시',exact:true}).click();
 await manager.getByText('회원 공지에 게시됨').waitFor();
 const member=await open('member','results#result='+id,375);
 await member.getByText('공개테스트',{exact:true}).waitFor();
 assert.match(await member.locator('#memberResultList').innerText(),/안건 본문 상세/);
 assert.doesNotMatch(await member.locator('#memberResults').innerText(),/비공개테스트|내부 의견|숨김 의견/);
 assert.equal(await member.locator('#memberResultList table').count(),2);
 assert.equal(await member.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await member.getByRole('button',{name:'결과표 인쇄 · PDF 저장',exact:true}).click();
 assert.equal(await member.locator('#printBody table').count(),2);
 for(const who of ['guest','pending']){
  const page=await open(who,'results',375);
  await page.getByText(who==='guest'?/로그인한 열람 회원만/:/승인 기록을 불러오지 못했습니다/).waitFor();
  assert.equal(await page.getByText('공개테스트',{exact:true}).count(),0);
 }
 await manager.getByRole('button',{name:'회원 공개 내리기'}).click();
 await manager.getByRole('button',{name:'회원 공지에 게시',exact:true}).waitFor();
 await member.reload();
 await member.getByText('아직 회원 공지에 게시된 승인 기록이 없습니다.').waitFor();
 assert.equal(motion.people[key].name,'공개테스트');
 assert.deepEqual(tests,[]);
 console.log('Synthetic admin posting/removal, member-only view, mobile table layout, consent handling, and printable result verified.');
}finally{await browser?.close();server.close();}
