import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {monthlyAccountLabel,rememberMonthlyReturn,popMonthlyReturn,MONTHLY_PATH} from '../monthly-login.mjs';
function storage(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};}
test('Login returns to the same-origin month app once; no external destination is accepted',()=>{
 const s=storage();
 assert.equal(rememberMonthlyReturn(s,100),true);
 assert.equal(popMonthlyReturn(s,110),MONTHLY_PATH);assert.equal(popMonthlyReturn(s,111),'');
 s.setItem('modern:monthly-login-return','https://example.invalid');assert.equal(popMonthlyReturn(s,120),'');
 rememberMonthlyReturn(s,100);assert.equal(popMonthlyReturn(s,1200101),'');
});
test('Only administrator and tournament director have edit wording',()=>{
 assert.match(monthlyAccountLabel('owner',true),/편집/);
 assert.match(monthlyAccountLabel('director',true),/편집/);
 for(const role of ['treasurer','viewer','auditor','pending'])assert.match(monthlyAccountLabel(role,true),/열람 전용/);
 assert.match(monthlyAccountLabel('director',false),/미로그인/);
 assert.match(monthlyAccountLabel('director',true,true),/차단/);
});
test('Match and accounting entry points share the login return and use existing roles',()=>{
 const monthly=readFileSync(new URL('../match/index.html',import.meta.url),'utf8');
 const access=readFileSync(new URL('../account-access.js',import.meta.url),'utf8');
 const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(monthly,/rememberMonthlyReturn\(window\.sessionStorage\)/);
 assert.match(monthly,/location\.assign\('\/\?login=1'\)/);
 assert.match(monthly,/canManageMatch\(role\)/);
 assert.match(monthly,/mayRecordMatchScores\(/);
 assert.match(monthly,/임원진 · 경기 기록 입력/);
 assert.match(monthly,/clubData\/membersPublic/);
 assert.doesNotMatch(monthly,/이메일 로그인 방식만 사용/);
 assert.match(access,/popMonthlyReturn\(window\.sessionStorage\)/);
 assert.match(home,/account-access\.js\?v=[^"']+/);
});
