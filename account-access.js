import {popMonthlyReturn} from './monthly-login.mjs?v=20261215_match_account';
import {directoryRows, directoryCategory, sessionLogin, recommendedAppRole, hasRoleReview, isAccessException} from './account-directory.mjs?v=20261217_private_history';
import {popCommitteeReturn} from './committee-route.mjs?v=20261215_common_sign';
import { createSettingsPage, socialButtonsMarkup } from './settings-view.js?v=20261217_role_exceptions';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import {
    getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
    onAuthStateChanged, sendPasswordResetEmail, sendEmailVerification,
    updatePassword, reauthenticateWithCredential, EmailAuthProvider, signInWithPopup, linkWithPopup, GoogleAuthProvider
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { ref, get, set, onValue, update, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js';
import { OWNER_UID, ACCESS_ROOT, STAFF_ROLES, resolveRole, canManage, canEditLedger, canRequest, getAuditIdentity } from './access-policy.js?v=20261217_ledger_roles';

const STAFF_APP_NAME = 'staff-provisioning';

export function installAccountAccess({ app, auth, db, refreshUI, onManagerReady, onManagerChange, onAuditIdentityChange, onVerifiedMemberChange }) {
    const page = createSettingsPage();
    const el = id => document.getElementById(id);
    if(el('ledgerSocialButtons')) el('ledgerSocialButtons').innerHTML = socialButtonsMarkup('front');
    const googleEnabled = true; // Enabled in the production Firebase project.
    let kakaoEnabled = false, naverEnabled = false;
    let role = 'visitor', request = null, grant = null;
    let generation = 0, subscriptions = [], busy = false, requestReady = false, mode = 'login';
    let autoProof = null;
    let autoActive = false, autoReady = false, stopAutoStatus = null;
    let directoryData={roles:{},requests:{},logins:{},members:{},roster:{}},directoryPhase='idle',directorySequence=0;
    const loginSessions=new Set();

    const autoStatuses = new Set(['남성','여성','부부(남)','부부(여)']);
    const roleLabels = { ledgerEditor: '회계 입력·수정', visitor: '방문자', pending: '승인 전 계정', owner: '관리자 · 개발자', treasurer: '총무', director: '경기이사', auditor: '감사', viewer: '열람 회원' };
    const roleDescriptions = {
        owner: '관리자 계정입니다. 회계와 월례대회를 모두 관리하고, 설정에서 권한 신청을 승인하거나 총무·경기이사·감사 계정을 만들 수 있습니다.',
        treasurer: '총무 권한으로 거래·회원·영수증·일정과 결산을 관리할 수 있습니다. 월례대회는 보기만 할 수 있습니다.',
        ledgerEditor: '장부의 수입·지출을 등록하고 수정할 수 있습니다. 삭제·월 마감·회원 관리·감사 서명은 할 수 없습니다.',
        director: '경기이사 권한으로 월례대회의 매치·등급·회원을 관리할 수 있습니다. 회계는 보기만 할 수 있습니다.',
        auditor: '감사 보고서를 확인하고 본인 서명을 저장할 수 있습니다. 장부, 회원, 설정, 월례대회는 수정할 수 없습니다.',
        viewer: '회계 장부를 열람할 수 있습니다. 수정 권한은 없습니다.',
        pending: '아직 회계 접근 권한이 없습니다. 아래에서 회원을 확인해 주세요.'
    };
    const statuses = { pending: '승인 대기', approved: '승인됨', rejected: '반려됨 · 다시 신청할 수 있습니다.', revoked: '권한 회수됨 · 다시 신청할 수 있습니다.' };
    const tell = (message, error = false) => {
        const box = el('settingsDialog').open ? el('settingsMessage') : el('accessMessage');
        box.hidden = false;
        box.textContent = message;
        box.classList.toggle('error', error);
    };
    function syncScrollLock() {
        document.documentElement.classList.toggle('account-dialog-open', el('accountDialog').open || el('settingsDialog').open);
    }
    function openDialog(id) {
        const other = id === 'accountDialog' ? 'settingsDialog' : 'accountDialog';
        el(other).close();
        if (!el(id).open) el(id).showModal();
        syncScrollLock();
    }
    function setMode(next) {
        mode = next;
        render();
    }
    for (const id of ['accountDialog', 'settingsDialog']) {
        el(id).addEventListener('close', syncScrollLock);
        el(id).addEventListener('click', event => {
            if (event.target !== el(id)) return;
            const rect = el(id).getBoundingClientRect();
            if(event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) el(id).close();
        });
    }
    page.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => el(button.dataset.closeDialog).close()));
    page.querySelectorAll('[data-dismiss-settings]').forEach(button => button.addEventListener('click', () => el('settingsDialog').close(), {capture:true}));
    el('loginModeTab').addEventListener('click', () => setMode('login'));
    el('requestModeTab').addEventListener('click', () => setMode('request'));
    for(const id of ['loginModeTab', 'requestModeTab']) el(id).addEventListener('keydown', event => {
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const requestTab = event.key === 'End' || (event.key !== 'Home' && id === 'loginModeTab');
        setMode(requestTab ? 'request' : 'login');
        el(requestTab ? 'requestModeTab' : 'loginModeTab').focus();
    });
    window.openAccountDialog = (nextMode = 'login') => { setMode(nextMode === 'request' ? 'request' : 'login'); openDialog('accountDialog'); };
    window.openAppSettings = () => { render(); openDialog('settingsDialog'); };
    window.closeAccountPopups = () => { el('accountDialog').close(); el('settingsDialog').close(); syncScrollLock(); };
    el('settingsOpenAccount').addEventListener('click', () => window.openAccountDialog());
    function errorMessage(error) {
        const messages = {
            'auth/account-exists-with-different-credential': '이미 같은 이메일로 가입되어 있습니다. 기존 방식으로 로그인한 뒤 내 계정에서 소셜 계정을 연결하세요.',
            'auth/credential-already-in-use': '이 소셜 계정은 다른 앱 계정에 연결되어 있습니다. 관리자에게 문의해주세요.',
            'auth/popup-blocked': '팝업이 차단되었습니다. 브라우저에서 팝업을 허용하고 다시 눌러주세요.',
            'auth/popup-closed-by-user': '로그인 창이 닫혔습니다.',
            'auth/unauthorized-domain': '이 주소의 소셜 로그인이 아직 활성화되지 않았습니다.',
            'auth/email-already-in-use': '이미 등록된 이메일입니다. 아래 목록을 확인하거나, 로그인 후 신청해주세요.',
            'auth/invalid-email': '이메일 형식을 확인해주세요.',
            'auth/invalid-credential': '이메일 또는 비밀번호를 확인해주세요.',
            'auth/wrong-password': '현재 비밀번호를 확인해주세요.',
            'auth/weak-password': '더 안전한 비밀번호를 입력해주세요.',
            'auth/too-many-requests': '요청이 많습니다. 잠시 후 다시 시도해주세요.',
            'auth/requires-recent-login': '다시 로그인한 뒤 시도해주세요.',
            'auth/network-request-failed': '인터넷 연결을 확인해주세요.'
        };
        return messages[error.code] || (/permission/i.test(String(error.code || '') + String(error.message)) ? '신청 또는 권한 저장이 거부되었습니다. 관리자에게 문의해주세요.' : '처리하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해주세요.');
    }
    async function perform(action) {
        if (busy) return;
        busy = true;
        page.setAttribute('aria-busy', 'true');
        document.querySelectorAll('#accountAccessRoot form button, [data-modern-provider], #linkGoogle').forEach(button => button.disabled = true);
        try { await action(); } catch (error) { console.error('계정 작업 실패:', error.code || error.message); tell(errorMessage(error), true); }
        finally { busy = false; page.removeAttribute('aria-busy'); render(); }
    }
    function applyRole(nextRole) {
        const wasManager = !!window.isAdmin;
        const oldAuditIdentity = window.auditIdentity;
        role = nextRole;
        const user = auth.currentUser;
        window.auditIdentity = getAuditIdentity(user, grant);
        if (oldAuditIdentity?.uid !== window.auditIdentity?.uid || oldAuditIdentity?.name !== window.auditIdentity?.name || oldAuditIdentity?.email !== window.auditIdentity?.email) {
            onAuditIdentityChange?.();
        }
        window.accountRole = role;
        window.isOwner = role === 'owner';
        // Compatibility with existing transaction, member and settlement handlers.
        window.isAdmin = canManage(role);
        window.canEditLedger = canEditLedger(role);
        if (wasManager !== window.isAdmin) onManagerChange?.(window.isAdmin);
        if (!window.isAdmin) {
            window.isAuditMode = false;
            document.querySelectorAll('.modal-wrap, .full-page-viewer').forEach(item => item.style.display = 'none');
            if (wasManager) el('settingsDialog').close();
        }
        refreshUI();
        render();
        if (!wasManager && window.isAdmin) onManagerReady();
    }
    function refreshResolvedRole(user) {
        const manual = resolveRole(user, grant);
        const next = manual === 'pending' && autoActive && grant?.role !== 'revoked' ? 'viewer' : manual;
        if (role !== next) applyRole(next); else render();
        const id = String(autoProof?.id ?? '');
        onVerifiedMemberChange?.(autoActive && grant?.role !== 'revoked' && user && /^[A-Za-z0-9_-]{1,60}$/.test(id) &&
            typeof autoProof.name === 'string' ? {uid:user.uid,id,name:autoProof.name} : null);
    }
    function requestStatusText(user) {
        if (!requestReady) return '서버에 저장된 신청 상태를 확인하고 있습니다.';
        if (grant?.role === 'revoked') return '권한이 회수되었습니다. 필요하면 관리자에게 문의해주세요.';
        if (!request) return '먼저 위에서 회원을 확인해 주세요. 명부와 연결되지 않는 경우에만 열람 예외를 신청하세요.';
        const wanted = roleLabels[request.requestedRole];
        const date = request.requestedAt ? new Intl.DateTimeFormat('ko-KR', {timeZone:'Asia/Seoul',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(request.requestedAt)) : '';
        const state = request.status === 'pending' ? '접수 완료 · 승인 대기' : statuses[request.status] || request.status;
        return `${wanted ? wanted + ' 신청 · ' : ''}${state}${date ? ' · ' + date : ''}.`;
    }
    function render() {
        const user = auth.currentUser;
        const applying = mode === 'request' && !user;
        el('accountDialogTitle').textContent = user ? '내 계정' : applying ? '권한 신청' : '로그인';
        el('accountModeTabs').hidden = !!user;
        el('loginModeTab').setAttribute('aria-selected', String(!applying));
        el('requestModeTab').setAttribute('aria-selected', String(applying));
        el('loginModeTab').tabIndex = applying ? -1 : 0;
        el('requestModeTab').tabIndex = applying ? 0 : -1;
        el('loginPanel').hidden = applying || !!user;
        el('requestPanel').hidden = !applying;
        el('accountRole').textContent = roleLabels[role];
        el('accountEmail').textContent = user ? (user.email || '소셜 계정 · 이메일 미제공') : '로그인하지 않았습니다.';
        el('settingsAccountRole').textContent = roleLabels[role];
        el('settingsAccountEmail').textContent = user ? (user.email || '소셜 계정 · 이메일 미제공') : '로그인하지 않았습니다.';
        const headerLogin = el('btnAccount');
        if (headerLogin) { headerLogin.textContent = user ? '내 계정' : '로그인'; headerLogin.setAttribute('aria-label', user ? '내 계정 및 신청 상태' : '로그인 또는 권한 신청'); }
        el('signedInActions').hidden = !user;
        const providers = user?.providerData?.map(p => p.providerId) || [];
        el('accountPasswordCard').hidden = !providers.includes('password');
        el('googleSignIn').hidden = !googleEnabled;
        el('kakaoSignIn').hidden = !kakaoEnabled;
        el('naverSignIn').hidden = !naverEnabled;
        if(el('frontnaverSignIn')) el('frontnaverSignIn').hidden = !!user || !naverEnabled;
        const socialCount = Number(googleEnabled)+Number(kakaoEnabled)+Number(naverEnabled);
        document.querySelectorAll('.modern-social-buttons').forEach(group => group.style.setProperty('--social-count', String(socialCount||1)));
        if(el('frontgoogleSignIn')) el('frontgoogleSignIn').hidden = !!user || !googleEnabled;
        if(el('frontkakaoSignIn')) el('frontkakaoSignIn').hidden = !!user || !kakaoEnabled;
        if(el('ledgerAccessLead')) el('ledgerAccessLead').textContent = user
            ? '처음 로그인하셨다면 명부에 등록된 이름과 휴대폰 번호를 확인해 주세요.'
            : '소셜 계정으로 바로 시작하세요. 처음에는 이름과 휴대폰 번호를 한 번 확인합니다.';
        if(el('ledgerAccessFallback')) el('ledgerAccessFallback').textContent = user ? '내 계정 · 회원 확인' : '이메일 로그인 · 회원가입';
        el('linkGoogle').hidden = !googleEnabled || providers.includes('google.com');
        el('accountDescription').textContent = grant?.role==='revoked'?'관리자가 이 계정의 모던 회계 접근을 차단했습니다.':roleDescriptions[role] || '';
        el('autoMembershipCard').hidden = !user || role !== 'pending' || !autoReady || grant?.role === 'revoked';
        const showRequest = !!user && autoReady && !autoActive && role === 'pending' && grant?.role !== 'revoked';
        el('roleRequestCard').hidden = !showRequest;
        el('roleRequestForm').hidden = !showRequest || !requestReady || !canRequest(user, request, role);
        if (user) el('myRequestStatus').textContent = requestStatusText(user);
        el('accessApprovalCard').hidden = !window.isOwner;
        el('auditorReportShortcut').hidden = !window.auditIdentity;
        el('verifyAuditEmailActions').hidden = role !== 'auditor' || !user?.email || user.emailVerified === true;
        document.querySelectorAll('#accountAccessRoot form button, [data-modern-provider], #linkGoogle').forEach(button => button.disabled = busy);
    }
    window.renderAccessSettings = render;
    window.toggleAdminLogin = () => window.openAccountDialog();
    window.changeAdminPassword = () => { window.openAppSettings(); el('accountPasswordCard').scrollIntoView({ behavior: 'smooth' }); };

    async function saveRequest(user, name, requestedRole) {
        if (user.uid === OWNER_UID) { tell('현재 계정은 관리자입니다. 별도 신청 없이 사용할 수 있습니다.'); return false; }
        const path = ref(db, `${ACCESS_ROOT}/requests/${user.uid}`);
        const email = user.email || '';
        const existing = (await get(path)).val();
        if (existing && ['pending', 'approved'].includes(existing.status)) {
            request = existing; requestReady = true; render();
            tell(existing.status === 'pending' ? '이미 접수된 신청이 있습니다. 관리자 승인을 기다려주세요.' : '이미 승인된 신청입니다.');
            return false;
        }
        await set(path, {uid:user.uid, email, name, requestedRole, status:'pending', requestedAt:serverTimestamp()});
        const confirmed = (await get(path)).val();
        if (!confirmed || confirmed.uid !== user.uid || confirmed.email !== email || confirmed.status !== 'pending') throw new Error('신청 저장을 확인하지 못했습니다.');
        request = confirmed; requestReady = true; render();
        return true;
    }

    function social(providerName, linking) {
        return () => perform(async () => {
            if (!googleEnabled) return;
            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({ prompt: 'select_account' });
            if (linking) {
                const user = auth.currentUser;
                if (!user) return;
                if (!confirm('선택할 소셜 계정으로 현재 계정과 권한에 접근할 수 있습니다. 본인 계정만 연결하세요.')) return;
                await linkWithPopup(user, provider);
                await user.getIdToken(true);
                watchUser(user);
                tell('연결했습니다. 다음부터 이 소셜 계정으로도 로그인할 수 있습니다.');
            } else {
                await signInWithPopup(auth, provider);
                tell('로그인했습니다. 처음이면 이름과 휴대폰 번호로 회원을 확인해 주세요.');
            }
        });
    }
    for (const [id, provider, linking] of [['googleSignIn','google',false],['linkGoogle','google',true]]) {
        el(id).addEventListener('click', social(provider, linking));
    }

    el('kakaoSignIn').addEventListener('click', () => {
        if (kakaoEnabled && !auth.currentUser) location.assign('/api/social/kakao/login');
    });
    el('frontgoogleSignIn')?.addEventListener('click', () => {
        if (!googleEnabled || auth.currentUser || busy) return;
        window.openAccountDialog();
        social('google',false)();
    });
    el('frontkakaoSignIn')?.addEventListener('click', () => {
        if (kakaoEnabled && !auth.currentUser && !busy) location.assign('/api/social/kakao/login');
    });
    for (const id of ['naverSignIn','frontnaverSignIn']) el(id)?.addEventListener('click', () => {
        if (naverEnabled && !auth.currentUser && !busy) location.assign('/api/social/naver/login');
    });
    fetch('/api/social/status', {cache:'no-store',credentials:'same-origin'})
        .then(r => r.ok ? r.json() : null)
        .then(data => { kakaoEnabled = data?.kakao === true; naverEnabled = data?.naver === true; render(); })
        .catch(() => {});
    el('accountLoginForm').addEventListener('submit', event => {
        event.preventDefault();
        perform(async () => { await signInWithEmailAndPassword(auth, el('accountLoginEmail').value.trim(), el('accountLoginPassword').value); el('accountLoginPassword').value = ''; tell('로그인했습니다. 계정 권한을 확인하고 있습니다.'); });
    });
    async function verifyAutoMembership(user, name, phone) {
        if (!user) return tell('먼저 로그인해 주세요.', true);
        if (user.uid === OWNER_UID) return tell('관리자 계정은 별도 회원 확인이 필요 없습니다.');
        const res = await fetch('/api/membership/verify', {
            method:'POST', cache:'no-store', credentials:'same-origin',
            headers:{'Content-Type':'application/json', Authorization:'Bearer '+await user.getIdToken()},
            body:JSON.stringify({name,phone})
        });
        if (auth.currentUser?.uid !== user.uid) return;
        if (res.ok) {
            tell('회원 확인이 완료됐습니다. 회계 장부를 열람할 수 있습니다.');
            el('autoMembershipForm').reset();
        } else if(res.status === 429) tell('확인 요청이 많습니다. 15분 뒤 다시 시도해 주세요.', true);
        else if(res.status === 403) tell('열람 가능한 회원으로 확인되지 않았습니다. 명부의 이름과 휴대폰 번호를 확인해 주세요.',true);
        else if(res.status === 400) tell('이름과 휴대폰 번호를 올바르게 입력해 주세요.',true);
        else if(res.status === 401) tell('로그온 세션을 확인할 수 없습니다. 다시 로그인해 주세요.',true);
        else tell('지금은 회원을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.',true);
    }
    el('autoMembershipForm').addEventListener('submit',event=>{
        event.preventDefault();
        perform(()=>verifyAutoMembership(auth.currentUser,el('autoMemberName').value,el('autoMemberPhone').value));
    });
    el('showSignup').addEventListener('click', () => setMode('request'));
    el('cancelSignup').addEventListener('click', () => setMode('login'));
    el('accountSignupForm').addEventListener('submit', event => {
        event.preventDefault();
        if (el('accountSignupPassword').value !== el('accountSignupConfirm').value) return tell('비밀번호가 일치하지 않습니다.', true);
        perform(async () => {
            const name = el('accountSignupName').value.trim();
            const phone = el('accountSignupPhone').value;
            if (!name || !phone) return tell('이름과 휴대폰 번호를 확인해 주세요.', true);
            const email = el('accountSignupEmail').value.trim();
            const password = el('accountSignupPassword').value;
            let result;
            try { result = await createUserWithEmailAndPassword(auth, email, password); }
            catch (error) {
                if (error.code !== 'auth/email-already-in-use') throw error;
                result = await signInWithEmailAndPassword(auth, email, password);
            }
            el('accountSignupForm').reset();
            el('autoMemberName').value = name;
            el('autoMemberPhone').value = phone;
            await verifyAutoMembership(result.user,name,phone);
        });
    });
    el('roleRequestForm').addEventListener('submit', event => {
        event.preventDefault();
        perform(async () => {
            const user = auth.currentUser;
            if (!autoReady || autoActive || grant?.role === 'revoked' || !canRequest(user, request, role))
                return tell('명부 확인 회원은 별도 신청이 필요 없습니다.', true);
            const name = el('requestName').value.trim();
            if (!name) return tell('이름을 입력해 주세요.', true);
            if (await saveRequest(user, name, 'viewer')) tell('예외 열람 신청을 접수했습니다.');
        });
    });
    el('resetAccountPassword').addEventListener('click', () => perform(async () => {
        const email = el('accountLoginEmail').value.trim();
        if (!email || !el('accountLoginEmail').checkValidity()) return tell('위 이메일 입력란에 올바른 이메일을 입력해주세요.', true);
        await sendPasswordResetEmail(auth, email);
        tell('등록된 계정이면 비밀번호 재설정 메일을 받을 수 있습니다.');
    }));
    el('sendAuditVerification').addEventListener('click', () => perform(async () => {
        const user = auth.currentUser;
        if (role !== 'auditor' || !user || user.emailVerified) return;
        auth.languageCode = 'ko';
        await sendEmailVerification(user);
        tell('이메일 확인 링크를 보냈습니다. 메일에서 확인한 뒤 여기서 확인 완료 버튼을 눌러주세요.');
    }));
    el('reloadAuditVerification').addEventListener('click', () => perform(async () => {
        const user = auth.currentUser;
        if (role !== 'auditor' || !user) return;
        await user.reload();
        await user.getIdToken(true);
        if (auth.currentUser?.uid !== user.uid) return;
        applyRole(resolveRole(user, grant));
        tell(user.emailVerified ? '이메일이 확인됐습니다. 감사 보고서에 서명할 수 있습니다.' : '아직 이메일이 확인되지 않았습니다.', !user.emailVerified);
    }));
    el('btnLogin').addEventListener('click', () => perform(async () => {
        await signOut(auth);
        ['accountLoginForm','accountSignupForm','roleRequestForm','autoMembershipForm','changeAccountPasswordForm'].forEach(id => el(id).reset());
        setMode('login');
        tell('로그아웃했습니다.');
    }));
    el('changeAccountPasswordForm').addEventListener('submit', event => {
        event.preventDefault();
        if (el('newAccountPassword').value !== el('confirmAccountPassword').value) return tell('새 비밀번호가 일치하지 않습니다.', true);
        perform(async () => {
            const user = auth.currentUser;
            await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, el('currentAccountPassword').value));
            await updatePassword(user, el('newAccountPassword').value);
            el('changeAccountPasswordForm').reset();
            tell('로그인 비밀번호를 변경했습니다.');
        });
    });

    function roleRecord(uid, nextRole, email, name) {
        return { [`${ACCESS_ROOT}/roles/${uid}`]: { role: nextRole, email, name, grantedAt: serverTimestamp(), grantedBy: auth.currentUser.uid } };
    }
    function randomPassword() {
        const bytes = crypto.getRandomValues(new Uint8Array(24));
        return btoa(String.fromCharCode(...bytes));
    }
    // 보조 앱에서 계정을 만들어야 관리자 로그인이 새 계정으로 바뀌지 않습니다.
    function staffAuth() {
        const staffApp = getApps().find(item => item.name === STAFF_APP_NAME) || initializeApp(app.options, STAFF_APP_NAME);
        const result = getAuth(staffApp);
        result.languageCode = 'ko';
        return result;
    }
    el('staffCreateForm').addEventListener('submit', event => {
        event.preventDefault();
        perform(async () => {
            if (!window.isOwner) throw new Error('permission_denied');
            const name = el('staffName').value.trim(), email = el('staffEmail').value.trim(), nextRole = el('staffRole').value;
            if (!name || !STAFF_ROLES.includes(nextRole)) return tell('이름과 역할을 확인해주세요.', true);
            const secondary = staffAuth();
            try {
                const created = await createUserWithEmailAndPassword(secondary, email, randomPassword());
                try { await update(ref(db), roleRecord(created.user.uid, nextRole, email, name)); }
                catch (error) { await created.user.delete(); throw error; }
                el('staffCreateForm').reset();
                try { await sendPasswordResetEmail(secondary, email); tell(`${name}님의 계정을 만들고 비밀번호 설정 메일을 보냈습니다.`); }
                catch (error) { tell(`${name}님의 계정은 만들었지만 메일을 보내지 못했습니다. 목록의 메일 다시 보내기를 눌러주세요.`, true); }
            } finally { await signOut(secondary); }
        });
    });
    function actionButton(label, onClick) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn-sub';
        button.textContent = label;
        button.addEventListener('click', () => perform(onClick));
        return button;
    }
    function accountRow(item, status, actions) {
        const row = document.createElement('div'); row.className = 'access-request-row';
        const name = document.createElement('strong'); name.textContent = item.name;
        const email = document.createElement('div'); email.textContent = item.email || '소셜 계정 · 이메일 미제공'; email.className = 'settings-description';
        const state = document.createElement('div'); state.textContent = status; state.className = 'settings-description';
        const box = document.createElement('div'); box.className = 'settings-actions'; box.append(...actions);
        row.append(name, email, state, box);
        return row;
    }
    const directoryLabels={ledgerEditor:'회계 입력·수정',owner:'관리자',auto:'열람 회원 (명부 자동 확인)',requested:'승인 대기',pending:'권한 없음',inactive:'명부 상태 확인 필요',revoked:'삭제·차단',treasurer:'총무',director:'경기이사',auditor:'감사',viewer:'열람 회원'};
    const timeLocal=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'});
    async function recordLogin(user, gen) {
        try {
            const observation=sessionLogin(await user.getIdTokenResult());
            if (!observation || generation!==gen || auth.currentUser?.uid!==user.uid) return;
            const mark=[user.uid,observation.method,observation.at].join(':');
            if(loginSessions.has(mark)) return;
            const path=ref(db,`${ACCESS_ROOT}/loginDirectory/${user.uid}/${observation.method}`);
            await set(path,{email:observation.email,at:observation.at});
            loginSessions.add(mark);
        } catch {}
    }
    const directoryGroups={all:'전체',member:'일반회원',audit:'감사',executive:'임원진',other:'권한 확인'};
    let directoryGroup='all';
    function directoryNode(tag, className, value) {
        const node=document.createElement(tag);
        if(className)node.className=className;
        if(value)node.textContent=value;
        return node;
    }
    function directoryCard(item, actions, expanded) {
        const card=directoryNode('details','member-directory-card');
        card.dataset.account=item.uid;
        card.dataset.group=directoryCategory(item);
        card.name='member-account-detail';
        if(expanded)card.open=true;
        const summary=directoryNode('summary','member-directory-summary');
        const top=directoryNode('span','member-directory-identity');
        const title=directoryNode('span','member-directory-name-line');
        const label=card.dataset.group==='other'?(directoryLabels[item.state]||'권한 없음'):directoryGroups[card.dataset.group];
        title.append(directoryNode('strong','member-directory-name',item.name),directoryNode('span','member-directory-badge',label));
        const suggested = recommendedAppRole(item);
        if (hasRoleReview(item)) title.append(directoryNode('span','member-directory-position','직책 권한 확인'));
        const staffTitle=item.rosterRole||(item.state==='owner'?'관리자':['treasurer','director','ledgerEditor'].includes(item.state)?directoryLabels[item.state]:'');
        if(staffTitle&&staffTitle!==label)title.append(directoryNode('span','member-directory-position',staffTitle));
        top.append(title);
        const meta=directoryNode('span','member-directory-meta');
        if(['audit','executive'].includes(card.dataset.group)&&['auto','viewer'].includes(item.state))
            meta.append(directoryNode('span','member-directory-login','앱: 열람 전용'));
        else if(item.rosterRole&&['auditor','treasurer','director','ledgerEditor'].includes(item.state)&&item.rosterRole!==directoryLabels[item.state])
            meta.append(directoryNode('span','member-directory-login','앱: '+directoryLabels[item.state]));
        meta.append(directoryNode('span','member-directory-login',item.methods.join(' · ')||'로그인 방식 미확인'),
            directoryNode('span','member-directory-date',item.lastAt?'최근 로그인 '+timeLocal.format(item.lastAt):'최근 로그인 미기록'));
        top.append(meta);
        summary.append(top,directoryNode('span','member-directory-chevron'));
        const pane=directoryNode('div','member-directory-pane');
        const access=item.state==='auto'?'일반회원 · 명부 자동 열람':item.state==='viewer'?'일반회원 · 수동 승인':directoryLabels[item.state]||'권한 없음';
        pane.append(directoryNode('p','member-directory-fact','앱 권한: '+access),
            directoryNode('p','member-directory-fact',item.email?'이메일: '+item.email:'이메일: 미제공'));
        if(hasRoleReview(item)) pane.append(directoryNode('p','member-directory-fact','명부 직책에 맞는 권한: '+directoryLabels[suggested]+' (관리자 확인 후 적용)'));
        if(item.memberStatus)pane.append(directoryNode('p','member-directory-fact','명부 상태: '+item.memberStatus));
        if(actions.length) {
            const tools=directoryNode('div','member-directory-actions');
            tools.append(...actions);
            pane.append(tools);
        }
        card.append(summary,pane);
        return card;
    }
    function renderDirectory() {
        const list=el('staffList'), info=el('memberDirectoryHint');
        const expanded=list.querySelector('details[open]')?.dataset.account;
        list.replaceChildren();
        if (auth.currentUser?.uid!==OWNER_UID) { info.textContent='';return; }
        const rows=directoryRows({...directoryData,ownerUid:OWNER_UID,ownerName:auth.currentUser.displayName||'관리자'});
        renderRequests(rows);
        const key=el('memberDirectorySearch').value.trim().toLocaleLowerCase('ko');
        const filter=el('memberDirectoryFilter').value;
        const filtered=rows.filter(item=>(filter==='every'||(filter==='all'&&item.state!=='revoked')||(filter==='position'&&hasRoleReview(item))||(filter==='requested'&&['requested','pending','inactive'].includes(item.state))||(filter==='revoked'&&item.state==='revoked'))&&
            (!key||[item.name,item.email,item.rosterRole,directoryLabels[item.state],directoryGroups[directoryCategory(item)],...item.methods].join(' ').toLocaleLowerCase('ko').includes(key)));
        const counts={all:filtered.length,member:0,audit:0,executive:0,other:0};
        for(const item of filtered) counts[directoryCategory(item)]++;
        for(const button of el('memberDirectoryGroups').querySelectorAll('button')) {
            button.setAttribute('aria-pressed',String(button.dataset.directoryGroup===directoryGroup));
            button.querySelector('b').textContent=String(counts[button.dataset.directoryGroup]);
        }
        const order={executive:0,audit:1,member:2,other:3};
        const shown=filtered.filter(item=>directoryGroup==='all'||directoryGroup===directoryCategory(item))
            .sort((a,b)=>Number(b.state==='owner')-Number(a.state==='owner')||order[directoryCategory(a)]-order[directoryCategory(b)]);
        const readNote=({idle:'기존 회원까지 확인하려면 새로고침하세요.',loading:'명부 확인 계정을 불러오는 중…',partial:'일부 명부 확인 계정만 불러왔습니다.',error:'명부 확인 목록 전체를 불러오지 못했습니다. 다시 시도해 주세요.'})[directoryPhase]||'';
        info.textContent=`계정 ${shown.length}개 표시`+(readNote?' · '+readNote:'');
        const reviewCount=rows.filter(hasRoleReview).length;
        if(reviewCount) info.textContent+=' · 직책 권한 확인 '+reviewCount+'개';
        if(!shown.length){list.append(directoryNode('p','member-directory-empty','조건에 맞는 계정이 없습니다.'));return;}
        for(const item of shown) {
            const identity=item.uid===OWNER_UID, actions=[];
            if(!identity){
                if (window.canOpenRosterHistory?.(item.rosterMemberId)) actions.push(actionButton('이전 회원 이력 보기',()=>{
                    if(auth.currentUser?.uid===OWNER_UID) window.openRosterHistory?.(item.rosterMemberId);
                }));
                const rolePicker=document.createElement('select');
                rolePicker.setAttribute('aria-label',`${item.name} 권한 변경`);
                rolePicker.append(new Option('권한 선택',''));
                if(item.auto)rolePicker.append(new Option('명부 자동 열람','auto'));
                const suggested=recommendedAppRole(item);
                if(item.emailKnown)for(const next of STAFF_ROLES)
                    rolePicker.append(new Option(directoryLabels[next]+(next===suggested?' (직책 기준)':''),next));
                if([...rolePicker.options].some(o=>o.value===item.state))rolePicker.value=item.state;
                actions.push(rolePicker,actionButton('권한 저장',async()=>{
                    if(auth.currentUser?.uid!==OWNER_UID)return;
                    const next=rolePicker.value;
                    if(!next)return tell('변경할 권한을 선택해 주세요.',true);
                    if(next===item.state)return tell('현재와 같은 권한이에요.');
                    if(next!=='auto'&&(!item.emailKnown||!STAFF_ROLES.includes(next)))return;
                    if(next==='auto'&&!item.auto)return;
                    if(!confirm(`${item.name}님의 권한을 ${directoryLabels[next]}(으)로 바꿀까요?`))return;
                    if(next==='auto')await set(ref(db,`${ACCESS_ROOT}/roles/${item.uid}`),null);
                    else await update(ref(db),roleRecord(item.uid,next,item.email,item.name));
                    tell(`${item.name}님의 권한을 변경했습니다.`);
                }));
                if(item.state!=='revoked')actions.push(actionButton('앱 권한 삭제·차단',async()=>{
                    if(auth.currentUser?.uid!==OWNER_UID||!confirm(`${item.name}님의 모던 회계 접근 권한을 삭제하고 차단할까요? 회원 원장과 회계·서명 기록은 그대로 둡니다.`))return;
                    await update(ref(db),roleRecord(item.uid,'revoked',item.email,item.name));
                    tell(`${item.name}님의 앱 접근을 차단했습니다. 삭제·차단 목록에서 확인할 수 있어요.`);
                }));
                if(item.email&&item.methods.includes('이메일')&&item.state!=='revoked')actions.push(actionButton('비밀번호 설정 메일',async()=>{
                    if(auth.currentUser?.uid!==OWNER_UID)return;
                    await sendPasswordResetEmail(auth,item.email);tell('비밀번호 설정 메일을 요청했습니다.');
                }));
            }
            list.append(directoryCard(item,actions,item.uid===expanded));
        }
    }
    async function refreshDirectory(){
        const user=auth.currentUser,current=++directorySequence;
        if(user?.uid!==OWNER_UID)return;
        directoryPhase='loading';renderDirectory();
        const [roster,proof]=await Promise.allSettled([
            get(ref(db,'clubData/membersPublic')).then(s=>s.val()||{}),
            user.getIdToken().then(token=>fetch('/api/membership/directory',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{Authorization:'Bearer '+token}})).then(r=>{
                if(!r.ok)throw Error('directory');return r.json();
            })
        ]);
        if(current!==directorySequence||auth.currentUser?.uid!==user.uid)return;
        if(roster.status==='fulfilled')directoryData.roster=roster.value;
        if(proof.status==='fulfilled')directoryData.members=proof.value.members||{};
        directoryPhase=proof.status==='rejected'||roster.status==='rejected'?'error':proof.value.partial?'partial':'ready';
        renderDirectory();
    }
    el('memberDirectoryRefresh').addEventListener('click',()=>void refreshDirectory());
    el('memberDirectorySearch').addEventListener('input',renderDirectory);
    el('memberDirectoryFilter').addEventListener('change',()=>{
        directoryGroup='all';renderDirectory();
    });
    el('memberDirectoryGroups').addEventListener('click',event=>{
        const button=event.target.closest('button[data-directory-group]');
        if(!button)return;
        directoryGroup=button.dataset.directoryGroup;renderDirectory();
    });
    const settingsWatch=new MutationObserver(()=>{
        if(el('settingsDialog').open&&auth.currentUser?.uid===OWNER_UID&&directoryPhase==='idle')void refreshDirectory();
    });
    settingsWatch.observe(el('settingsDialog'),{attributes:true,attributeFilter:['open']});
    function renderRequests(rows) {
        const list = el('accessRequestsList');
        list.replaceChildren();
        if (directoryPhase !== 'ready') {
            list.textContent = '명부 연결을 확인하면 예외 신청을 표시합니다.';
            return;
        }
        const exceptions = rows.filter(isAccessException);
        if (!exceptions.length) { list.textContent = '별도 확인이 필요한 신청이 없습니다.'; return; }
        for (const row of exceptions) {
            const item = directoryData.requests[row.uid];
            const decide = (status, label) => async () => {
                if (auth.currentUser?.uid !== OWNER_UID || !confirm(`${item.name}님의 예외 열람 신청을 ${label}할까요?`)) return;
                // Recheck against live proofs and account grants before approving.
                await refreshDirectory();
                const current = directoryRows(directoryData).find(x=>x.uid===row.uid);
                const fresh = directoryData.requests[row.uid];
                if (directoryPhase!=='ready' || !isAccessException(current) || fresh?.status!=='pending' ||
                    fresh.requestedAt!==item.requestedAt || auth.currentUser?.uid!==OWNER_UID)
                    return tell('회원 확인 또는 신청 상태가 바뀌었습니다.',true);
                const changes = { [`${ACCESS_ROOT}/requests/${row.uid}`]: { ...fresh, status, reviewedAt: serverTimestamp(), reviewedBy: auth.currentUser.uid } };
                if (status==='approved') Object.assign(changes,roleRecord(row.uid,'viewer',fresh.email,fresh.name));
                await update(ref(db), changes);
                tell(`${item.name}님의 예외 신청을 ${label}했습니다.`);
            };
            const oldRole = item.requestedRole && item.requestedRole!=='viewer' ? ' · 이전 신청: '+(roleLabels[item.requestedRole]||'별도 권한') : '';
            list.append(accountRow(item, '명부 미확인 · 예외 열람 검토'+oldRole, [
                actionButton('열람만 승인', decide('approved','승인')),
                actionButton('반려', decide('rejected','반려'))
            ]));
        }
    }
    function watchUser(user) {
        if(user) {
            let returnTo='';
            try{const committee=popCommitteeReturn(window.sessionStorage),monthly=popMonthlyReturn(window.sessionStorage);returnTo=committee||monthly;}catch{}
            if(returnTo){location.replace(returnTo);return;}
        }

        document.dispatchEvent(new CustomEvent('modern:display-account', { detail: user?.uid ?? null }));
        const currentGeneration = ++generation;
        directoryGroup='all';directorySequence++;directoryPhase='idle';directoryData={roles:{},requests:{},logins:{},members:{},roster:{}};renderDirectory();
        subscriptions.forEach(stop => stop()); subscriptions = [];
        stopAutoStatus?.(); stopAutoStatus = null;
        autoActive = false; autoReady = false; autoProof = null;
        onVerifiedMemberChange?.(null, !user);
        grant = null; request = null; requestReady = false;
        applyRole(resolveRole(user, null));
        if (!user) return;
        void recordLogin(user,currentGeneration);
        const fail = error => { if (currentGeneration === generation) tell(errorMessage(error), true); };
        subscriptions.push(onValue(ref(db, `${ACCESS_ROOT}/requests/${user.uid}`), snapshot => {
            if (currentGeneration !== generation) return;
            request = snapshot.val(); requestReady = true; render();
        }, fail));
        if (user.uid === OWNER_UID) {
            subscriptions.push(onValue(ref(db, `${ACCESS_ROOT}/loginDirectory`), snapshot => {
                if (currentGeneration === generation) {directoryData.logins=snapshot.val()||{};renderDirectory();}
            }, fail));
            if(el('settingsDialog').open)void refreshDirectory();
            subscriptions.push(onValue(ref(db, `${ACCESS_ROOT}/roles`), snapshot => {
                if (currentGeneration === generation) {directoryData.roles=snapshot.val()||{};renderDirectory();}
            }, fail));
            subscriptions.push(onValue(ref(db, `${ACCESS_ROOT}/requests`), snapshot => {
                if (currentGeneration === generation) {directoryData.requests=snapshot.val()||{};renderDirectory();}
            }, fail));
        } else {
            subscriptions.push(onValue(ref(db, `${ACCESS_ROOT}/roles/${user.uid}`), snapshot => {
                if (currentGeneration !== generation) return;
                grant = snapshot.val(); refreshResolvedRole(user);
            }, error => { if (currentGeneration === generation) { applyRole('pending'); fail(error); } }));
            subscriptions.push(onValue(ref(db, `${ACCESS_ROOT}/memberAutoRoles/${user.uid}`), snap => {
                if (currentGeneration !== generation) return;
                stopAutoStatus?.(); stopAutoStatus = null;
                const proof = autoProof = snap.val();
                autoActive = false; autoReady = true;
                if (/^\d{1,12}$/.test(proof?.slot || '')) {
                    stopAutoStatus = onValue(ref(db, `clubData/members_acc/${proof.slot}/status`), status => {
                        if (currentGeneration !== generation) return;
                        autoActive = autoStatuses.has(status.val()); refreshResolvedRole(user);
                    }, () => {
                        if (currentGeneration !== generation) return;
                        autoActive = false; refreshResolvedRole(user);
                    });
                }
                refreshResolvedRole(user);
            }, () => {
                if (currentGeneration !== generation) return;
                autoActive = false; autoReady = false; refreshResolvedRole(user);
            }));
        }
    }
    onAuthStateChanged(auth, watchUser);
    render();
    const incoming = new URLSearchParams(location.search);
    if (incoming.get('login') === '1') {
        const social = incoming.get('social');
        const loginProvider = incoming.get('provider') === 'naver' ? '네이버' : '카카오';
        incoming.delete('login'); incoming.delete('social'); incoming.delete('provider');
        history.replaceState(null, '', location.pathname + (incoming.size ? '?' + incoming : '') + location.hash);
        window.openAccountDialog();
        const messages = {ok:'카카오로 로그인했습니다. 처음이면 이름과 휴대폰 번호로 회원을 확인해 주세요.',canceled:'카카오 로그인을 취소했습니다.',expired:'로그인 화면이 만료됐습니다. 카카오 로그인을 다시 눌러주세요.',unavailable:'카카오 로그인이 아직 준비되지 않았습니다.',failed:'카카오 로그인을 완료하지 못했습니다. 잠시 후 다시 시도해주세요.','signed-in':'이미 로그인된 계정을 유지했습니다. 다른 계정은 로그아웃한 뒤 로그인해 주세요.'};
        if (Object.hasOwn(messages,social)) tell(messages[social].replaceAll('카카오',loginProvider),social !== 'ok' && social !== 'signed-in');
        else if (/^(?:KOE\d{3}|kakao-(?:exchange|profile|network|http-[0-9]{3})|naver-(?:exchange|profile)|firebase-(?:sign|invalid|project|disabled|network|account|client))$/.test(social||'')) {
            tell(loginProvider+' 로그인을 완료하지 못했습니다. 오류 코드: '+social, true);
        }
    }
}
