import {matchOfficerSlot} from './committee-share.mjs?v=20261215_committee_batch';

const eligibleRole=/회장|총무|이사|감사|운영위원/;
const excludedRole=/전\s*(?:년\s*)?회장|전임|고문|명예/;
const stableId=/^[A-Za-z0-9_-]{1,60}$/;

export function eligibleCommitteeMembers(roster) {
 const rows=Object.values(roster||{}).flatMap(m=>{
   const role=String(m?.role||'').trim(),name=String(m?.name||'').trim();
   if(!role||!name||!eligibleRole.test(role)||excludedRole.test(role))return [];
   const hit=matchOfficerSlot({role,name},roster);
   return hit?[{name,role,memberId:hit.id}]:[];
 });
 const counts=new Map();
 for(const {memberId} of rows)counts.set(memberId,(counts.get(memberId)||0)+1);
 return rows.filter(x=>counts.get(x.memberId)===1);
}

export function standingIdsFromRecord(record) {
 return new Set(Object.entries(record||{}).filter(([id,value])=>stableId.test(id)&&value===true).map(([id])=>id));
}

export function standingMembersForMotion(roster,ids) {
 return roster.filter(m=>ids.has(m.memberId)).slice(0,50);
}
