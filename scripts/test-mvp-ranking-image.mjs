import assert from 'node:assert/strict';
import test from 'node:test';
import { bindMvpRankingNotice, drawMvpRankingNotice, getMvpRankingNoticeRows } from '../match/mvp-ranking-image.mjs';

const entries = [
    { name: '김가상', total: 115, status: '휴회', phone: 'SENSITIVE', logs: [{ reason: 'PRIVATE REASON' }] },
    { name: '이가상', total: 115, attendance: 40 },
    { name: '박가상', total: 0 },
    { name: '최가상', total: -3 }
];

const mockCanvas = () => {
    const labels = [];
    return {
        labels,
        canvas: { getContext: () => ({ scale() {}, fillRect() {}, fillText: text => labels.push(text) }) }
    };
};

test('uses the same list order and rank even when scores tie; strips details', () => {
    assert.deepEqual(getMvpRankingNoticeRows(entries), [
        { rank: 1, name: '김가상', points: '115' },
        { rank: 2, name: '이가상', points: '115' },
        { rank: 3, name: '박가상', points: '0' },
        { rank: 4, name: '최가상', points: '-3' }
    ]);
});

test('notice canvas renders selected season and only rank/name/points rows', () => {
    const { canvas, labels } = mockCanvas();
    assert.equal(drawMvpRankingNotice(canvas, '2025', entries), '모던테니스_2025_MVP_순위.png');
    assert.deepEqual(labels, [
        '모던테니스클럽 월례대회', '2025 시즌 MVP 랭킹', '순위', '이름', '점수',
        '1위', '김가상', '115점', '2위', '이가상', '115점', '3위', '박가상', '0점', '4위', '최가상', '-3점'
    ]);
    assert.equal(canvas.width, 900);
    assert.ok(canvas.height > 400);
});

test('exports every row and limits canvas size on mobile for long lists', () => {
    const { canvas, labels } = mockCanvas();
    const longList = Array.from({ length: 210 }, (_, i) => ({ name: `가상${i + 1}`, total: 210 - i }));
    drawMvpRankingNotice(canvas, '2026', longList);
    assert.ok(canvas.height <= 7600);
    assert.deepEqual(labels.slice(-3), ['210위', '가상210', '1점']);
});

test('empty seasons and invalid year do not generate an image', () => {
    const { canvas } = mockCanvas();
    assert.throws(() => drawMvpRankingNotice(canvas, '2026', []));
    assert.throws(() => drawMvpRankingNotice(canvas, '<2026>', entries));
});

test('PNG preview exposes a real download and clears it when closed', async () => {
    const node = () => ({
        removeAttribute(key) { delete this[key]; },
        addEventListener() {}
    });
    const preview = node();
    const download = node();
    const share = node();
    const status = node();
    const selectors = {
        '[data-mvp-image-preview]': preview,
        '[data-mvp-image-download]': download,
        '[data-mvp-image-share]': share,
        '[data-mvp-image-status]': status
    };
    const callbacks = {};
    const dialog = {
        querySelector: (selector) => selectors[selector],
        addEventListener: (type, cb) => { callbacks[type] = cb; },
        showModal() { this.open = true; }
    };
    const { canvas } = mockCanvas();
    canvas.toBlob = (cb, type) => cb(new Blob(['fixture'], { type }));
    const originalDocument = globalThis.document;
    globalThis.document = { createElement: () => canvas };
    try {
        const open = bindMvpRankingNotice(dialog);
        await open('2025', entries);
        assert.equal(dialog.open, true);
        assert.equal(download.download, '모던테니스_2025_MVP_순위.png');
        assert.equal(preview.src, download.href);
        assert.equal((await (await fetch(download.href)).blob()).type, 'image/png');
        const href = download.href;
        callbacks.close();
        assert.equal(download.href, undefined);
        assert.equal(preview.src, undefined);
        assert.equal(share.hidden, true);
        await assert.rejects(fetch(href));
    } finally {
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
    }
});
