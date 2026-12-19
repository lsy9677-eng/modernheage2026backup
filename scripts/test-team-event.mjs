import test from 'node:test';
import assert from 'node:assert/strict';
import {availableTeamPlayers,splitTeamPlayers,buildTeamFixtures,blankTeamFixtures,validateTeamFixtures,calculateTeamEvent,calculateTeamEventRounds,sequentialTeamSlots,teamSlotLabel} from '../match/team-event-model.mjs';

const ids=Array.from({length:14},(_,i)=>'m_player_'+i);
test('14 checked players split into 7 and 7, with no double-booking in three-court rounds',()=>{
 const all=ids.map((phone,i)=>({phone,name:'선수 '+i,status:i%2?'여성':'남성'}));
 const ready=availableTeamPlayers([...all,{phone:'01000000000',name:'번호 제외',status:'남성'},{phone:'m_paused',name:'휴회 제외',status:'휴회'}],new Set(ids));
 assert.equal(ready.length,14);
 assert.ok(ready.every(x=>x.attending));
 const map=splitTeamPlayers(ids,()=>.45), a=ids.filter(x=>map.get(x)==='a'), b=ids.filter(x=>map.get(x)==='b');
 const roster=Object.fromEntries(ids.map(id=>[id,{side:map.get(id)}]));
 assert.deepEqual([a.length,b.length],[7,7]);
 const games=buildTeamFixtures(a,b,{rounds:3,courts:3});
 assert.equal(games.length,9);
 assert.ok(validateTeamFixtures(games,roster));
 const counts=Object.fromEntries(ids.map(id=>[id,0]));
 games.forEach(g=>g.a.concat(g.b).forEach(id=>counts[id]++));
 assert.ok(Object.values(counts).every(count=>count>=2&&count<=3));
 const invalid=structuredClone(games);invalid[0].a[0]=invalid[1].a[0];
 assert.equal(validateTeamFixtures(invalid,roster),false);
 assert.throws(()=>buildTeamFixtures(a.slice(0,5),b,{rounds:3,courts:4}),/코트 수/);
});
test('both team outcome rules and final ties use only recorded scores',()=>{
 const games={g1:{},g2:{},g3:{}};
 const event={games,scores:{g1:{a:7,b:6},g2:{a:7,b:6},g3:{a:0,b:7}}};
 assert.equal(calculateTeamEvent({...event,rule:'winsGames'}).winner,'a');
 assert.equal(calculateTeamEvent({...event,rule:'games'}).winner,'b');
 assert.equal(calculateTeamEvent({...event,scores:{g1:{a:0,b:0},g2:{a:5,b:9},g3:{a:9,b:5}},rule:'winsGames'}).winner,'draw');
 const two={games:{g1:{},g2:{}},rule:'winsGames',scores:{g1:{a:7,b:6},g2:{a:0,b:7},g99:{a:99,b:0}}};
 assert.equal(calculateTeamEvent(two).winner,'b');
 assert.equal(calculateTeamEvent({...event,scores:{g1:{a:7,b:6}}}).winner,null);
});

test('seven per team can play four doubles with a non-overlapping fourth match per round',()=>{
 const a=ids.slice(0,7), b=ids.slice(7);
 const roster=Object.fromEntries(ids.map((id,i)=>[id,{side:i<7?'a':'b'}]));
 const games=buildTeamFixtures(a,b,{rounds:2,courts:4});
 assert.equal(games.length,8);
 assert.ok(sequentialTeamSlots(games));
 assert.ok(validateTeamFixtures(games,roster));
 assert.deepEqual(games.map(g=>[g.round,g.court]),[[1,1],[1,2],[1,3],[2,4],[3,1],[3,2],[3,3],[4,4]]);
 const repeats={a:new Set(),b:new Set()};
 for(const start of [1,3])for(const side of ['a','b']){
   const first=games.filter(g=>g.round===start).flatMap(g=>g[side]);
   const extra=games.find(g=>g.round===start+1)[side];
   assert.equal(new Set(first).size,6);
   assert.equal(new Set([...first,...extra]).size,7);
   const repeated=extra.find(id=>first.includes(id));
   assert.ok(!repeats[side].has(repeated));
   repeats[side].add(repeated);
 }
 const bad=structuredClone(games);
 const already=bad.slice(0,3).flatMap(g=>g.a);
 bad[3].a=already.slice(0,2);
 assert.equal(validateTeamFixtures(bad,roster),false);
 assert.equal(teamSlotLabel(4,true),'2라운드 · 순차 4번째 경기 (앞 경기 종료 후)');
 assert.throws(()=>buildTeamFixtures(a,b,{rounds:7,courts:4}),/1~6라운드/);
 const regular=buildTeamFixtures([...a,'m_extra_a'],[...b,'m_extra_b'],{rounds:2,courts:4});
 assert.equal(sequentialTeamSlots(regular),false);
 assert.ok(regular.every(g=>g.round<=2));
});

test('8 versus 6 plays all 14 with two repeats only on the smaller team',()=>{
 const a=ids.slice(0,8), b=ids.slice(8);
 const roster=Object.fromEntries(ids.map((id,i)=>[id,{side:i<8?'a':'b'}]));
 const games=buildTeamFixtures(a,b,{rounds:2,courts:4});
 assert.equal(games.length,8);
 assert.ok(validateTeamFixtures(games,roster));
 for(const start of [1,3])for(const side of ['a','b']){
   const first=games.filter(g=>g.round===start).flatMap(g=>g[side]);
   const extra=games.find(g=>g.round===start+1)[side];
   assert.equal(new Set(first).size,6);
   assert.equal(new Set(extra).size,2);
   assert.equal(new Set([...first,...extra]).size,side==='a'?8:6);
 }
});

test('manual round starts with empty seats and keeps the 7 versus 7 time slots',()=>{
 const a=ids.slice(0,7),b=ids.slice(7);
 const roster=Object.fromEntries(ids.map((id,i)=>[id,{side:i<7?'a':'b'}]));
 const blank=blankTeamFixtures(a,b,{rounds:2,courts:4});
 assert.equal(blank.length,8);
 assert.ok(sequentialTeamSlots(blank));
 assert.ok(blank.every(g=>[...g.a,...g.b].every(id=>id==='')));
 assert.equal(validateTeamFixtures(blank,roster),false);
 for(const [i,g] of blank.entries()){
   const slot=[0,2,4,6][i%4],next=slot===6?0:slot+1;
   g.a=[a[slot],a[next]];g.b=[b[slot],b[next]];
 }
 assert.ok(validateTeamFixtures(blank,roster));
});

test('two official rounds are computed individually and combined under the saved rule',()=>{
 const games=Object.fromEntries(buildTeamFixtures(ids.slice(0,6),ids.slice(7,13),{rounds:2,courts:3}).map((g,i)=>['g'+(i+1),g]));
 const scores={g1:{a:6,b:5},g2:{a:6,b:5},g3:{a:6,b:5},g4:{a:0,b:6},g5:{a:0,b:6},g6:{a:6,b:5}};
 const event={games,scores,rule:'winsGames'};
 const [one,two]=calculateTeamEventRounds(event);
 assert.deepEqual([one.winner,two.winner],['a','b']);
 assert.deepEqual([one.total,two.total],[3,3]);
 assert.equal(calculateTeamEvent(event).winner,'a');
 assert.equal(calculateTeamEvent({...event,rule:'games'}).winner,'b');
 const tiedWins={...scores,g6:{a:1,b:6}};
 assert.equal(calculateTeamEvent({...event,scores:tiedWins}).winner,'b');
 assert.equal(calculateTeamEventRounds({...event,scores:{g1:scores.g1}})[0].winner,null);
 const sequential=Object.fromEntries(blankTeamFixtures(ids.slice(0,7),ids.slice(7),{rounds:2,courts:4}).map((g,i)=>['g'+(i+1),g]));
 assert.deepEqual(calculateTeamEventRounds({games:sequential,scores:{g4:{a:6,b:2}}}).map(x=>[x.round,x.total,x.played]),[[1,4,1],[2,4,0]]);
});
