
import { withdrawalHistory } from './member-history.mjs?v=20261230_withdrawal';
import { memberDate, withdrawalYear } from './member-lifecycle.mjs?v=20261217_lifecycle';

const validYear = value => /^(19|20|21)\d{2}$/.test(String(value)) ? Number(value) : 0;
// Amounts follow the accounting transaction date; explicit dues attribution wins for the month marker.
export function duesYearOf(transaction) {
    if(transaction?.type!=='income' || !['월회비','가입비'].includes(transaction.cat))return 0;
    const year=validYear(memberDate(transaction.date).slice(0,4));
    if(transaction.cat==='가입비')return year;
    const years=[...new Set([...String(transaction.desc||'').matchAll(/(?:^|[^0-9])((?:19|20|21)\d{2})\s*년/g)].map(m=>Number(m[1])))];
    return years.length===1 ? years[0] : years.length>1 ? 0 : year;
}
function records(member) {
    const rows=withdrawalHistory(member).map(e=>({...e,year:e.date?Number(e.date.slice(0,4)):validYear(e.year)}));
    if(member?.status==='탈회'){
        const date=memberDate(member.withdrawalDate);
        const year=validYear(withdrawalYear(member));
        const last=rows.at(-1);
        if(year && last && !last.year && !last.date) rows[rows.length-1]={...last,date,year};
        else if(year && !last) rows.push({date,year,kind:'',reason:''});
        else if(date && last && !last.date && last.year===year) rows[rows.length-1]={...last,date,year};
    }
    return rows;
}
export function archiveHistoryNeedsReview(member) {
    if(member?.status!=='탈회') return false;
    const last=records(member).at(-1),date=memberDate(member.withdrawalDate),year=validYear(withdrawalYear(member));
    return Boolean(last && ((last.year && year && last.year!==year) || (date && last.date && date!==last.date)));
}
export const withdrawalsInYear=(member,year)=>records(member).filter(e=>e.year===validYear(year));
export const archiveYears=members=>[...new Set(members.flatMap(m=>records(m).map(e=>e.year)).filter(Boolean))].sort((a,b)=>b-a);
export const archiveRoster=(members,year,query='')=>members.filter(m=>withdrawalsInYear(m,year).length && (!query || String(m.name||'').includes(query)));
export function collectArchiveMetrics(members,transactions,year,paidIndexes,matchScore) {
    const scope=validYear(year);
    const stats=new Map(members.map(m=>[m,{dues:0,donation:0,paid:Array(12).fill(false),transactions:[],unpaid:{amount:0,months:[]},lastPaid:-1,waived:false,paymentPending:false,ambiguous:false}]));
    stats.unmatchedCount=0;
    if(!scope) return stats;
    for(const t of transactions||[]){
        if(t.type!=='income'||!['월회비','가입비','찬조금'].includes(t.cat)||!memberDate(t.date)) continue;
        const ledgerYear=Number(t.date.slice(0,4)), creditedYear=duesYearOf(t);
        if(ledgerYear!==scope && creditedYear!==scope) continue;
        const key=String(t.memberId||'').trim();
        let candidates=[];
        if(key) candidates=members.filter(m=>String(m.id)===key);
        else {
            const scores=members.map(m=>[m,matchScore(t.desc,m)]).filter(([,score])=>score>=0);
            const max=Math.max(-1,...scores.map(([,score])=>score));
            candidates=scores.filter(([,score])=>score===max).map(([m])=>m);
        }
        if(candidates.length!==1){stats.unmatchedCount++;for(const m of candidates)stats.get(m).ambiguous=true;continue;}
        const amount=Number(t.amt||0);
        if(!Number.isFinite(amount)) continue;
        const row=stats.get(candidates[0]);
        if(ledgerYear===scope){if(t.cat==='찬조금')row.donation+=amount;else row.dues+=amount;}
        if(creditedYear===scope)for(const index of paidIndexes(t))if(Number.isInteger(index)&&index>=0&&index<12)row.paid[index]=true;
        if(t.cat==='월회비' && !creditedYear) row.ambiguous=true;
        row.transactions.push({date:t.date,cat:t.cat,amt:amount,desc:String(t.desc||''),creditedYear,countedInLedger:ledgerYear===scope});
    }
    for(const row of stats.values()){
        row.lastPaid=row.paid.lastIndexOf(true);
        row.transactions.sort((a,b)=>a.date.localeCompare(b.date));
    }
    return stats;
}
