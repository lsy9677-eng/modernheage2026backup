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
 const page=await browser.newPage({viewport:{width:360,height:700}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<meta charset=utf-8><div id="match-folders"></div><div id="match-list-in-folder"></div><div id="detailStatsModal"><p id="detailTitle"></p><div id="detailContent"></div></div>'+
 take('<div id="match-game"','<div id="page-team"')+'<style>.admin-only{display:none!important}.admin-show{display:block!important}</style>');
 await page.addScriptTag({content:readFileSync('match/match-score-policy.mjs','utf8').replace(/^export /gm,'')+`
    const p=(id,name)=>({id,name,pts:0,diff:0});
    const a=p('m1','A'),b=p('m2','B'),c=p('m3','C'),d=p('m4','D');
    const game={id:0,t1:[a,b],t2:[c,d],s1:2,s2:0,played:false,h1:2,h2:0};
    window.matchHistory=[{id:99,title:'테스트',date:'2026-12-17',players:[a,b,c,d],matches:[game]}];
    window.currentMatch={};
    window.writes=[];
    const db={},ROOT='matchData/',ref=(_,path)=>path;
    const update=async(path,patch)=>{if(window.failScore)throw Error('simulated permission denial');window.writes.push({path,patch});};
    const resolveMatchPlayerTier=()=>'',playerNameWithTier=p=>p.name,sortMatchPlayers=p=>[...p],buildTierRankingHTML=()=>'';
    const closeModal=id=>document.getElementById(id).style.display='none';
    const updateGameRanking=()=>projectGameStatistics(window.currentMatch);
    const saveMatchToFirebase=()=>{};
    const openFolder=()=>{},closeFolder=()=>{};
 `+take('function renderGameUI()', '    window.resetMatchScores')+
    take('    window.loadMatchAndShowResult', 'window.deleteFolder')+
    `window.showFixture=(manager,recorder)=>{
        window.isAdmin=manager;window.canRecordMatch=recorder;
        document.querySelectorAll('.admin-only').forEach(e=>e.classList.toggle('admin-show',manager));
        window.loadMatchAndShowResult(99);
    };`});
 await page.evaluate(()=>window.showFixture(false,false));
 assert.equal(await page.getByText('경기 점수 입력·수정').count(),0);
 await page.evaluate(()=>window.loadMatchToEdit(99));
 assert.equal(await page.locator('#match-game').isVisible(),false);
 await page.evaluate(()=>window.showFixture(false,true));
 await page.getByRole('button',{name:'경기 점수 입력·수정'}).click();
 assert.equal(await page.locator('#match-game').isVisible(),true);
 assert.equal(await page.getByText('매치명 수정').isVisible(),false);
 assert.equal(await page.getByText('점수 초기화').isVisible(),false);
 assert.equal(await page.getByText('인원/순서 재설정',{exact:false}).count(),0);
 assert.equal(await page.locator('#gameMatchList .match-p-line input').count(),0);
 const score=page.locator('.score-select').first();
 await score.selectOption('6');
 await page.getByText('경기 기록을 저장했어요.').waitFor();
 assert.equal(await score.inputValue(),'6');
 assert.deepEqual(await page.evaluate(()=>window.writes),[{path:'matchData/tennisHistory/99/matches/0',patch:{s1:6,played:true,scoreEdited:true}}]);
 await page.evaluate(()=>window.failScore=true);
 await score.selectOption('5');
 await page.getByText('저장하지 못했어요.',{exact:false}).waitFor();
 assert.equal(await score.inputValue(),'6');
 await page.evaluate(()=>window.showFixture(true,true));
 await page.getByRole('button',{name:'이 매치 수정/입력하기'}).click();
 assert.equal(await page.getByText('점수 초기화').isVisible(),true);
 assert.equal(await page.getByText('인원/순서 재설정',{exact:false}).isVisible(),true);
 assert.deepEqual(errors,[]);
 console.log('Monthly match UI: guest view, officer score-only entry, save/failure, director management controls passed.');
}finally{await browser.close();}
