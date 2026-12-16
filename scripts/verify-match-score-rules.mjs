import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {OWNER_UID} from '../access-policy.js';
if(!process.env.FIREBASE_DATABASE_EMULATOR_HOST?.startsWith('127.0.0.1:')) throw Error('Local emulator only');
const require=createRequire(process.env.AUDIT_EMULATOR_DEPS+'/package.json');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {ref,update,remove,get,set}=require('firebase/database');
const env=await initializeTestEnvironment({projectId:process.env.MODERN_SCORE_PROJECT || 'demo-monthly-role',database:{rules:readFileSync(process.env.MODERN_SCORE_RULES || 'database.rules.json','utf8')}});
const auth=(uid,claims)=>env.authenticatedContext(uid,claims).database();
const roster=(role,id)=>({id,name:'테스트'+id,status:'남성',role,phone:'0100000000'+id});
const army=['(부)총무','재무이사','부경기이사','일반회원'].map((role,i)=>roster(role,i));
const game={id:0,t1:[{id:'m1'}],t2:[{id:'m2'}],s1:2,s2:0,h1:2,h2:0,played:false};
const match='matchData/tennisHistory/123';
const score=match+'/matches/0';
try{
 await env.clearDatabase();
 await env.withSecurityRulesDisabled(async context=>{
    const db=context.database();
    await set(ref(db,'clubData/members_acc'),army);
    for(let i=0;i<army.length;i++)await set(ref(db,'accountAccess/memberAutoRoles/testMember'+i),{...army[i],slot:String(i),checkedAt:0});
    await set(ref(db,'accountAccess/roles/testdirector'),{role:'director',email:'director@example.test'});
    await set(ref(db,match),{id:123,title:'테스트',matches:[game]});
 });
 const [officer,finance,deputy,member]=army.map((m,i)=>auth('testMember'+i));
 const owner=auth(OWNER_UID), director=auth('testdirector',{email:'director@example.test'});
 const outsider=env.unauthenticatedContext().database();
 await assertSucceeds(get(ref(outsider,score)));
 for(const who of [officer,finance,deputy]) await assertSucceeds(update(ref(who,score),{s1:6,played:true,scoreEdited:true}));
 for(const who of [member,outsider]) await assertFails(update(ref(who,score),{s2:4,played:true,scoreEdited:true}));
 for(const tries of [
   set(ref(officer,score+'/s1'),1),set(ref(officer,score+'/s2'),7),set(ref(officer,score+'/scoreEdited'),false),
   set(ref(officer,score+'/played'),'true'),remove(ref(officer,score+'/s2')),set(ref(officer,score+'/h1'),0),
   set(ref(officer,match+'/matches/1'),game),set(ref(officer,match+'/matches/1/s1'),6),
   set(ref(officer,match+'/title'),'renamed'),remove(ref(officer,match)),remove(ref(officer,score)),
   set(ref(officer,'matchData/rankingData/tiers/m1'),'A'),set(ref(officer,'matchData/clubData/attendanceData/phones'),['m1']),
   update(ref(officer,score),{s1:4,h1:0})
 ]) await assertFails(tries);
 await assertSucceeds(set(ref(director,match+'/title'),'관리자 변경'));
 await assertSucceeds(set(ref(director,'matchData/rankingData/tiers/m1'),'B'));
 await assertSucceeds(set(ref(director,'matchData/tennisHistory/1234'),{id:1234,matches:[game]}));
 await assertSucceeds(set(ref(owner,'clubData/members_acc/0/status'),'휴회'));
 await assertFails(update(ref(officer,score),{s2:5,played:true,scoreEdited:true}));
 console.log('Monthly role rules: existing score leaves only; input allowed to current officers, management retained for owner/director.');
}finally{await env.cleanup();}
