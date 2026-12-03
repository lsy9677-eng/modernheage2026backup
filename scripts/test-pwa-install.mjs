import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const installSource = readFileSync(new URL('../pwa-install.js', import.meta.url), 'utf8');
const chrome = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1';

function demo({ ua = chrome, appMode = false, standalone = false, referrer = '', search = '', hash = '', storage = new Map() } = {}) {
    class Control extends EventTarget {
        hidden = true;
        disabled = false;
        textContent = '';
        setAttribute() {}
        click() { this.dispatchEvent(new Event('click')); }
    }
    const panel = new Control();
    const action = new Control();
    const dismiss = new Control();
    const help = new Control();
    const nodes = {
        accountingInstall: panel,
        accountingInstallAction: action,
        accountingInstallDismiss: dismiss,
        accountingInstallHelp: help,
    };
    const document = { getElementById: key => nodes[key], referrer };
    const navigator = { userAgent: ua, standalone };
    const window = new EventTarget();
    window.location = { search, hash };
    window.matchMedia = () => ({ matches: appMode });
    window.localStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
    runInNewContext(installSource, { document, navigator, window, URLSearchParams });
    const offer = (outcome = 'accepted', fail = false) => {
        let shown = 0;
        const event = new Event('beforeinstallprompt', { cancelable: true });
        event.prompt = async () => {
            shown++;
            if (fail) throw new Error('Not eligible');
            return { outcome };
        };
        window.dispatchEvent(event);
        return { event, calls: () => shown };
    };
    return { panel, action, dismiss, help, window, offer, storage };
}

test('Android에서는 설치 가능한 경우만 표시하고 실제 버튼 터치로 설치 확인을 연다', async () => {
    const d = demo();
    assert.equal(d.panel.hidden, true);
    const offered = d.offer();
    assert.equal(offered.event.defaultPrevented, true);
    assert.equal(d.panel.hidden, false);
    assert.equal(d.action.textContent, '앱 설치');
    assert.equal(offered.calls(), 0);
    d.action.click();
    assert.equal(offered.calls(), 1);
    await new Promise(setImmediate);
    assert.equal(d.panel.hidden, true);
});

test('설치된 앱을 실행하거나 은행 알림으로 열었을 때는 팝업이 나타나지 않는다', () => {
    for (const flags of [
        { appMode: true }, { standalone: true }, { referrer: 'android-app://dev.example' },
        { hash: '#bank-alert?test=1' }, { search: '?bankText=test' },
    ]) {
        const d = demo(flags);
        assert.equal(d.offer().event.defaultPrevented, true);
        assert.equal(d.panel.hidden, true);
    }
});

test('나중에 버튼을 누르면 다시 방문해도 바로 뜨지 않는다', () => {
    const d = demo();
    d.offer();
    d.dismiss.click();
    assert.equal(d.panel.hidden, true);
    const second = demo({ storage: d.storage });
    second.offer();
    assert.equal(second.panel.hidden, true);
});

test('iPhone Safari와 Android 앱 내 브라우저는 설치 방법을 안내한다', () => {
    const ios = demo({ ua: safari });
    assert.equal(ios.action.textContent, '설치 방법');
    ios.action.click();
    assert.match(ios.help.textContent, /Safari에서 공유 → 홈 화면에 추가/);
    assert.equal(ios.help.hidden, false);
    const embedded = demo({ ua: chrome + ' Instagram' });
    assert.equal(embedded.action.textContent, '설치 방법');
    embedded.action.click();
    assert.match(embedded.help.textContent, /Chrome으로 열어/);
});

test('설치 완료 이벤트는 안내를 제거한다', () => {
    const d = demo();
    d.offer();
    assert.equal(d.panel.hidden, false);
    d.window.dispatchEvent(new Event('appinstalled'));
    assert.equal(d.panel.hidden, true);
    d.offer();
    assert.equal(d.panel.hidden, true);
});

test('네이티브 설치 확인 화면을 열지 못하면 직접 설치 방법을 보여준다', async () => {
    const d = demo();
    d.offer('dismissed', true);
    d.action.click();
    await new Promise(setImmediate);
    assert.match(d.help.textContent, /브라우저 메뉴/);
    assert.equal(d.help.hidden, false);
    assert.equal(d.action.disabled, false);
});

test('브라우저 확인 창에서 거절해도 같은 페이지에서 바로 다시 열지 않는다', async () => {
    const d = demo();
    d.offer('dismissed');
    d.action.click();
    await new Promise(setImmediate);
    assert.equal(d.panel.hidden, true);
    assert.equal(d.offer().event.defaultPrevented, true);
});

test('데스크톱에서는 이 모바일 팝업을 띄우지 않는다', () => {
    const d = demo({ ua: 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0' });
    assert.equal(d.offer().event.defaultPrevented, false);
    assert.equal(d.panel.hidden, true);
});

test('카카오톡에서 설치 안내를 누르면 브라우저 설치창 대신 기기별 안내가 바로 펼쳐진다', () => {
    for (const [ua, instructions] of [
        [chrome, /Chrome.*홈 화면에 추가 → 설치/],
        [safari, /Safari.*공유 → 홈 화면에 추가/],
    ]) {
        const d = demo({ ua: ua + ' KAKAOTALK' });
        assert.equal(d.panel.hidden, false);
        assert.equal(d.action.textContent, '설치 안내');
        const offered = d.offer();
        assert.equal(offered.event.defaultPrevented, true);
        d.action.click();
        assert.equal(offered.calls(), 0);
        assert.equal(d.help.hidden, false);
        assert.match(d.help.textContent, instructions);
        assert.equal(d.action.textContent, '안내 접기');
        d.action.click();
        assert.equal(d.help.hidden, true);
    }
});

test('카카오톡에서 나중에를 누르면 그 화면만 닫고 링크를 다시 열면 안내가 나온다', () => {
    const storage = new Map([['modernAccountingInstallDismissedAt', String(Date.now())]]);
    const flags = { ua: chrome + ' KAKAOTALK', storage };
    const first = demo(flags);
    assert.equal(first.panel.hidden, false);
    first.dismiss.click();
    assert.equal(first.panel.hidden, true);
    assert.equal(demo(flags).panel.hidden, false);
    assert.equal(demo({ ...flags, hash: '#bank-alert' }).panel.hidden, true);
    assert.equal(demo({ ...flags, appMode: true }).panel.hidden, true);
});
