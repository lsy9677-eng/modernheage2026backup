import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mayRecordMatchScores, MATCH_SCORE_OFFICES, scorePatch, projectGameStatistics} from '../match/match-score-policy.mjs';

test('only verified, active, uniquely matched officers can record results',()=>{
 const proof={id:'3',name:'테스트'};
 const roster=[{id:3,name:'테스트',role:'(부)경기이사',status:'남성'}];
 assert.equal(mayRecordMatchScores(true,roster,proof,'남성'),true);
 assert.equal(mayRecordMatchScores(false,roster,proof,'남성'),false);
 assert.equal(mayRecordMatchScores(true,roster,proof,'휴회'),false);
 assert.equal(mayRecordMatchScores(true,[{...roster[0],role:'고문'}],proof,'남성'),false);
 assert.equal(mayRecordMatchScores(true,[{...roster[0],role:''}],proof,'남성'),false);
 assert.equal(mayRecordMatchScores(true,[...roster,...roster],proof,'남성'),false);
 assert.equal(mayRecordMatchScores(true,roster,{id:'4',name:'테스트'},'남성'),false);
 assert.deepEqual(MATCH_SCORE_OFFICES,createRequire(import.meta.url)('./match-score-rules.cjs').offices);
});
test('score edits preserve opposing score, team, match and handicap; invalid scores do not write',()=>{
 const game={h1:2,h2:0,s1:2,s2:4,played:true};
 assert.deepEqual(scorePatch(game,{team:1,value:'6'}),{s1:6,played:true,scoreEdited:true});
 assert.deepEqual(scorePatch(game,{played:false}),{played:false,scoreEdited:true});
 for(const value of ['3.2','6xx','7','1',null])assert.equal(scorePatch(game,{team:1,value}),null);
 assert.equal(scorePatch(game,{team:3,value:'4'}),null);
 assert.deepEqual(game,{h1:2,h2:0,s1:2,s2:4,played:true});
});
test('ranking is derived from saved game fields and tolerates a missing legacy player',()=>{
 const a={id:'m1',pts:9},b={id:'m2'},c={id:'m3'};
 const game={t1:[a,c],t2:[b,{id:'legacy'}],s1:6,s2:4,played:true,scoreEdited:true};
 assert.equal(projectGameStatistics({players:[a,b,c],matches:[game]}),true);
 assert.equal(a.pts,2);
 assert.equal(a.diff,2);
 assert.equal(b.losses,1);
 assert.equal(c.wins,1);
 game.played=false;
 assert.equal(projectGameStatistics({players:[a,b,c],matches:[game]}),false);
 assert.equal(a.pts,0);
});
