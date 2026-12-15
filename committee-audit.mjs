export const MAX_SHEETS = 3;
export const MAX_IMAGE_LENGTH = 750000;
export const isSheet = value => typeof value === 'string' && value.length <= MAX_IMAGE_LENGTH &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value);
export function selectCommitteeRecord(records, signedAudit) {
    if (!signedAudit) return null;
    return Object.values(records || {}).filter(r => r?.auditUid === signedAudit.uid && r.auditSignedAt === signedAudit.signedAt)
        .sort((a,b) => b.recordedAt - a.recordedAt)[0] || null;
}
export function approvalFields({date, yes, no, abstain, memo}, today) {
    const parsed = new Date(String(date) + 'T00:00:00Z');
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+parsed) || parsed.toISOString().slice(0,10) !== date || date > today)
        throw new Error('실제 운영위 의결일을 입력해 주세요.');
    const votes = [yes,no,abstain].map(v => /^\d{1,3}$/.test(v) ? Number(v) : -1);
    if (votes.some(v => v < 0) || !votes[0] || votes.reduce((a,b)=>a+b,0)>999)
        throw new Error('찬성·반대·기권 인원을 모두 입력해 주세요.');
    return {date, yes:votes[0], no:votes[1], abstain:votes[2], memo:String(memo || '').trim().slice(0,500)};
}
export async function prepareCommitteePhoto(file) {
    if (!file?.size || file.size > 25 * 1024 * 1024)
        throw new Error('25MB 이하의 JPG·PNG·WebP 사진을 선택해 주세요.');
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        try { await img.decode(); } catch { throw new Error('사진을 열 수 없습니다. JPG·PNG·WebP 파일로 다시 선택해 주세요.'); }
        const largest = Math.max(img.naturalWidth, img.naturalHeight);
        if (!largest || largest > 20000 || img.naturalWidth * img.naturalHeight > 55_000_000)
            throw new Error('해상도가 너무 큰 사진입니다. 줄여서 다시 선택해 주세요.');
        const canvas = document.createElement('canvas');
        for (const [limit, quality] of [[2100,.87],[1900,.82],[1700,.78],[1450,.74]]) {
            const ratio = Math.min(1, limit / largest);
            canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
            canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
            ctx.drawImage(img,0,0,canvas.width,canvas.height);
            const data = canvas.toDataURL('image/jpeg', quality);
            if (isSheet(data)) return data;
        }
        throw new Error('사진을 줄이지 못했습니다. 다른 사진을 선택해 주세요.');
    } finally { URL.revokeObjectURL(url); }
}
