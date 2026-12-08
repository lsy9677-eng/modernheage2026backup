// Keep display order and running balance order exact inverses of each other.
export function compareLedgerNewestFirst(a, b) {
    const byDate = String(b.date || '').localeCompare(String(a.date || ''));
    return byDate || (Number(b.id) - Number(a.id)) || 0;
}

export function buildLedgerBalances(transactions) {
    const rows = [...transactions].sort(compareLedgerNewestFirst).reverse();
    const balances = new Map();
    let total = 0;
    for (const row of rows) {
        const amount = typeof row.amt === 'number' || (typeof row.amt === 'string' && row.amt.trim())
            ? Number(row.amt) : NaN;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row.date)) ||
            !['income', 'expense'].includes(row.type) || !Number.isSafeInteger(amount)) return null;
        total += row.type === 'income' ? amount : -amount;
        if (!Number.isSafeInteger(total)) return null;
        balances.set(row, total);
    }
    return balances;
}
