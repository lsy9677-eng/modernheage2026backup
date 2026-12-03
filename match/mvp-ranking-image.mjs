// Public notice: export only the rank, display name, and point total from the season list.
const WIDTH = 900;
const TOP = 216;
const ROW = 53;
const BOTTOM = 30;
const MAX_HEIGHT = 7600;
const fontFamily = 'Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

export function getMvpRankingNoticeRows(entries) {
    return entries.map(({ name, total }, index) => ({
        rank: index + 1,
        name: String(name),
        points: String(total)
    }));
}

export function drawMvpRankingNotice(canvas, year, entries) {
    const rows = getMvpRankingNoticeRows(entries);
    if (!rows.length || !/^\d{4}$/.test(String(year))) throw new Error('Missing season ranking');
    const logicalHeight = TOP + rows.length * ROW + BOTTOM;
    const scale = Math.min(1, MAX_HEIGHT / logicalHeight);
    canvas.width = Math.floor(WIDTH * scale);
    canvas.height = Math.floor(logicalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.scale(canvas.width / WIDTH, canvas.height / logicalHeight);

    const fill = (color, x, y, w, h) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
    };
    const label = (value, x, y, { color = '#172e52', size = 28, bold = 650, align = 'left', maxWidth } = {}) => {
        ctx.font = `${bold} ${size}px ${fontFamily}`;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        if (maxWidth === undefined) ctx.fillText(value, x, y);
        else ctx.fillText(value, x, y, maxWidth);
    };

    fill('#f2f6fc', 0, 0, WIDTH, logicalHeight);
    fill('#172e52', 0, 0, WIDTH, 153);
    fill('#40baa8', 0, 0, WIDTH, 7);
    label('모던테니스클럽 월례대회', 45, 53, { color: '#b7e9de', size: 26 });
    label(`${year} 시즌 MVP 랭킹`, 45, 107, { color: '#ffffff', size: 43, bold: 750 });

    fill('#e2eaf7', 32, 171, WIDTH - 64, TOP - 171);
    label('순위', 113, 194, { align: 'center', size: 24 });
    label('이름', 206, 194, { size: 24 });
    label('점수', 813, 194, { align: 'right', size: 24 });

    rows.forEach(({ rank, name, points }, index) => {
        const y = TOP + index * ROW;
        const topColors = ['#fff4d8', '#eaf2ff', '#fff0e7'];
        fill(topColors[index] || (index % 2 ? '#f8fbff' : '#ffffff'), 32, y, WIDTH - 64, ROW - 1);
        label(`${rank}위`, 113, y + ROW / 2, { align: 'center', bold: index < 3 ? 750 : 600 });
        label(name, 206, y + ROW / 2, { maxWidth: 450, bold: index < 3 ? 750 : 600 });
        label(`${points}점`, 813, y + ROW / 2, { align: 'right', color: '#114f8d', bold: 750 });
    });
    return `모던테니스_${year}_MVP_순위.png`;
}

export function bindMvpRankingNotice(dialog) {
    const preview = dialog.querySelector('[data-mvp-image-preview]');
    const download = dialog.querySelector('[data-mvp-image-download]');
    const share = dialog.querySelector('[data-mvp-image-share]');
    const status = dialog.querySelector('[data-mvp-image-status]');
    let imageUrl = null;
    let shareData = null;

    const clear = () => {
        if (imageUrl) URL.revokeObjectURL(imageUrl);
        imageUrl = null;
        shareData = null;
        preview.removeAttribute('src');
        download.removeAttribute('href');
        share.hidden = true;
        status.textContent = '';
    };
    dialog.addEventListener('close', clear);
    share.addEventListener('click', async () => {
        if (!shareData) return;
        try {
            await navigator.share(shareData);
        } catch (error) {
            if (error.name !== 'AbortError') status.textContent = '공유할 수 없습니다. PNG 다운로드를 이용해 주세요.';
        }
    });

    return async (year, entries) => {
        clear();
        const canvas = document.createElement('canvas');
        const fileName = drawMvpRankingNotice(canvas, year, entries);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('PNG generation failed');
        imageUrl = URL.createObjectURL(blob);
        preview.src = imageUrl;
        preview.alt = `${year} 시즌 MVP 순위와 점수`;
        download.href = imageUrl;
        download.download = fileName;
        if (typeof File === 'function' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
            try {
                const data = { files: [new File([blob], fileName, { type: blob.type })] };
                if (navigator.canShare(data)) {
                    shareData = data;
                    share.hidden = false;
                }
            } catch (_) { /* The download and preview are still available. */ }
        }
        dialog.showModal();
    };
}
