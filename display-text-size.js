(() => {
    'use strict';
    const levels = new Set(['normal', 'large', 'largest']);
    const prefix = 'modern-accounting:display-text-size:';
    const root = document.documentElement;
    const trigger = document.getElementById('btnTextSize');
    const dialog = document.getElementById('textSizeDialog');
    const status = document.getElementById('textSizeStatus');
    const options = [...dialog.querySelectorAll('[data-size]')];
    const unsaved = new Map();
    let key = prefix + 'visitor';
    function apply(level) {
        if (!levels.has(level)) level = 'normal';
        if (level === 'normal') delete root.dataset.textSize;
        else root.dataset.textSize = level;
        for (const option of options) option.setAttribute('aria-pressed', String(option.dataset.size === level));
        return level;
    }
    function report(saved) {
        status.textContent = saved ? '이 기기에서 자동으로 기억합니다.' : '이 기기에서 저장할 수 없어 앱을 열어 둔 동안만 적용됩니다.';
    }
    function restore() {
        let stored, readable = true;
        try { stored = localStorage.getItem(key); } catch { readable = false; }
        apply(unsaved.get(key) ?? stored);
        report(readable && !unsaved.has(key));
    }
    document.addEventListener('modern:display-account', event => {
        key = typeof event.detail === 'string' && event.detail ? prefix + 'account:' + event.detail : prefix + 'visitor';
        restore();
    });
    for (const option of options) option.addEventListener('click', () => {
        const level = apply(option.dataset.size);
        try { localStorage.setItem(key, level); unsaved.delete(key); report(true); }
        catch { unsaved.set(key, level); report(false); }
    });
    window.addEventListener('storage', event => { if (event.key === key || event.key === null) restore(); });
    trigger.addEventListener('click', () => {
        if (!dialog.open) dialog.showModal();
        root.classList.add('text-size-dialog-open');
    });
    dialog.addEventListener('close', () => root.classList.remove('text-size-dialog-open'));
    restore();
    trigger.hidden = false;
})();
