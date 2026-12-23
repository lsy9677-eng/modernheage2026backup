import { pauseMonthsFromDates } from './member-lifecycle.mjs?v=20261217_lifecycle';

// Calendar display only: this does not redefine amounts or the existing annual completion rule.
export function monthKey(value) {
    return /^(\d{4})[-.](0[1-9]|1[0-2])(?:[-.]\d{1,2})?$/.test(String(value||'').trim())
        ? String(value).trim().slice(0,7).replace('.','-') : '';
}

export function normalizePausePeriods(value) {
    const rows = Array.isArray(value) ? value : Object.values(value || {});
    return rows.slice(0,24).flatMap(row => {
        const start = monthKey(row?.start);
        const end = monthKey(row?.end);
        return start && (!row.end || (end && end >= start)) ? [{start,end}] : [];
    });
}

export const monthLabels = Object.freeze({
    paid:['✓','납부'], unpaid:['!','미납'], pause:['∕','휴회'], outside:['–','가입·복귀 전'],
    future:['·','기한 전'], unknown:['?','기간 미기록'], exempt:['–','회비 대상 아님'],
    pausedPaid:['✓','휴회 (납부 기록 있음)'], waived:['면','회비 면제']
});

export function memberYearMonths(member, {year,month,joinTransaction,unpaidMonths=[],waived=false}) {
    const join = monthKey(member.joinDate) || monthKey(joinTransaction?.date);
    const dated = pauseMonthsFromDates(member.pauseDatePeriods);
    const periods = [...dated,...normalizePausePeriods(member.pausePeriods).filter(p=>!dated.some(d=>d.start===p.start))];
    return Array.from({length:12}, (_,i) => {
        const num = i+1;
        const key = `${year}-${String(num).padStart(2,'0')}`;
        const paid = Boolean(member.paid?.[i]);
        const paused = periods.some(p => p.start <= key && (p.end ? key <= p.end : member.status === '휴회'));
        let state;
        if (paused) state = paid ? 'pausedPaid' : 'pause';
        else if (paid) state = 'paid';
        else if (join && key < join) state = 'outside';
        else if (member.status === '탈회') state = 'exempt';
        else if (waived || member.role === '총무') state = 'waived';
        else if (member.status === '휴회') state = num <= month ? 'unknown' : 'future';
        else if (num >= month) state = 'future';
        else state = unpaidMonths.includes(num+'월') ? 'unpaid' : 'exempt';
        return {num,state};
    });
}

export function memberYearFullyPaid(member, {year,joinTransaction,waived=false}={}) {
    if (waived || ['휴회','탈회'].includes(member.status) || member.role === '총무') return false;
    const join = monthKey(member.joinDate) || monthKey(joinTransaction?.date);
    if (join && Number(join.slice(0,4)) > year) return false;
    const start = join && Number(join.slice(0,4)) === year ? Number(join.slice(5,7))-1 : 0;
    return Array.from({length:12-start},(_,i)=>Boolean(member.paid?.[i+start])).every(Boolean);
}

// Display-only reminder: current month's unpaid fee is not yet an overdue balance.
export function memberPaymentNeedsAttention(member, {year,month,joinTransaction,waived=false,lastPaid=-1,monthlyFee=0}) {
    if (waived || member.role === '총무' || ['휴회','탈회'].includes(member.status)) return false;
    if (!(Number(monthlyFee)>0) || !Number.isInteger(month) || month<1 || month>12 || !(lastPaid>=0 && lastPaid<month-1)) return false;
    const currentKey = `${year}-${String(month).padStart(2,'0')}`;
    const join = monthKey(member.joinDate) || monthKey(joinTransaction?.date);
    if (join && join>=currentKey) return false;
    const state = memberYearMonths(member,{year,month,joinTransaction,waived})[month-1]?.state;
    return state === 'future';
}
