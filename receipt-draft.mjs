// Receipt text is untrusted; extract only editable suggestions.
function positiveWon(text) {
    const value = text.replace(/\s/g, '');
    const match = value.match(/^(?:₩|￦|KRW)?([0-9]+(?:,[0-9]{3})*)원?$/i);
    if (!match || (match[1].includes(',') && !/^\d{1,3}(,\d{3})+$/.test(match[1]))) return null;
    const amount = Number(match[1].replace(/,/g, ''));
    return Number.isSafeInteger(amount) && amount > 0 && amount <= 999999999 ? amount : null;
}

function receiptAmount(lines) {
    const priorities = [
        /^(?:총결제(?:금액|액)?|실결제(?:금액|액)?|최종결제(?:금액|액)?|실지불(?:금액|액)?)/i,
        /^(?:카드결제금액|결제금액|결제액|결제합계|승인금액|받을금액|TOTAL)/i,
        /^(?:총합계|합계금액|총금액|합계)/i
    ];
    for (const label of priorities) {
        const candidates = [];
        for (let i = 0; i < lines.length; i++) {
            const flat = lines[i].replace(/\s/g, '');
            const match = flat.match(label);
            if (!match) continue;
            const rest = flat.slice(match[0].length).replace(/^[:：=]+/, '');
            if (/^(?:취소|환불|예정|할인|수단|일시|일자|날짜|내역|정보)/.test(rest)) continue;
            const value = positiveWon(rest || lines[i + 1] || '');
            candidates.push(value);
        }
        if (candidates.length) return !candidates.includes(null) && new Set(candidates).size === 1 ? candidates[0] : null;
    }
    return null;
}

function receiptDate(lines) {
    const values = new Set();
    for (const line of lines) {
        if (!/(?:결제|승인|거래|구매|주문)\s*(?:일시|날짜|일자|일)(?![가-힣])/.test(line)) continue;
        const m = line.match(/\b(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})(?!\d)/);
        if (!m) continue;
        const iso = [m[1], m[2].padStart(2, '0'), m[3].padStart(2, '0')].join('-');
        const actual = new Date(iso + 'T00:00:00Z');
        if (Number.isFinite(+actual) && actual.toISOString().slice(0, 10) === iso) values.add(iso);
    }
    return values.size === 1 ? [...values][0] : '';
}

function receiptDescription(lines) {
    const valid = s => s && !/[<>]/.test(s) && /[가-힣A-Za-z]{2}/.test(s) &&
        !/[\d*]{2,}[\s-]*[\d*]{2,}[\s-]*[\d*]{3,}|@|주소|연락처|전화|휴대폰|사업자|카드번호|승인번호|계좌|배송|주문자|받는사람/.test(s);
    const labeled = /^(?:상호(?:명)?|가맹점(?:명)?|매장명|판매처|품목(?:명)?|상품명)\s*[:：]?\s*(.*)$/;
    const fields = [];
    for (let i = 0; i < lines.length; i++) {
        const match = lines[i].match(labeled);
        if (!match) continue;
        const value = (match[1] || lines[i+1] || '').replace(/\s+(?:수량|단가|금액|[₩￦]?\d[\d,]*원).*$/, '').trim();
        if (valid(value) && !labeled.test(value) && !fields.includes(value)) fields.push(value);
    }
    if (fields.length) return fields.slice(0, 2).join(' / ').slice(0, 90);
    for (const line of lines) {
        if (!/^\[[가-힣A-Za-z0-9 ]{2,20}\]\s*\S/.test(line)) continue;
        const candidate = line.replace(/\s*[(（].*?(?:배송|택배).*$/, '').trim();
        if (valid(candidate)) return candidate.slice(0, 90);
    }
    return '';
}

function receiptCategory(desc, categories) {
    const groups = [
        ['볼구입', /테니스\s*(?:공|볼)|윌슨\s*(?:챔피언십|볼)|던롭\s*포트/],
        ['코트비', /코트\s*(?:비|대관|사용)|테니스장\s*(?:대관|사용)/],
        ['식대', /식당|음식점|식사|갈비|삼겹살|국밥|횟집|치킨/],
        ['간식', /비빔면|라면|생수|커피|카페|과자|간식|음료/],
        ['비품', /비품|문구|타월|수건|종이컵|명찰|상패|트로피/],
        ['단체전 관련', /단체전/],
        ['월례대회 관련', /월례\s*(?:대회|전)/]
    ];
    const matches = groups.filter(([cat, pattern]) => categories.includes(cat) && pattern.test(desc));
    return matches.length === 1 ? matches[0][0] : '';
}

export function parseReceiptText(text, categories = []) {
    const lines = String(text || '').slice(0, 16000).normalize('NFKC').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const desc = receiptDescription(lines);
    return {
        amount: lines.some(line => /(?:결제|카드|거래)\s*(?:취소|환불)|(?:취소|환불)\s*(?:영수증|완료)/.test(line)) ? null : receiptAmount(lines),
        date: receiptDate(lines),
        desc,
        category: receiptCategory(desc, categories)
    };
}
