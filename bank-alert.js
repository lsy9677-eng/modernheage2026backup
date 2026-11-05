export const MODERN_BANK_ACCOUNT_SUFFIX = '7917';

function clean(value) {
    return String(value || '').replace(/\u00a0/g, ' ').trim();
}

export function parseKakaoBankDepositAlert({ title = '', text = '', receivedAt = new Date(), accountSuffix = MODERN_BANK_ACCOUNT_SUFFIX } = {}) {
    const normalizedTitle = clean(title);
    const normalizedText = clean(text).replace(/\r\n?/g, '\n');
    const combined = `${normalizedTitle}\n${normalizedText}`.trim();
    if (!combined.includes('카카오뱅크')) return { ok: false, reason: '카카오뱅크 알림이 아닙니다.' };

    const amountMatch = combined.match(/입금\s*([0-9][0-9,]*)\s*원/);
    if (!amountMatch) return { ok: false, reason: '입금 금액을 찾지 못했습니다.' };

    const accountMatch = combined.match(/(?:입출금통장|통장|계좌)[^\n()]*\((\d{4})\)/);
    if (!accountMatch) return { ok: false, reason: '입금 계좌 끝자리를 찾지 못했습니다.' };
    if (accountMatch[1] !== String(accountSuffix)) {
        return { ok: false, reason: `모던 계좌(${accountSuffix}) 입금이 아닙니다.`, ignored: true, accountSuffix: accountMatch[1] };
    }

    const senderMatch = combined.match(/(?:^|\n)\s*([^\n]+?)\s*(?:→|->)\s*(?:입출금통장|통장|계좌)/);
    const sender = clean(senderMatch?.[1]);
    if (!sender) return { ok: false, reason: '입금자 이름을 찾지 못했습니다.' };

    const amount = Number(amountMatch[1].replace(/,/g, ''));
    if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: '입금 금액이 올바르지 않습니다.' };

    const dateValue = receivedAt instanceof Date ? receivedAt : new Date(receivedAt);
    const validDate = Number.isNaN(dateValue.getTime()) ? new Date() : dateValue;
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(validDate);
    const part = Object.fromEntries(parts.map(item => [item.type, item.value]));

    return {
        ok: true,
        sender,
        amount,
        accountSuffix: accountMatch[1],
        date: `${part.year}-${part.month}-${part.day}`,
        title: normalizedTitle,
        text: normalizedText
    };
}

export function readBankAlertFromLocation(locationLike = globalThis.location) {
    const search = new URLSearchParams(locationLike?.search || '');
    const hashText = String(locationLike?.hash || '');
    const hashQuery = hashText.startsWith('#bank-alert?') ? hashText.slice('#bank-alert?'.length) : '';
    const hash = new URLSearchParams(hashQuery);
    const get = key => hash.get(key) || search.get(key) || '';
    const enabled = hashText.startsWith('#bank-alert') || search.has('bankAlert') || search.has('bankText');
    if (!enabled) return null;
    return {
        title: get('title') || get('bankTitle') || '카카오뱅크',
        text: get('text') || get('bankText') || get('bankAlert'),
        receivedAt: get('date') || get('bankDate') || new Date()
    };
}

