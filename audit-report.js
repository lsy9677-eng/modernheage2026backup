function auditTransactionKey(t) {
    return JSON.stringify([String(t.id ?? ''), t.date, t.type, t.cat, t.amt]);
}

// Use the same fields as the signed report. Memo and receipt edits do not affect it.
export function auditChangeYears(before, after) {
    if (before && after && auditTransactionKey(before) === auditTransactionKey(after)) return [];
    return [...new Set([before, after].map(row => typeof row?.date === 'string' ? row.date.slice(0, 4) : '')
        .filter(year => /^\d{4}$/.test(year)))].sort();
}

export function hasStoredAuditApproval(approvals) {
    return Object.values(approvals || {}).some(item => isValidApproval(item) && /^[a-f0-9]{64}$/.test(item.reportHash || ''));
}

function isValidApproval(item) {
    return item?.checked === true && typeof item.name === 'string' &&
        typeof item.signedAt === 'number' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(item.sig || '');
}

// The approval fingerprint covers the transaction data used to render the selected report.
export function auditReportInput(year, transactions) {
    const validYear = /^\d{4}$/.test(String(year));
    const rows = validYear ? transactions.filter(t => typeof t?.date === 'string' && t.date.startsWith(year)) : [];
    return JSON.stringify([String(year), rows.map(auditTransactionKey).sort()]);
}

export async function hashAuditReport(input) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function selectAuditApproval(approvals, hash, uid) {
    const entries = Object.entries(approvals || {}).filter(([, item]) =>
        isValidApproval(item) && item.reportHash === hash
    );
    return (entries.find(([id]) => id === uid) || entries.sort((a, b) => b[1].signedAt - a[1].signedAt)[0])?.[1] || null;
}

export function auditSignaturePoint(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: ((event.clientX - rect.left) / (rect.width || canvas.width)) * canvas.width,
        y: ((event.clientY - rect.top) / (rect.height || canvas.height)) * canvas.height
    };
}
