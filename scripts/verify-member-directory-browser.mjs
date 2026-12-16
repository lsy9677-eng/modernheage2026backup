import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.MODERN_TEST_PLAYWRIGHT||'playwright');
const source=fs.readFileSync('account-access.js','utf8');
const baseStyles=fs.readFileSync('index.html','utf8').match(/<style[^>]*>([\s\S]*?)<\/style>/)[1];
const start=source.indexOf('    const directoryGroups=');
const end=source.indexOf('    async function refreshDirectory()',start);
const actions=source.slice(source.indexOf('    function actionButton('),source.indexOf('    function accountRow('));
const labels=source.slice(source.indexOf('    const directoryLabels='),source.indexOf('    async function recordLogin('));
const filter=source.slice(source.indexOf("    el('memberDirectorySearch').addEventListener"),source.indexOf('    const settingsWatch='));
const renderRequests=source.slice(source.indexOf('    function renderRequests('),source.indexOf('    function watchUser('));
const requestRow=source.slice(source.indexOf('    function accountRow('),source.indexOf('    const directoryLabels='));
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${baseStyles}</style><link rel=stylesheet href=/finance.css><nav class="nav-bar"></nav><script type=module>
import {createSettingsPage} from './settings-view.js';
import {directoryRows,directoryCategory,recommendedAppRole,hasRoleReview,isAccessException} from './account-directory.mjs';
const roleLabels={treasurer:'총무'};
const el=id=>document.getElementById(id), OWNER_UID='owner', ACCESS_ROOT='test';
const STAFF_ROLES=['treasurer','director','auditor','viewer','ledgerEditor'], auth={currentUser:{uid:'owner',displayName:'운영자'}};
const db={}, ref=(_,x)=>x, set=async(...x)=>window.writes.push(x), update=async(...x)=>window.writes.push(x), roleRecord=(...x)=>x, tell=()=>{}, perform=f=>f();
window.writes=[];
const directoryPhase='ready', directoryData={
 requests:{member:{name:'김회원',status:'pending',requestedRole:'treasurer',email:''},
 outsider:{name:'확인 필요 계정',status:'pending',requestedRole:'treasurer',email:''}},
 roles:{audit:{role:'auditor',name:'정감사',email:'audit@example.invalid'},blocked:{role:'revoked',name:'차단 계정'}},
 members:{head:{id:1,name:'최회장'},member:{id:2,name:'김회원'}},
 roster:[{id:1,name:'최회장',role:'부총무',status:'남성'},{id:2,name:'김회원',status:'여성'}],
 logins:{head:{kakao:{at:1760000000000,email:''}},member:{google:{at:1760000000000,email:'sample@example.invalid'}}}
};
createSettingsPage();
const panel=el('accessApprovalCard');panel.hidden=false;panel.classList.remove('owner-only');
el('settingsDialog').showModal();
`+actions+labels+requestRow+renderRequests+source.slice(start,end)+filter+'\nrenderDirectory();</script>';
const files=new Set(['/finance.css','/settings-view.js','/account-directory.mjs']);
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);}
 if(!files.has(url.pathname)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'application/javascript');
 res.end(fs.readFileSync('.'+url.pathname));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
 browser=await chromium.launch({...(process.env.MODERN_TEST_CHROMIUM?{executablePath:process.env.MODERN_TEST_CHROMIUM}:{}),headless:true,args:['--disable-background-networking']});
 const page=await browser.newPage({viewport:{width:900,height:760}});
 page.on('pageerror',e=>console.error(e));
 await page.goto('http://127.0.0.1:'+server.address().port);
 const cards=page.locator('#staffList details');
 await cards.first().waitFor();
 assert.equal(await cards.count(),5);
 assert.equal(await page.getByRole('button',{name:'권한 저장',exact:true}).count(),0);
 await page.getByRole('button',{name:'임원진 2'}).click();
 assert.equal(await cards.count(),2);
 const head=cards.filter({hasText:'최회장'});
 assert.match(await head.locator('summary').innerText(),/부총무[\s\S]*카카오/);
 await head.locator('summary').click();
 assert.match(await head.locator('.member-directory-pane').innerText(),/일반회원 · 명부 자동 열람/);
 assert.equal(await head.getByRole('button',{name:'권한 저장',exact:true}).isVisible(),true);
 assert.match(await head.locator('.member-directory-pane').innerText(),/명부 직책에 맞는 권한: 회계 입력·수정/);
 await page.locator('#memberDirectoryFilter').selectOption('position');
 assert.equal(await cards.count(),1);
 assert.match(await cards.first().innerText(),/최회장/);
 await page.locator('#memberDirectoryFilter').selectOption('all');
 const details=page.getByText('예외 열람 신청',{exact:true}).last();
 await details.click();
 const pending=page.locator('#accessRequestsList');
 assert.match(await pending.innerText(),/확인 필요 계정/);
 assert.doesNotMatch(await pending.innerText(),/김회원|총무로 승인/);
 await details.click();
 await page.getByRole('button',{name:'감사 1'}).click();
 assert.equal(await cards.count(),1);
 assert.match(await cards.first().innerText(),/정감사/);
 await page.getByRole('button',{name:'일반회원 1'}).click();
 assert.match(await cards.first().innerText(),/김회원/);
 await page.locator('#memberDirectoryFilter').selectOption('revoked');
 assert.equal(await cards.count(),1);
 assert.match(await cards.first().innerText(),/차단/);
 await page.locator('#memberDirectoryFilter').selectOption('all');
 await page.locator('#memberDirectorySearch').fill('Google');
 assert.equal(await cards.count(),1);
 assert.match(await cards.first().innerText(),/김회원/);
 await page.locator('#memberDirectorySearch').fill('');
 for(const width of [390,320]) {
  await page.setViewportSize({width,height:760});
  assert.equal(await page.locator('#settingsDialog').evaluate(e=>e.scrollWidth>e.clientWidth),false);
 }
 assert.deepEqual(await page.evaluate(()=>window.writes),[]);
 console.log('Native collapsible account details, role counts and filters, separate app permissions, provider search, mobile layout, and no writes verified.');
} finally { await browser?.close();server.close(); }
