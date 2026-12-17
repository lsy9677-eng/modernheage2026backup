import test from 'node:test';
import assert from 'node:assert/strict';
import {availableTeamPlayers,splitTeamPlayers,buildTeamFixtures,validateTeamFixtures,calculateTeamEvent} from '../match/team-event-model.mjs';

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
 assert.throws(()=>buildTeamFixtures(a,b,{rounds:3,courts:4}),/코트 수/);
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
