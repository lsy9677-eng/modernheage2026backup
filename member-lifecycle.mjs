// Exact dates are local calendar dates in Korea, not elapsed browser-local hours.
const DAY = 86400000;
export function memberDate(value) {
    const text = String(value ?? '').trim();
    if (!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(text)) return '';
    const time = Date.parse(text+'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0,10)===text ? text : '';
}
export function exactPausePeriods(value) {
    const rows = Array.isArray(value) ? value : Object.values(value || {});
    return rows.slice(0,24).flatMap(row=>{
        const startDate=memberDate(row?.startDate), returnDate=memberDate(row?.returnDate);
        return startDate && (!row.returnDate || (returnDate && returnDate>startDate)) ? [{startDate,returnDate}] : [];
    }).sort((a,b)=>a.startDate.localeCompare(b.startDate));
}
export function validateDatedPauses(records,{status,today}) {
    const periods=exactPausePeriods(records);
    if (periods.length!==records.length) throw Error('복귀일은 휴회 시작일보다 뒤여야 합니다.');
    if (periods.some((p,i)=>i>0 && (!periods[i-1].returnDate || p.startDate<periods[i-1].returnDate)))
        throw Error('휴회 기간이 겹칩니다. 시작일과 복귀일을 확인해 주세요.');
    if (periods.some(p=>p.startDate>today)) throw Error('휴회 시작일은 오늘 이후로 등록할 수 없습니다.');
    if (status!=='휴회' && status!=='탈회' && periods.some(p=>!p.returnDate || p.returnDate>today))
        throw Error('복귀 처리를 하려면 오늘까지의 실제 복귀일을 입력해 주세요.');
    return periods;
}
export function elapsedPauseDays(start,end) {
    const a=memberDate(start),b=memberDate(end);
    if(!a||!b||b<a) return null;
    return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY);
}
export function pauseMonthsFromDates(records) {
    return exactPausePeriods(records).map(({startDate,returnDate})=>{
        const last=returnDate ? new Date(Date.parse(returnDate+'T00:00:00Z')-DAY).toISOString().slice(0,7) : '';
        return {start:startDate.slice(0,7),end:last};
    });
}
export function memberLifecycleLines(member,today) {
    if (!member) return [];
    if (member.status==='탈회') {
        const d=memberDate(member.withdrawalDate);
        return [d ? '탈회일 '+d : Number(member.withdrawnYear)>0 ? member.withdrawnYear+'년 탈회 · 날짜 미등록' : '탈회일 미등록'];
    }
    const periods=exactPausePeriods(member.pauseDatePeriods);
    const last=periods.filter(p=>!today || p.startDate<=today).at(-1);
    const legacy=(Array.isArray(member.pausePeriods)?member.pausePeriods:Object.values(member.pausePeriods||{}))
        .filter(p=>/^\d{4}-\d{2}$/.test(p?.start||'')).sort((a,b)=>a.start.localeCompare(b.start)).at(-1);
    const useExact=last && (!legacy || last.startDate.slice(0,7)>=legacy.start || member.status!=='휴회');
    if(member.status==='휴회' && !useExact) {
        return legacy ? ['휴회 시작월 '+legacy.start+' · 상세일 미등록',...(legacy.end&&/^\d{4}-\d{2}$/.test(legacy.end)?['기록된 종료월 '+legacy.end]:[])]
            : ['휴회 시작일 미등록'];
    }
    if(!useExact) return [];
    if(member.status==='휴회'){
        const days=elapsedPauseDays(last.startDate,today);
        return [
            days===null ? '휴회 시작 '+last.startDate : `${last.startDate}부터 · ${days===0?'오늘 시작':days+'일 경과'}`,
            last.returnDate ? (last.returnDate<today?'복귀 예정일 경과 · ':'복귀 예정 · ')+last.returnDate : '복귀일 미정'
        ];
    }
    if(!last.returnDate) return [];
    return ['최근 복귀 '+last.returnDate];
}
export function withdrawalYear(member,fallback=2026) {
    const date=memberDate(member?.withdrawalDate);
    return date ? Number(date.slice(0,4)) : Number(member?.withdrawnYear)||fallback;
}
