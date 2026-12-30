import {memberDate} from './member-lifecycle.mjs?v=20261217_lifecycle';
export const PRIVATE_REASON_MAX = 400;
export const privateReason = value => typeof value==='string' ? value.trim().slice(0,PRIVATE_REASON_MAX) : '';
export function withdrawalKind(value) {
    return value==='ordinary' || value==='expelled' ? value : '';
}
export function withdrawalKindLabel(value) {
    return value==='expelled' ? '제명' : value==='ordinary' ? '일반 탈회' : '탈회 (유형 미기록)';
}
export function withdrawalHistory(member) {
    const raw=Array.isArray(member?.withdrawalHistory) ? member.withdrawalHistory : Object.values(member?.withdrawalHistory || {});
    const entries=raw.filter(x=>x && typeof x==='object').map(x=>({
        date:memberDate(x.date), year:/^(19|20|21)\d{2}$/.test(String(x.year||'')) ? Number(x.year) : 0,
        kind:withdrawalKind(x.kind), reason:privateReason(x.reason)
    }));
    if (member?.status==='탈회' && !entries.length) {
        const date=memberDate(member.withdrawalDate);
        const year=date ? Number(date.slice(0,4)) : /^(19|20|21)\d{2}$/.test(String(member.withdrawnYear||'')) ? Number(member.withdrawnYear) : 2026;
        entries.push({date,year,kind:'',reason:''});
    }
    return entries;
}
export function nextWithdrawalHistory(member,{status,date,year,kind,reason}) {
    const items=withdrawalHistory(member);
    if (status!=='탈회') return items;
    const when=memberDate(date);
    const previous=member?.status==='탈회' ? items.at(-1) : null;
    const entry={date:when,year:when ? Number(when.slice(0,4)) : previous?.year || year || 0,kind:withdrawalKind(kind),reason:privateReason(reason)};
    if (previous) items[items.length-1]=entry;
    else items.push(entry);
    return items;
}
const nameKey=value=>typeof value==='string' ? value.normalize('NFKC').trim().replace(/\s/g,'') : '';
function phoneKey(value) {
    let digits=String(value || '').normalize('NFKC').replace(/[^0-9]/g,'');
    if (digits.startsWith('82') && /^821[016789]\d{7,8}$/.test(digits)) digits='0'+digits.slice(2);
    return /^01[016789]\d{7,8}$/.test(digits) ? digits : '';
}
export function rosterIdentityMatches(rows,name,phone) {
    const n=nameKey(name), p=phoneKey(phone);
    if(!n||!p) return [];
    return rows.filter(m=>nameKey(m?.name)===n && phoneKey(m?.phone)===p);
}
export function redactRosterReasons(member) {
    const safe={...member};
    delete safe.withdrawalHistory;
    for(const field of ['pausePeriods','pauseDatePeriods']){
        if(!safe[field]) continue;
        const rows=Array.isArray(safe[field]) ? safe[field] : Object.values(safe[field]);
        safe[field]=rows.filter(Boolean).map(({reason:omitted,...period})=>period);
    }
    return safe;
}
