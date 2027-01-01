import { memberDate, pauseMonthsFromDates } from './member-lifecycle.mjs?v=20261217_lifecycle';
import { normalizePausePeriods } from './member-months.mjs?v=20261223_dues';
import { hasDuesExemption } from './dues-exemption.mjs?v=20261217_exemption';

export const CARRY_BASE_YEAR = 2026;
export const BASE_YEAR_RATES = Object.freeze({'남성':40000,'여성':20000,'부부(남)':40000,'부부(여)':10000});
function memberRecordMonth(id) {
    const n=Number(id);
    if (!/^\d{13}$/.test(String(id||'')) || !Number.isSafeInteger(n)) return '';
    const y=new Date(n+9*3600000).getUTCFullYear();
    return y>=2020 && y<=2100 ? y+'-'+String(new Date(n+9*3600000).getUTCMonth()+1).padStart(2,'0') : '';
}
function yearStart(member, join, year) {
    const date=memberDate(member.joinDate)||memberDate(join?.date);
    if (date && Number(date.slice(0,4))>year) return 12;
    return date && Number(date.slice(0,4))===year ? Number(date.slice(5,7))-1 : 0;
}
function knownMonth(member, join, paidByYear) {
    const date=memberDate(member.joinDate)||memberDate(join?.date);
    if (date) return date.slice(0,7);
    const candidates=[memberRecordMonth(member.id),...Array.from(paidByYear.entries()).flatMap(([y,months])=>months.some(Boolean)?[y+'-'+String(months.findIndex(Boolean)+1).padStart(2,'0')]:[])].filter(Boolean).sort();
    return candidates[0] || '';
}
export function priorYearArrears(member,{year,join,paidByYear=new Map(),exemptions={},exemptionsReady=true,ambiguousYears=new Set(),ratesByYear={},currentRates={}}) {
    const result={amount:0,months:[],years:[],reviewYears:[]};
    if(!member || year<=CARRY_BASE_YEAR) return result;
    const inactive=['휴회','탈회'].includes(member.status);
    // Historical withdrawals stay archived; a newly inactive member with old unpaid periods requires review.
    const inactiveSince=member.status==='탈회' ? memberDate(member.withdrawalDate).slice(0,7) : member.status==='휴회' ? [...pauseMonthsFromDates(member.pauseDatePeriods),...normalizePausePeriods(member.pausePeriods)].filter(p=>!p.end).map(p=>p.start).sort().at(-1) : '';
    if(inactive && (!inactiveSince || Number(inactiveSince.slice(0,4))<year)) return result;
    const evidence=knownMonth(member,join,paidByYear);
    const first=evidence ? Number(evidence.slice(0,4)):0;
    const dated=pauseMonthsFromDates(member.pauseDatePeriods);
    const pauses=[...dated,...normalizePausePeriods(member.pausePeriods).filter(p=>!dated.some(d=>d.start===p.start))];
    for(let y=CARRY_BASE_YEAR;y<year;y++){
        if(first && first>y) continue;
        if(hasDuesExemption(exemptions,member.id,y)) continue;
        const paid=paidByYear.get(y)||[];
        const missing=[];let uncertain=false;
        for(let i=yearStart(member,join,y);i<12;i++){
            const key=y+'-'+String(i+1).padStart(2,'0');
            if(paid[i]||pauses.some(p=>p.start<=key&&p.end&&key<=p.end)) continue;
            if(!evidence || key<evidence) {uncertain=true;continue;}
            missing.push(i+1);
        }
        if(uncertain) result.reviewYears.push(y);
        if(!missing.length) continue;
        // Today's treasurer role is not evidence of a waiver in a prior year.
        const rate=Number(y===CARRY_BASE_YEAR ? BASE_YEAR_RATES[member.status] : ratesByYear[y]?.[member.status] ?? (currentRates[member.status]===BASE_YEAR_RATES[member.status]?currentRates[member.status]:NaN));
        if(inactive||!first||!exemptionsReady||ambiguousYears.has(y)||!Number.isFinite(rate)||rate<=0){
            if(!result.reviewYears.includes(y)) result.reviewYears.push(y);continue;
        }
        const amount=missing.length*rate;
        result.amount+=amount;
        result.months.push(...missing.map(n=>y+'년 '+n+'월'));
        result.years.push({year:y,months:missing,amount,rate});
    }
    return result;
}
export function combineArrears(current,prior,year){
    const currentMonths=current.months||[];
    return {...current,amount:current.amount+prior.amount,months:[...prior.months,...currentMonths.map(m=>prior.amount?year+'년 '+m:m)],currentMonths,currentAmount:current.amount,carryAmount:prior.amount,carryYears:prior.years,reviewYears:prior.reviewYears};
}
