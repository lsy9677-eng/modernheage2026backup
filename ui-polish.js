/* 모던회계 UI polish v1 (2026-12-16) — ui-polish.css 짝꿍
   1) 장부 필터(영수증 상태·월·항목)를 '필터' 버튼 하나로 접고, 현재 선택을 버튼에 요약 표시
   2) 영수증 화면의 등록 양식을 '+ 영수증 등록' 버튼 뒤로 접음
   - 정적 요소에만 버튼을 추가하고 기존 동작(onclick 등)은 그대로 둠
   - 펼침 상태는 이 기기에 저장 */
(function modernUiPolish(){
  const STORE = 'modern-ui-polish-v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { saved = {}; }
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch {} };

  const activeText = sel => [...document.querySelectorAll(sel + ' .active')]
    .map(b => b.textContent.replace(/[🧾✅]/g, '').replace(/\s+\d+$/, '').trim())
    .filter(Boolean);

  function filterSummary(){
    const parts = [];
    const months = activeText('#monthChips');
    const cats = activeText('#catChips');
    const receipt = activeText('#receiptStatusChips');
    parts.push(months.length && !months.includes('전체') ? months.join('·') : '전체 월');
    parts.push(cats.length && !cats.includes('전체') ? cats.join('·') : '전체 항목');
    if (receipt.length && !receipt.includes('전체')) parts.push('영수증 ' + receipt.join('·'));
    return parts.join(' · ');
  }

  function setupFilter(){
    const box = document.querySelector('#page-ledger .filter-container');
    if (!box) return;
    let btn = box.querySelector(':scope > .mp-filter-toggle');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mp-filter-toggle';
      btn.innerHTML = '<span>필터</span><span class="mp-filter-summary"></span>';
      const search = box.querySelector(':scope > .ledger-search-box');
      (search || box.firstElementChild)?.after(btn);
      // 검색 제목은 항상 보이도록
      box.querySelector(':scope > .filter-label')?.classList.add('mp-keep');
      btn.addEventListener('click', () => {
        const open = !box.classList.contains('mp-open');
        box.classList.toggle('mp-open', open);
        btn.setAttribute('aria-expanded', String(open));
        saved.ledgerFilter = open; persist();
      });
      box.addEventListener('click', e => {
        if (e.target.closest('.chip-group')) setTimeout(updateSummary, 0);
      });
      box.classList.add('mp-ready');
    }
    const open = !!saved.ledgerFilter;
    box.classList.toggle('mp-open', open);
    btn.setAttribute('aria-expanded', String(open));
    updateSummary();
  }
  function updateSummary(){
    const s = document.querySelector('#page-ledger .mp-filter-summary');
    if (s) s.textContent = filterSummary();
  }

  function setupReceipts(){
    const card = document.querySelector('#page-receipts > .card.admin-only');
    if (!card || card.querySelector(':scope > .mp-receipt-toggle')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mp-receipt-toggle';
    btn.textContent = '+ 영수증 사진 등록';
    card.prepend(btn);
    card.classList.add('mp-receipt-card');
    btn.addEventListener('click', () => {
      const open = !card.classList.contains('mp-open');
      card.classList.toggle('mp-open', open);
      btn.textContent = open ? '등록 양식 접기' : '+ 영수증 사진 등록';
      btn.setAttribute('aria-expanded', String(open));
    });
  }

  function apply(){ setupFilter(); setupReceipts(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply, { once: true });
  else apply();
  window.addEventListener('load', () => { apply(); setTimeout(updateSummary, 1500); }, { once: true });
  // 앱 함수는 감싸지 않음: 탭 전환·필터 클릭 때만 요약 갱신
  document.addEventListener('click', e => { if (e.target.closest('.nav-item')) setTimeout(updateSummary, 50); });
  window.__modernUiPolishApply = apply;
})();
