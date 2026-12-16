// A manual waiver is scoped to one calendar year and one stable roster ID.
export const isDuesYear = value => /^20[0-9]{2}$/.test(String(value ?? ''));
export const isDuesMemberId = value => /^[a-zA-Z0-9_-]{1,60}$/.test(String(value ?? ''));
export function hasDuesExemption(records,memberId,year) {
    return isDuesYear(year) && isDuesMemberId(memberId) &&
        Object.hasOwn(records || {},String(year)) &&
        Object.hasOwn(records[String(year)] || {},String(memberId)) &&
        records[String(year)][String(memberId)] === true;
}
export function duesExemptionKind(member,year,records) {
    if (!member) return '';
    if (String(member.role || '').trim() === '총무') return 'role';
    return hasDuesExemption(records,member.id,year) ? 'manual' : '';
}
