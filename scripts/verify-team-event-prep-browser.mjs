import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const source=readFileSync('match/index.html','utf8');
function take(a,b) {
 const i=source.indexOf(a),j=source.indexOf(b,i+a.length);
 assert.ok(i>=0&&j>i);return source.slice(i,j);
}
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:360,height:740}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://example.test/', route=>route.fulfill({contentType:'text/html',body:`
     <meta charset=utf-8><style>${readFileSync('match/team-events.css','utf8')}</style>
     <section data-team-drafts hidden></section>
     <button id="attendanceBtn">대회 참석</button>
     ${take('<dialog id="teamEventDialog"','</dialog>')}</dialog>
     ${take('<div id="attendanceModal"','<div id="mvpFullReportModal"')}
 `}));
 const model=readFileSync('match/team-event-model.mjs','utf8').replace(/^export /gm,'');
 const ui=readFileSync('match/team-events.mjs','utf8').replace(/^import[\s\S]+?;\n/,'').replace(/^export /gm,'');
 const app=take("    const TEAM_EVENT_ROOT=", "    window.openHistoryDetail");
 const attendance=take("window.attendanceSet = new Set(JSON.parse(localStorage.getItem('attendanceSet')", "// [신규] 입력한 순서대로");
 const mock=`
   const db={},auth={currentUser:{uid:'synthetic'}},ROOT='matchData/',ACTIVE_TIERS=['A','B'];
   const currentMemberTier=m=>m.tier,isPhoneValue=()=>false,updateAdminUI=()=>{},renderBoard=()=>{},renderMemberSelector=()=>{};
   const closeModal=id=>document.getElementById(id).style.display='none';
   const ref=(_,path)=>({path,key:path.split('/').at(-1)});
   const push=base=>ref(db,base.path+'/TEST___________00001');
   const serverTimestamp=()=>Date.now();
   const key='mockDb', watchers=[];
   const data=()=>JSON.parse(localStorage.getItem(key)||'{}');
   function read(path){return path.split('/').reduce((v,k)=>v?.[k],data())??null;}
   async function get(node){if(node.path.startsWith('matchPrivate/')&&!window.isAdmin)throw Error('denied');const v=read(node.path);return {val:()=>v,exists:()=>v!==null};}
   async function set(node,value){
     const d=data(),parts=node.path.split('/'),last=parts.pop(),parent=parts.reduce((v,k)=>v[k]??={},d);
     if(value===null)delete parent[last];else parent[last]=value;
     localStorage.setItem(key,JSON.stringify(d));
     for(const w of watchers)if(node.path.startsWith(w.node.path)||w.node.path.startsWith(node.path))get(w.node).then(w.callback,w.reject);
   }
   function onValue(node,callback,reject){const w={node,callback,reject};watchers.push(w);get(node).then(callback,reject);return ()=>{const i=watchers.indexOf(w);if(i>=0)watchers.splice(i,1);};}
   async function runTransaction(node,change){const next=change(read(node.path));if(next===undefined)return{committed:false};await set(node,next);return{committed:true,snapshot:{val:()=>read(node.path)}};}
   window.isAdmin=true;window.canRecordMatch=true;window.unifiedRosterReady=true;
   window.allMembers=Array.from({length:4},(_,n)=>({phone:'m_'+n,name:'테스트'+n,tier:n<2?'A':'B',status:'남성'}));
   const remove=node=>set(node,null);
   window.readTest=read;
 `;
 async function boot(){
   await page.goto('http://example.test/');
   await page.addScriptTag({content:model+'\n'+ui+'\n'+mock+'\n'+app+'\n'+attendance});
 }
 const button=name=>page.getByRole('button',{name,exact:true});
 const shown=async text=>page.getByText(text,{exact:true}).waitFor();
 await boot();
 await page.evaluate(()=>window.openAttendanceModal());
 const checks=page.locator('#attendanceCheckArea input');
 await shown('전체 참석 0명');
 await checks.nth(0).check();
 await shown('전체 참석 1명');
 assert.deepEqual(await page.locator('.attendance-tier-count').allTextContents(),['참석 1명','참석 0명']);
 await checks.nth(2).check();
 await shown('전체 참석 2명');
 assert.deepEqual(await page.locator('.attendance-tier-count').allTextContents(),['참석 1명','참석 1명']);
 await checks.nth(0).uncheck();
 await shown('전체 참석 1명');
 await button('전체 선택').click();
 await shown('전체 참석 4명');
 assert.deepEqual(await page.locator('.attendance-tier-count').allTextContents(),['참석 2명','참석 2명']);
 await button('전체 해제').click();
 await shown('전체 참석 0명');
 await button('닫기').click();

 await page.evaluate(()=>window.createNewFolderMatch());
 await button('팀 이벤트 · 청백전 등').click();
 await page.getByLabel('이벤트 이름').fill('현장 청백전');
 for(const label of ['대회 날짜','A팀 이름','B팀 이름','라운드 수','동시 코트 수'])await page.getByLabel(label).fill('');
 await button('임시저장').click();
 await shown('임시저장 · 날짜 미정 · 참가 0명');
 assert.equal(await page.evaluate(()=>window.readTest('matchData/teamEvents')),null);
 await boot();
 await page.locator('[data-team-drafts]').getByText('현장 청백전').waitFor();
 await button('수정·확정').click();
 assert.equal(await page.getByLabel('이벤트 이름').inputValue(),'현장 청백전');
 assert.equal(await page.getByLabel('대회 날짜').inputValue(),'');
 for(let n=0;n<4;n++)await page.getByRole('checkbox',{name:'테스트'+n+' 참가'}).check();
 await shown('전체 참가 4명 · A팀 0명 / B팀 0명 · 팀 미지정 4명');
 await page.getByLabel('테스트0 팀',{exact:true}).selectOption('a');
 await shown('전체 참가 4명 · A팀 1명 / B팀 0명 · 팀 미지정 3명');
 await button('임시저장 업데이트').click();
 await shown('임시저장 · 날짜 미정 · 참가 4명');
 await boot();
 await page.evaluate(()=>{window.isAdmin=false;teamEventUI.refreshPermissions();window.openTeamEventHistory();});
 await shown('확정된 팀 이벤트가 없습니다.');
 assert.equal(await button('이어서 수정').count(),0);
 assert.equal(await button('수정·확정').count(),0);
 await shown('임시저장 · 날짜 미정 · 참가 4명');
 const publicDraft=Object.values(await page.evaluate(()=>window.readTest('matchData/teamEventDraftSummaries')))[0];
 assert.deepEqual(Object.keys(publicDraft).sort(),['count','date','revision','title','updatedAt']);
 assert.equal(publicDraft.count,4);
 await page.evaluate(()=>{window.isAdmin=true;window.openTeamEventHistory();});
 await button('이어서 수정').click();
 assert.equal(await page.getByLabel('테스트0 팀',{exact:true}).inputValue(),'a');
 await button('두 팀 무작위 균등 배정').click();
 await page.getByLabel('대회 날짜').fill('2026-12-19');
 await page.getByLabel('A팀 이름').fill('청팀');
 await page.getByLabel('B팀 이름').fill('백팀');
 await page.getByLabel('라운드 수').fill('1');
 await page.getByLabel('동시 코트 수').fill('1');
 await button('복식 대진표 만들기').click();
 await shown('대진표 확인 · 총 1경기');
 await button('임시저장 업데이트').click();
 await button('이어서 수정').click();
 await shown('대진표 확인 · 총 1경기');
 await button('대회와 대진표 확정').click();
 await shown('진행 중 · 정식 경기 기록 후 결과 확정');
 await page.getByLabel('1라운드 코트 1 청팀 점수').fill('6');
 await page.getByLabel('1라운드 코트 1 백팀 점수').fill('4');
 await button('점수 저장').click();
 await shown('최종 결과 · 청팀 승리');
 assert.equal(Object.keys(await page.evaluate(()=>window.readTest('matchData/teamEvents'))).length,1);
 assert.deepEqual(await page.evaluate(()=>window.readTest('matchPrivate/teamEventDrafts')),{});
 assert.deepEqual(await page.evaluate(()=>window.readTest('matchData/teamEventDraftSummaries')),{});
 assert.equal(await page.locator('[data-team-drafts]').isVisible(),false);
 await page.evaluate(()=>{
   localStorage.removeItem('mockDb');
   window.allMembers=Array.from({length:15},(_,n)=>({phone:'m_'+n,name:'테스트'+n,tier:'A',status:'남성'}));
   window.createNewFolderMatch();
 });
 await button('팀 이벤트 · 청백전 등').click();
 await page.getByLabel('이벤트 이름').fill('8대6 순차 청백전');
 for(let n=0;n<14;n++)await page.getByRole('checkbox',{name:'테스트'+n+' 참가',exact:true}).check();
 for(let n=0;n<14;n++)await page.getByLabel('테스트'+n+' 팀',{exact:true}).selectOption(n<8?'a':'b');
 await page.getByLabel('라운드 수').fill('2');
 await page.getByLabel('동시 코트 수').fill('4');
 await button('복식 대진표 만들기').click();
 await shown('대진표 확인 · 총 8경기');
 await shown('2라운드 · 순차 4번째 경기 (앞 경기 종료 후)');
 assert.equal(await page.getByText(/추가 출전:/).count(),2);
 await button('임시저장').click();
 await button('이어서 수정').click();
 await shown('대진표 확인 · 총 8경기');
 await page.evaluate(()=>{window.attendanceSet=new Set([...Array.from({length:13},(_,n)=>'m_'+n),'m_14']);});
 await button('참석 체크 불러오기').click();
 assert.equal(await page.getByRole('checkbox',{name:'테스트13 참가',exact:true}).isChecked(),false);
 await page.getByLabel('테스트14 팀',{exact:true}).selectOption('b');
 await button('임시저장 업데이트').click();
 await shown('참석자 14명과 팀 배정을 저장했습니다.');
 await button('이어서 수정').click();
 assert.equal(await page.getByRole('checkbox',{name:'테스트13 참가',exact:true}).isChecked(),false);
 assert.equal(await page.getByRole('checkbox',{name:'테스트14 참가',exact:true}).isChecked(),true);
 assert.equal(await page.getByLabel('테스트14 팀',{exact:true}).inputValue(),'b');
 await button('대회와 대진표 확정').click();
 await shown('대진표를 입력·확인한 뒤 저장 버튼을 다시 눌러 주세요.');
 await button('대회와 대진표 확정').click();
 await shown('2라운드 · 순차 4번째 경기 (앞 경기 종료 후)');
 await shown(/0\/8경기 기록/);
 await page.getByLabel('2라운드 순차 코트 4 청팀 점수').fill('6');
 await page.getByLabel('2라운드 순차 코트 4 백팀 점수').fill('4');
 await page.getByRole('button',{name:'점수 저장',exact:true}).last().click();
 await shown(/1\/8경기 기록/);
 await page.evaluate(()=>{
   localStorage.removeItem('mockDb');
   window.attendanceSet=new Set();
   window.allMembers=Array.from({length:14},(_,n)=>({phone:'m_'+n,name:'테스트'+n,tier:'A',status:'남성'}));
   window.createNewFolderMatch();
 });
 await button('팀 이벤트 · 청백전 등').click();
 await page.getByLabel('이벤트 이름').fill('수동 청백전');
 for(let n=0;n<14;n++){
   await page.getByRole('checkbox',{name:'테스트'+n+' 참가',exact:true}).check();
   await page.getByLabel('테스트'+n+' 팀',{exact:true}).selectOption(n<7?'a':'b');
 }
 await page.getByLabel('라운드 수').fill('2');
 await page.getByLabel('동시 코트 수').fill('4');
 await button('수동 대진표 입력').click();
 await shown('수동 대진표 · 총 8경기');
 const seats=page.locator('.te-preview select');
 assert.equal(await seats.count(),32);
 assert.ok((await seats.evaluateAll(ss=>ss.map(s=>s.value))).every(x=>!x));
 await seats.nth(0).selectOption('m_0');
 await button('임시저장').click();
 await boot();
 await page.evaluate(()=>{window.allMembers=Array.from({length:14},(_,n)=>({phone:'m_'+n,name:'테스트'+n,tier:'A',status:'남성'}));window.openTeamEventHistory();});
 await button('이어서 수정').click();
 await shown('수동 대진표 · 총 8경기');
 assert.equal(await seats.nth(0).inputValue(),'m_0');
 for(let i=0;i<8;i++){
   const n=[0,2,4,6][i%4],j=n===6?0:n+1;
   for(const [k,x] of [n,j,n+7,j+7].entries())await seats.nth(i*4+k).selectOption('m_'+x);
 }
 await button('대회와 대진표 확정').click();
 await shown('2라운드 · 순차 4번째 경기 (앞 경기 종료 후)');
 const beforeEdit=await page.evaluate(()=>window.readTest('matchData/teamEvents'));
 await button('팀·대진 수정').click();
 await shown('확정 대회 수정');
 await page.getByRole('checkbox',{name:'테스트6 참가',exact:true}).uncheck();
 await page.getByRole('checkbox',{name:'테스트13 참가',exact:true}).uncheck();
 await page.getByLabel('동시 코트 수').fill('3');
 await button('수동 대진표 입력').click();
 await shown('수동 대진표 · 총 6경기');
 for(let i=0;i<3;i++){
   const n=(i%3)*2;
   for(const [k,x] of [n,n+1,n+7,n+8].entries())await seats.nth(i*4+k).selectOption('m_'+x);
 }
 await button('대회 수정 저장').click();
 await shown('저장했습니다. 페어가 정해진 경기부터 점수를 입력하세요.');
 assert.equal(await page.getByText('페어 미정 · 선수 4명 배정 후 점수 입력',{exact:true}).count(),3);
 const afterEdit=await page.evaluate(()=>window.readTest('matchData/teamEvents'));
 assert.deepEqual(Object.keys(afterEdit),Object.keys(beforeEdit));
 const updated=Object.values(afterEdit)[0];
 assert.equal(updated.createdAt,Object.values(beforeEdit)[0].createdAt);
 assert.equal(Object.keys(updated.roster).length,12);
 assert.equal(Object.keys(updated.games).length,6);
 assert.equal(updated.roster.m_6,undefined);
 assert.equal(updated.roster.m_13,undefined);
 await page.getByLabel('1라운드 코트 3 청팀 점수').fill('6');
 await page.getByLabel('1라운드 코트 3 백팀 점수').fill('4');
 await button('점수 저장').last().click();
 await shown(/전체 합산.*1\/6경기 기록/);
 await page.getByRole('checkbox',{name:'1라운드 코트 3 번외경기',exact:true}).check();
 await shown(/전체 합산.*0\/5경기 기록/);
 await shown('경기 결과 · 청팀 승리 (6 : 4)');
 await button('2라운드 코트 1 페어 입력').click();
 await shown('확정 대회 수정');
 assert.equal(await seats.nth(8).isDisabled(),true);
 assert.equal(await seats.nth(12).isDisabled(),false);
 for(const [k,x] of [0,1,7,8].entries())await seats.nth(12+k).selectOption('m_'+x);
 await button('페어 저장').click();
 await shown(/전체 합산.*0\/5경기 기록/);
 assert.equal(await page.getByText('페어 미정 · 선수 4명 배정 후 점수 입력',{exact:true}).count(),2);
 await shown('경기 결과 · 청팀 승리 (6 : 4)');
 await button('라운드별 · 개별 경기').click();
 await shown('1라운드 결과 · 진행 중');
 await shown('2라운드 결과 · 진행 중');
 await shown('라운드 집계 · 0/2경기 기록');
 await button('결과 새로고침').click();
 assert.equal(await page.getByRole('checkbox',{name:'1라운드 코트 3 번외경기',exact:true}).isChecked(),true);
 await button('전체 합산').click();
 await shown(/전체 합산.*0\/5경기 기록/);
 await button('새 대회로 복사').click();
 await shown('팀 이벤트 새 대회로 복사');
 assert.equal(await page.getByLabel('이벤트 이름').inputValue(),'수동 청백전 (새 대회)');
 assert.deepEqual(Object.keys(await page.evaluate(()=>window.readTest('matchData/teamEvents'))),Object.keys(afterEdit));
 assert.deepEqual(errors,[]);
 console.log('Live attendance counts, title-only private draft, saved edits, read-only public list and private roster, restored pairings, unique final event and result passed.');
}finally{await browser.close();}
