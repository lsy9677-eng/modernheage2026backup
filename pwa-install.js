(() => {
    'use strict';

    const panel = document.getElementById('accountingInstall');
    const action = document.getElementById('accountingInstallAction');
    const dismiss = document.getElementById('accountingInstallDismiss');
    const help = document.getElementById('accountingInstallHelp');
    if (!panel || !action || !dismiss || !help) return;

    const ua = navigator.userAgent || '';
    const appleMobile = /iPhone|iPad|iPod/i.test(ua)
        || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua) || navigator.userAgentData?.platform === 'Android';
    if (!appleMobile && !android) return;

    const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|\bwv\b/i.test(ua);
    const appMode = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)');
    // An android-app referrer can be KakaoTalk handing a link to Chrome, not an installed app.
    const hasLaunchedAsApp = () => appMode.matches || navigator.standalone === true;
    const fromBankAlert = () => {
        const query = new URLSearchParams(window.location.search);
        return window.location.hash.startsWith('#bank-alert') || query.has('bankAlert') || query.has('bankText');
    };
    const dismissKey = 'modernAccountingInstallDismissedAt';
    const cooldown = 7 * 24 * 60 * 60 * 1000;
    let deferredPrompt = null;
    let snoozed = false;
    let installedHere = false;
    let prompting = false;

    function canOffer() {
        if (snoozed || installedHere || hasLaunchedAsApp() || fromBankAlert()) return false;
        try {
            const dismissedAt = Number(window.localStorage.getItem(dismissKey) || 0);
            if (dismissedAt && Date.now() - dismissedAt < cooldown) return false;
        } catch { /* In a browser with restricted storage the panel can still be dismissed for this page. */ }
        return true;
    }

    function closeForNow() {
        snoozed = true;
        deferredPrompt = null;
        panel.hidden = true;
        try { window.localStorage.setItem(dismissKey, String(Date.now())); } catch { /* Storage is optional. */ }
    }

    function showOffer(native) {
        if (!canOffer() || prompting) return;
        action.disabled = false;
        action.textContent = native ? '앱 설치' : '설치 방법';
        help.hidden = true;
        panel.hidden = false;
    }

    function showInstructions() {
        if (!canOffer()) return;
        const safari = /Safari\//i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua) && !inApp;
        help.textContent = appleMobile
            ? (safari ? 'Safari에서 공유 → 홈 화면에 추가를 눌러 주세요.'
                : '이 링크를 Safari에서 열고 공유 → 홈 화면에 추가를 눌러 주세요.')
            : (inApp ? '앱 내 브라우저 메뉴에서 Chrome으로 열어 주세요. Chrome에서 설치창이 안 뜨면 오른쪽 위 ⋮ → 홈 화면에 추가 → 설치를 눌러 주세요.'
                : '브라우저 메뉴(⋮) → 홈 화면에 추가 → 설치를 눌러 주세요. 메뉴에 앱 설치가 바로 보이면 그 항목을 선택하세요.');
        action.textContent = '설치 방법';
        help.hidden = false;
        panel.hidden = false;
    }

    if (android) window.addEventListener('beforeinstallprompt', event => {
        if (typeof event.prompt !== 'function') return;
        event.preventDefault(); // Always suppress the default infobar, including during dismissal cooldown.
        if (!canOffer() || prompting) return;
        deferredPrompt = event;
        showOffer(true);
    });

    action.addEventListener('click', async () => {
        if (!canOffer() || prompting) return;
        const promptEvent = deferredPrompt;
        if (!promptEvent) {
            showInstructions();
            return;
        }
        deferredPrompt = null; // Chromium's install event may only be used once.
        prompting = true;
        action.disabled = true;
        try {
            const result = await promptEvent.prompt(); // Must run in the actual button click handler.
            const choice = result?.outcome ? result : await promptEvent.userChoice;
            if (choice?.outcome === 'accepted') {
                installedHere = true;
                panel.hidden = true;
            } else {
                closeForNow();
            }
        } catch {
            showInstructions();
        } finally {
            prompting = false;
            action.disabled = false;
        }
    });
    dismiss.addEventListener('click', closeForNow);
    panel.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeForNow();
    });
    window.addEventListener('appinstalled', () => {
        installedHere = true;
        deferredPrompt = null;
        panel.hidden = true;
    });
    appMode.addEventListener?.('change', () => {
        if (hasLaunchedAsApp()) panel.hidden = true;
    });
    window.addEventListener('hashchange', () => {
        if (fromBankAlert()) panel.hidden = true;
    });

    // Keep a manual path visible on first arrival, including a handoff from KakaoTalk.
    // An Android browser can upgrade the button when its native prompt becomes available.
    showOffer(false);
})();
