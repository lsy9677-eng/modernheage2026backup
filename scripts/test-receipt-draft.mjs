import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReceiptText as parse} from '../receipt-draft.mjs';
const cats = ['식대', '간식', '볼구입', '코트비', '비품', '기타지출'];
test('final payment beats subtotal, discount and shipping; order deadline is not the transaction date', () => {
    assert.deepEqual(parse('배송정보\n[삼양] 맵탱 비빔면 김치맛 134g × 32개 (업체별도 무료배송)\n상품 합계 금액 128,000원\n상품 할인 108,200원\n배송비 0원\n송금일자: 2026.12.08 까지\n총 결제 금액\n19,800원', cats), {
        amount:19800, date:'', desc:'[삼양] 맵탱 비빔면 김치맛 134g × 32개', category:'간식'
    });
});
test('labeled shop and item, normalized date and paid amount', () => {
    assert.deepEqual(parse('가맹점명: 테스트식당\n품목: 점심 식사\n거래일시 2026/1/3 11:35\n결제 금액 ₩32,000', cats), {
        amount:32000, date:'2026-01-03', desc:'테스트식당 / 점심 식사', category:'식대'
    });
});
test('no guessing from discounts, prices, malformed or conflicting totals', () => {
    for (const text of ['할인 100원\n상품 합계 금액 30,000원', '총결제금액 1,00원\n합계 30,000원', '결제금액 500원\n결제금액 700원', '결제 수단\n합계 0원', '거래 취소\n승인금액 32,000원']) {
        assert.equal(parse(text, cats).amount, null);
    }
});
test('unknown category and dates stay unset; personal data is not suggested', () => {
    assert.deepEqual(parse('상호 010-1234-5678\n거래일자: 2026-02-31\n결제금액 8,800원', cats), {amount:8800,date:'',desc:'',category:''});
    assert.equal(parse('품목: 커피 및 종이컵', cats).category, '');
});
test('missing total, zero, and unsupported negative amount', () => {
    for (const total of ['합계 0원', '합계 -100원', '합계', '']) assert.equal(parse(total).amount, null);
});