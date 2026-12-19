import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {isTeamGameReady,preserveScoredTeamEvent} from '../match/team-event-model.mjs';
import {OWNER_UID} from '../access-policy.js';
if(!process.env.FIREBASE_DATABASE_EMULATOR_HOST?.startsWith('127.0.0.1:'))throw Error('Local emulator only');
const require=createRequire(process.env.AUDIT_EMULATOR_DEPS+'/package.json');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {ref,get,set,update,remove,onValue,push,serverTimestamp,runTransaction}=require('firebase/database');
const env=await initializeTestEnvironment({projectId:'demo-team-event',database:{rules:readFileSync('database.rules.json','utf8')}});
const account=(uid,claims)=>env.authenticatedContext(uid,claims).database();
const owner=account(OWNER_UID), director=account('director',{email:'director@example.test'}), officer=account('officer'), regular=account('regular'), guest=env.unauthenticatedContext().database();
const eventRoot='matchData/teamEvents/'+'1'.repeat(20);
const data={
 title:'가상 청백전',date:'2026-12-19',teamA:'청팀',teamB:'백팀',rule:'winsGames',createdAt:serverTimestamp(),
 roster:{m_1:{name:'가',side:'a'},m_2:{name:'나',side:'a'},m_3:{name:'다',side:'b'},m_4:{name:'라',side:'b'}},
 games:{g1:{a:['m_1','m_2'],b:['m_3','m_4'],round:1,court:1}}
};
const score=eventRoot+'/scores/g1';
try{
 await env.clearDatabase();
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.database();
  await set(ref(db,'accountAccess/roles/director'),{email:'director@example.test',role:'director'});
  for(const [i,uid,role] of [[1,'officer','부경기이사'],[2,'regular','일반회원']]){
   const row={id:i,phone:'0100000000'+i,name:uid,status:'남성'};
   await set(ref(db,'clubData/members_acc/'+i),{...row,role});
   await set(ref(db,'accountAccess/memberAutoRoles/'+uid),{...row,slot:String(i),checkedAt:1});
  }
 });
 for(const actor of [officer,regular,guest])await assertFails(set(ref(actor,eventRoot),data));
 await assertFails(set(ref(owner,eventRoot),{...data,games:{g1:{...data.games.g1,a:['m_3','m_2']}}}));
 await assertFails(set(ref(owner,eventRoot),{...data,roster:{...data.roster,m_1:{name:'가',side:'a',phone:'01000000001'}}}));
 await assertSucceeds(set(ref(director,eventRoot),data));
 const publicResult=(await assertSucceeds(get(ref(guest,eventRoot)))).val();
 assert.equal(publicResult.title,data.title);
 assert.equal((await assertSucceeds(runTransaction(ref(officer,score),()=>({a:6,b:2}),{applyLocally:false}))).committed,true);
 assert.deepEqual((await get(ref(guest,score))).val(),{a:6,b:2});
 await assertSucceeds(set(ref(officer,score),{a:7,b:6}));
 await assertSucceeds(set(ref(owner,score),{a:7,b:5}));
 await assertSucceeds(set(ref(director,score),{a:7,b:4}));
 for(const actor of [regular,guest])await assertFails(set(ref(actor,score),{a:4,b:0}));
 for(const bad of [{a:-1,b:1},{a:1.2,b:1},{a:5},{a:2,b:100},{a:4,b:4,extra:1}])await assertFails(set(ref(officer,score),bad));
 await assertFails(remove(ref(officer,score)));
 await assertFails(set(ref(officer,eventRoot+'/scores/g2'),{a:6,b:0}));
 await assertFails(set(ref(officer,eventRoot+'/games/g1/court'),2));
 await assertFails(update(ref(officer,eventRoot),{'scores/g1':{a:6,b:3},teamA:'변경'}));
 await assertFails(set(ref(officer,eventRoot+'/roster/m_1/name'),'다른 사람'));
 await assertSucceeds(set(ref(owner,'clubData/members_acc/1/status'),'휴회'));
 await assertFails(set(ref(officer,score),{a:0,b:1}));
 const app=readFileSync('match/index.html','utf8');
 const adapterSource=app.slice(app.indexOf('    const TEAM_EVENT_ROOT='),app.indexOf('    onValue(ref(db,TEAM_DRAFT_LIST)'));
 const adapter=(db,isAdmin=true)=>new Function('db','ROOT','window','auth','installTeamEvents','ref','get','set','onValue','push','serverTimestamp','runTransaction','remove','isTeamGameReady','preserveScoredTeamEvent',adapterSource+'\nreturn Object.assign(teamEventUI,{syncDraftList});')(
   db,'matchData/',{isAdmin,canRecordMatch:isAdmin},{currentUser:{uid:'fixture'}},options=>options,ref,get,set,onValue,push,serverTimestamp,runTransaction,remove,isTeamGameReady,preserveScoredTeamEvent
 );
 await assertSucceeds(set(ref(owner,'clubData/members_acc/1/status'),'남성'));
 const secondId='3'.repeat(20);
 const secondRoot='matchData/teamEvents/'+secondId;
 const pending={...data.games.g1,round:2,b:['','']};
 await assertSucceeds(set(ref(director,secondRoot),{...data,games:{...data.games,g2:pending}}));
 await assertFails(set(ref(officer,secondRoot+'/scores/g2'),{a:6,b:1}));
 await assertFails(set(ref(director,secondRoot+'/scores/g2'),{a:6,b:1}));
 await assertSucceeds(set(ref(officer,secondRoot+'/scores/g1'),{a:6,b:1}));
 await assertFails(set(ref(officer,secondRoot+'/games/g1/practice'),true));
 await assertFails(set(ref(director,secondRoot+'/games/g1/practice'),'yes'));
 const live=adapter(director);
 const marked=await live.setPractice(secondId,'g1',data.games.g1,true);
 assert.equal(marked.games.g1.practice,true);
 assert.deepEqual(marked.scores.g1,{a:6,b:1});
 assert.equal(await live.updateEvent(secondId,{...marked,games:{g2:pending}},marked),false);
 assert.equal(await live.updateEvent(secondId,{...marked,games:{...marked.games,g2:{...data.games.g1,round:2}}},marked),true);
 await assertSucceeds(set(ref(officer,secondRoot+'/scores/g2'),{a:4,b:6}));
 if(process.env.TEAM_EVENT_ONLY==='1'){console.log('Confirmed-event rules and transactions verified.');process.exitCode=0;} else {
 const draftRef='matchPrivate/teamEventDrafts';
 const demo=adapter(director);
 await assertSucceeds(demo.saveDraft(null,{title:'현장 청백전',date:'',games:null,assign:{}},0));
 const list=await demo.readDrafts();
 const draftId=Object.keys(list)[0];
 assert.equal(list[draftId].title,'현장 청백전');
 const summaryRoot='matchData/teamEventDraftSummaries/';
 const preview=(await assertSucceeds(get(ref(guest,summaryRoot+draftId)))).val();
 assert.deepEqual(Object.keys(preview).sort(),['count','date','revision','title','updatedAt']);
 const oldId='2'.repeat(20);
 await assertSucceeds(set(ref(director,draftRef+'/'+oldId),{...list[draftId],title:'이전 임시저장'}));
 await demo.syncDraftList();
 assert.equal((await get(ref(guest,summaryRoot+oldId))).val().title,'이전 임시저장');
 assert.equal((await get(ref(guest,'matchData/teamEvents/'+draftId))).exists(),false);
 for(const actor of [officer,regular,guest]){
   await assertFails(get(ref(actor,draftRef)));
   await assertFails(set(ref(actor,summaryRoot+draftId),{title:'denied'}));
   await assertFails(set(ref(actor,draftRef+'/'+draftId),{title:'denied'}));
 }
 const partial={title:'현장 청백전',date:'2026-12-19',assign:{m_1:'',m_2:'a'},games:null};
 assert.equal(await demo.saveDraft(draftId,partial,1),true);
 assert.equal(await demo.saveDraft(draftId,{...partial,title:'stale'},1),false);
 assert.equal((await demo.readDrafts())[draftId].assign.m_1,'');
 assert.equal((await get(ref(guest,summaryRoot+draftId))).val().count,2);
 assert.equal(await demo.createEvent(data,draftId,1),null);
 assert.equal(await demo.createEvent(data,draftId,2),draftId);
 assert.equal(await demo.createEvent(data,draftId,2),null);
 assert.equal(await demo.saveDraft(draftId,partial,2),false);
 assert.equal((await demo.readDrafts())[draftId],undefined);
 assert.equal((await get(ref(guest,summaryRoot+draftId))).exists(),false);
 assert.equal((await get(ref(guest,'matchData/teamEvents/'+draftId))).val().title,data.title);
 console.log('Team event rules: director creation, officer score only and current membership, open results with no contact fields.');
 }
} finally{await env.cleanup();}
