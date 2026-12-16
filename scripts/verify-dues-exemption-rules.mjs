import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {OWNER_UID} from '../access-policy.js';
if(!process.env.FIREBASE_DATABASE_EMULATOR_HOST?.startsWith('127.0.0.1:')) throw Error('Local emulator only');
const require=createRequire(process.env.AUDIT_EMULATOR_DEPS+'/package.json');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {ref,remove,get,set}=require('firebase/database');
const env=await initializeTestEnvironment({projectId:'demo-dues-exempt',database:{rules:readFileSync('database.rules.json','utf8')}});
const auth=(uid,claims)=>env.authenticatedContext(uid,claims).database();
const where='clubData/duesExemptions';
try{
 await env.clearDatabase();
 await env.withSecurityRulesDisabled(async context=>{
    const db=context.database();
    const row={id:123,name:'테스트',phone:'01000000000',role:'여성이사',status:'여성'};
    await set(ref(db,'clubData/members_acc/0'),row);
    await set(ref(db,'accountAccess/memberAutoRoles/member'),{...row,slot:'0'});
    await set(ref(db,'accountAccess/roles/treasurer'),{role:'treasurer',email:'treasurer@example.test'});
 });
 const owner=auth(OWNER_UID), treasurer=auth('treasurer',{email:'treasurer@example.test'}), member=auth('member'),
       visitor=env.unauthenticatedContext().database(), outsider=auth('outsider');
 const path=where+'/2026/123';
 await assertFails(get(ref(visitor,where)));
 await assertFails(get(ref(outsider,where)));
 for (const account of [treasurer,member,visitor,outsider]) await assertFails(set(ref(account,path),true));
 await assertFails(set(ref(owner,path),{reason:'not permitted'}));
 await assertFails(set(ref(owner,path),false));
 await assertFails(set(ref(owner,where+'/anytime/123'),true));
 await assertSucceeds(set(ref(owner,path),true));
 await assertSucceeds(get(ref(member,where)));
 await assertSucceeds(get(ref(treasurer,where)));
 await assertFails(remove(ref(treasurer,path)));
 await assertFails(remove(ref(member,path)));
 await assertSucceeds(remove(ref(owner,path)));
 console.log('Only the owner can register or remove yearly dues waivers; authenticated ledger readers see the Boolean marker only.');
} finally { await env.cleanup(); }
