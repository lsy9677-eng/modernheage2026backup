import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKakaoBankDepositAlert, readBankAlertFromLocation } from '../bank-alert.js';

const sample = `입금 40,000원\n최현준 → 입출금통장(7917)\n잔액 3,282,888원`;

test('카카오뱅크 7917 입금 알림에서 장부 초안을 추출한다', () => {
    const result = parseKakaoBankDepositAlert({ title: '카카오뱅크', text: sample, receivedAt: '2026-11-05T08:15:00+09:00' });
    assert.deepEqual({ sender: result.sender, amount: result.amount, accountSuffix: result.accountSuffix, date: result.date }, {
        sender: '최현준', amount: 40000, accountSuffix: '7917', date: '2026-11-05'
    });
});

test('MacroDroid가 앱 이름 없이 제목과 본문만 전달해도 인식한다', () => {
    const result = parseKakaoBankDepositAlert({
        title: '입금 1원',
        text: '이상영 → 입출금통장(7917)\n잔액 3,342,889원',
        receivedAt: '2026-11-05T11:19:00+09:00'
    });
    assert.equal(result.ok, true);
    assert.equal(result.sender, '이상영');
    assert.equal(result.amount, 1);
});

test('다른 계좌와 출금 알림은 장부 초안으로 만들지 않는다', () => {
    const other = parseKakaoBankDepositAlert({ title: '카카오뱅크', text: sample.replace('7917', '1234') });
    assert.equal(other.ok, false);
    assert.equal(other.ignored, true);
    assert.equal(parseKakaoBankDepositAlert({ title: '카카오뱅크', text: sample.replace('입금', '출금') }).ok, false);
});

test('URL 조각으로 전달된 알림은 서버 전송 없이 읽는다', () => {
    const alert = readBankAlertFromLocation({ search: '', hash: `#bank-alert?title=${encodeURIComponent('카카오뱅크')}&text=${encodeURIComponent(sample)}` });
    assert.equal(alert.title, '카카오뱅크');
    assert.equal(alert.text, sample);
});
