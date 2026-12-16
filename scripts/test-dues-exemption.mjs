import {test} from 'node:test';
import assert from 'node:assert/strict';
import {duesExemptionKind, hasDuesExemption} from '../dues-exemption.mjs';
import {memberYearMonths,memberYearFullyPaid} from '../member-months.mjs';
test('only current secretary is exempt by title; other waivers follow stable ID/year',()=>{
    const map={2026:{'8':true,'9':{reason:'ignored'}}};
    assert.equal(duesExemptionKind({id:1,role:'총무'},2026,map),'role');
    assert.equal(duesExemptionKind({id:1,role:'(부)총무'},2026,map),'');
    assert.equal(duesExemptionKind({id:1,role:'전임 총무'},2026,map),'');
    assert.equal(duesExemptionKind({id:'8',name:'changed'},2026,map),'manual');
    assert.equal(duesExemptionKind({id:'8'},2027,map),'');
    assert.equal(hasDuesExemption(map,'9',2026),false);
});
test('payments remain visible; waived months do not look paid or unpaid',()=>{
    const member={role:'',status:'여성',joinDate:'2026-02-01',paid:[false,true]};
    const options={year:2026,month:12,waived:true,unpaidMonths:['3월']};
    assert.equal(memberYearFullyPaid(member,options),false);
    const states=memberYearMonths(member,options).map(x=>x.state);
    assert.equal(states[0],'outside');
    assert.equal(states[1],'paid');
    assert.equal(states[2],'waived');
    assert.equal(states[11],'waived');
    assert.equal(memberYearMonths(member,{...options,waived:false})[2].state,'unpaid');
});
