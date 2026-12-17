/* 영수증 사진 등록: 필요할 때만 펼치는 입력 양식. */
(function modernUiPolish(){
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

  function apply(){ setupReceipts(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply, { once: true });
  else apply();
  window.addEventListener('load', apply, { once: true });
  window.__modernUiPolishApply = apply;
})();
