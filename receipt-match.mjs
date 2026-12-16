export const receiptMatchKey = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,'');
const id = row => String(row?.id ?? '');
const validId = row => /^\d+$/.test(id(row));
const onDate = row => /^\d{4}-\d{2}-\d{2}$/.test(String(row?.date || ''));
const category = r => receiptMatchKey(r.transactionCategory || r.category || r.cat);
const dateMatches = (t,r) => {
    if (t.date !== r.date) return false;
    const cat = category(r);
    if (cat) return cat === receiptMatchKey(t.cat);
    const title = receiptMatchKey(r.desc);
    return !!title && (title === receiptMatchKey(t.desc) || title === receiptMatchKey(t.cat));
};
const candidateAmountOK = (t,r) => {
    const value = r.transactionAmount || r.amount || r.amt;
    return !value || Number(String(value).replace(/[\s,원]/g,'')) === Number(t.amt);
};

export function planReceiptLinks(transactions,receipts,{month='',isLocked=()=>false}={}) {
    const expenses = transactions.filter(t=>t?.type==='expense'&&validId(t)&&onDate(t));
    const pictures = receipts.filter(r=>r?.img&&validId(r)&&onDate(r));
    const linkedTransactions = new Set(pictures.map(r=>String(r.transactionId||'')).filter(Boolean));
    const referencedPictures = new Set(transactions.filter(Boolean).map(t=>String(t.receiptId||'')).filter(Boolean));
    const days = new Map();
    for(const t of expenses){ if(!days.has(t.date))days.set(t.date,{expenses:[],pictures:[]}); days.get(t.date).expenses.push(t); }
    for(const r of pictures)days.get(r.date)?.pictures.push(r);
    const matches = [];
    let skipped=0, locked=0;
    for (const [date,day] of days) {
        if(month&&!date.startsWith(month+'-'))continue;
        for (const t of day.expenses) {
            if (t.receiptOmitted===true || t.receiptId || linkedTransactions.has(id(t))) continue;
            const candidates = day.pictures.filter(r=>dateMatches(t,r));
            const uniqueCategory = receiptMatchKey(t.cat) && day.expenses.filter(x=>receiptMatchKey(x.cat)===receiptMatchKey(t.cat)).length===1;
            if (!uniqueCategory || candidates.length!==1) { skipped++; continue; }
            const [r]=candidates;
            if (r.transactionId || referencedPictures.has(id(r)) || !candidateAmountOK(t,r) ||
                day.expenses.filter(x=>dateMatches(x,r)).length!==1 || !(Number(t.amt)>0)) { skipped++; continue; }
            if(isLocked(date)) {locked++;continue;}
            matches.push({t,r});
        }
    }
    return {matches,skipped,locked};
}
