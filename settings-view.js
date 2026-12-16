// Provider marks retain the colors and proportions in the Google and Kakao design guides.
const KAKAO_MARK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="#191919" d="M12 3C6.48 3 2 6.58 2 11c0 2.86 1.88 5.36 4.7 6.78-.21.79-.76 2.85-.87 3.29-.14.55.2.54.42.4.18-.12 2.83-1.92 3.97-2.69.58.09 1.18.14 1.78.14 5.52 0 10-3.59 10-8S17.52 3 12 3Z"/></svg>';
const GOOGLE_MARK = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.8-3.5 6.1-8.7 6.1-14.9z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5a12.2 12.2 0 0 1-18.2-6.4H5.9v5.2A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.7 27.7a12 12 0 0 1 0-7.4v-5.2H5.9a20 20 0 0 0 0 17.8z"/><path fill="#EA4335" d="M24 12a10.9 10.9 0 0 1 7.7 3l5.8-5.8A19.2 19.2 0 0 0 24 4a20 20 0 0 0-18.1 11.1l6.8 5.2A11.9 11.9 0 0 1 24 12z"/></svg>';
const NAVER_MARK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#fff" d="M3 3h5.8l6.5 9.1V3H21v18h-5.8L8.7 11.9V21H3z"/></svg>';
export function socialButtonsMarkup(scope='modal') {
    const id = scope === 'front' ? 'front' : '';
    return `<div class="modern-social-buttons" aria-label="소셜 로그인">
      <button type="button" class="modern-provider modern-provider-kakao" id="${id}kakaoSignIn" data-modern-provider="kakao" hidden>${KAKAO_MARK}<span>카카오 로그인</span></button>
      <button type="button" class="modern-provider modern-provider-google" id="${id}googleSignIn" data-modern-provider="google" hidden>${GOOGLE_MARK}<span>Google로 로그인</span></button>
      <button type="button" class="modern-provider modern-provider-naver" id="${id}naverSignIn" data-modern-provider="naver" hidden>${NAVER_MARK}<span>네이버 로그인</span></button>
    </div>`;
}

export function createSettingsPage({ preview = false } = {}) {
    const root = document.createElement('div');
    root.id = 'accountAccessRoot';
    const markup = `
    <dialog id="accountDialog" class="account-dialog" aria-labelledby="accountDialogTitle">
        <div class="dialog-heading"><div><div class="dialog-eyebrow">MODERN TENNIS</div><h2 id="accountDialogTitle">로그인</h2></div><button type="button" class="dialog-close" data-close-dialog="accountDialog" aria-label="로그인 창 닫기">×</button></div>
        <div class="account-tabs" id="accountModeTabs" role="tablist" aria-label="로그인 또는 권한 신청">
            <button type="button" role="tab" id="loginModeTab" aria-controls="loginPanel" aria-selected="true">로그인</button>
            <button type="button" role="tab" id="requestModeTab" aria-controls="requestPanel" aria-selected="false">회원가입·권한 신청</button>
        </div>
        <div id="accessMessage" class="access-message" role="status" aria-live="polite" hidden></div>
        <div id="loginPanel" role="tabpanel" aria-labelledby="loginModeTab">
            <p class="settings-description">기존 이메일 계정으로 로그인할 수 있습니다. 관리자가 만들어 준 계정은 메일로 받은 링크에서 비밀번호를 먼저 정해주세요.</p>
            ${socialButtonsMarkup()}
            <div class="modern-email-divider"><span>또는 이메일로 계속</span></div>
            <form id="accountLoginForm">
                <label for="accountLoginEmail">이메일</label><input id="accountLoginEmail" type="email" autocomplete="username" required>
                <label for="accountLoginPassword">비밀번호</label><input id="accountLoginPassword" type="password" autocomplete="current-password" required minlength="6">
                <button class="btn-main" type="submit">로그인</button>
                <div class="settings-actions"><button type="button" class="btn-sub" id="showSignup">회원가입·권한 신청</button><button type="button" class="btn-sub" id="resetAccountPassword">비밀번호 찾기</button></div>
            </form>
        </div>
        <div id="requestPanel" role="tabpanel" aria-labelledby="requestModeTab" hidden>
            <p class="settings-description">현역 회원의 이름과 휴대폰 번호가 명부와 일치하면 가입 후 바로 회계 장부를 볼 수 있습니다.</p>
            <form id="accountSignupForm">
                <label for="accountSignupName">이름</label><input id="accountSignupName" autocomplete="name" maxlength="80" placeholder="회원 명부에 등록된 이름" required>
                <label for="accountSignupPhone">휴대폰 번호</label><input id="accountSignupPhone" type="tel" inputmode="tel" autocomplete="tel" maxlength="25" placeholder="010-0000-0000" required>
                <label for="accountSignupEmail">이메일</label><input id="accountSignupEmail" type="email" autocomplete="username" required>
                <label for="accountSignupPassword">비밀번호 (8자 이상)</label><input id="accountSignupPassword" type="password" autocomplete="new-password" minlength="8" required>
                <label for="accountSignupConfirm">비밀번호 확인</label><input id="accountSignupConfirm" type="password" autocomplete="new-password" minlength="8" required>
                <button type="submit" class="btn-main">가입하고 회원 확인</button>
                <p class="settings-description">이미 계정이 있으면 기존 비밀번호를 입력해주세요.</p>
                <button type="button" class="btn-sub" id="cancelSignup">로그인으로 돌아가기</button>
            </form>
        </div>
        <div id="signedInActions" hidden>
            <div class="account-summary"><span id="accountRole" class="account-role">방문자</span><span id="accountEmail"></span></div>
            <p class="settings-description" id="accountDescription"></p>
            <div id="verifyAuditEmailActions" class="settings-actions" hidden>
                <p class="settings-description">감사 서명은 이메일을 확인한 뒤 사용할 수 있습니다.</p>
                <button class="btn-sub" type="button" id="sendAuditVerification">이메일 확인 링크 보내기</button>
                <button class="btn-sub" type="button" id="reloadAuditVerification">확인 완료</button>
            </div>
            <div class="settings-actions"><button type="button" class="btn-sub" id="linkGoogle" hidden>기존 계정에 Google 연결</button></div>
            <div class="settings-actions"><button type="button" class="btn-sub" id="btnLogin">로그아웃</button></div>
        </div>
        <div id="autoMembershipCard" class="request-status-card" hidden>
            <div class="settings-heading">현역 회원 확인</div>
            <p class="settings-description">명부에 등록된 이름과 휴대폰 번호를 입력하세요. 확인되면 장부를 바로 열람할 수 있습니다. 휴회·탈회 회원은 제외됩니다.</p>
            <form id="autoMembershipForm">
                <label for="autoMemberName">이름</label><input id="autoMemberName" autocomplete="name" maxlength="80" required>
                <label for="autoMemberPhone">휴대폰 번호</label><input id="autoMemberPhone" type="tel" inputmode="tel" autocomplete="tel" maxlength="25" placeholder="010-0000-0000" required>
                <button type="submit" class="btn-main">회원 확인하고 열람하기</button>
            </form>
        </div>
        <div id="roleRequestCard" class="request-status-card" hidden>
            <div class="settings-heading">명부 확인이 안 될 때만 신청</div><p id="myRequestStatus" class="settings-description" aria-live="polite"></p>
            <form id="roleRequestForm"><label for="requestName">이름</label><input id="requestName" maxlength="80" required autocomplete="name" placeholder="관리자가 확인할 이름"><button class="btn-main" type="submit">예외 열람 신청</button></form>
        </div>
    </dialog>
    <dialog id="settingsDialog" class="account-dialog settings-dialog" aria-labelledby="settingsDialogTitle">
        <div class="dialog-heading"><div><div class="dialog-eyebrow">PREFERENCES</div><h2 id="settingsDialogTitle">설정</h2></div><button type="button" class="dialog-close" data-close-dialog="settingsDialog" aria-label="설정 창 닫기">×</button></div>
        <div id="settingsMessage" class="access-message" role="status" aria-live="polite" hidden></div>
        <div class="card"><div class="settings-heading">내 계정</div><div class="account-summary"><span id="settingsAccountRole" class="account-role">방문자</span><span id="settingsAccountEmail"></span></div><div class="settings-actions"><button type="button" class="btn-sub" id="settingsOpenAccount">로그인·신청 상태 확인</button></div></div>
        <div class="card"><div class="settings-heading">휴대폰 일정 알림</div><p class="settings-description">휴대폰 캘린더에 일정을 저장하고 전날·당일 알림을 받으세요. 별도 서버 요금제 없이 사용할 수 있습니다.</p><button class="btn-sub" type="button" data-dismiss-settings onclick="openCalendarReminders()">캘린더에 저장·알림 설정</button></div>
        <div class="card owner-only" id="accessApprovalCard" hidden>
            <div class="member-directory-head">
                <div><h3 class="settings-heading">회원 관리</h3><p class="settings-description">명부 확인 회원은 자동 열람합니다. 별도 권한이 필요한 직책만 확인하세요.</p></div>
                <button class="btn-sub" type="button" id="memberDirectoryRefresh">↻ 새로고침</button>
            </div>
            <div id="memberDirectoryGroups" class="member-directory-groups" role="group" aria-label="회원 구분">
                <button type="button" data-directory-group="all" aria-pressed="true">전체 <b>0</b></button>
                <button type="button" data-directory-group="member" aria-pressed="false">일반회원 <b>0</b></button>
                <button type="button" data-directory-group="audit" aria-pressed="false">감사 <b>0</b></button>
                <button type="button" data-directory-group="executive" aria-pressed="false">임원진 <b>0</b></button>
            </div>
            <div class="member-directory-filters">
                <label for="memberDirectorySearch">검색<input id="memberDirectorySearch" type="search" placeholder="이름·이메일·직책·로그인 방식" autocomplete="off"></label>
                <label for="memberDirectoryFilter">계정 상태<select id="memberDirectoryFilter"><option value="all">차단 제외</option><option value="position">직책 권한 확인</option><option value="requested">명부 미확인·예외</option><option value="revoked">삭제·차단</option><option value="every">전체 계정</option></select></label>
            </div>
            <p id="memberDirectoryHint" class="settings-description" role="status"></p>
            <div id="staffList">회원 목록을 불러오고 있습니다.</div>
            <details class="member-directory-extra"><summary>예외 열람 신청</summary>
            <p class="settings-description">아직 명부와 연결되지 않고 별도 열람 신청이 있는 계정만 표시합니다.</p>
            <div id="accessRequestsList" aria-live="polite"></div>
            </details>
            <details class="member-directory-extra"><summary>이메일 계정 직접 만들기</summary>
            <p class="settings-description">직접 만든 계정은 본인 이메일에서 비밀번호를 설정합니다.</p>
            <form id="staffCreateForm">
                <label for="staffName">이름</label><input id="staffName" maxlength="80" required autocomplete="off">
                <label for="staffEmail">이메일</label><input id="staffEmail" type="email" required autocomplete="off">
                <label for="staffRole">역할</label><select id="staffRole"><option value="ledgerEditor">회계 입력·수정 (부총무·재무이사)</option><option value="treasurer">총무 (회계 관리)</option><option value="director">경기이사 (월례대회 관리)</option><option value="auditor">감사 (보고서 확인·서명)</option><option value="viewer">열람 회원 (회계 보기)</option></select>
                <button class="btn-main" type="submit">계정 만들기</button>
            </form>
            </details>
        </div>
        <div class="card" id="auditorReportShortcut" hidden><div class="settings-heading">감사 전용</div><p class="settings-description">결산 연도를 선택해 증빙 확인 후 본인 서명을 저장합니다.</p><button class="btn-sub" type="button" data-dismiss-settings onclick="goTab('report')">감사 보고서 열기</button></div>
        <div class="card admin-only"><div class="settings-heading">회비·계좌 설정</div><p class="settings-description">월 회비 금액, 입금 계좌와 문자 알림을 관리합니다.</p><div class="settings-actions">
            <button type="button" class="btn-sub" data-dismiss-settings onclick="openFeeSettings('fees')">회비 설정</button><button type="button" class="btn-sub" data-dismiss-settings onclick="openFeeSettings('bank')">계좌 설정</button><button type="button" class="btn-sub" data-dismiss-settings onclick="openFeeSettings('sms')">문자 알림 설정</button>
        </div></div>
        <div class="card admin-only"><div class="settings-heading">회계 운영</div><div class="settings-actions">
            <button class="btn-sub" data-dismiss-settings onclick="openMonthEndCheck()">월말 점검·마감</button><button class="btn-sub" data-dismiss-settings onclick="openChangeHistory()">변경 이력</button><button class="btn-sub" data-dismiss-settings onclick="goTab('report')">결산·감사 보고서</button>
            <a class="btn-sub" href="./committee-sign.html">운영위 전자서명</a>
        </div></div>
        <div class="card admin-only"><div class="settings-heading">백업 및 복구</div><p class="settings-description">전체 복구와 안전 복사 관리는 관리자 전용입니다.</p><div class="settings-actions">
            <button class="btn-sub" data-dismiss-settings onclick="exportData()">백업 다운로드</button><button class="btn-sub owner-only" data-dismiss-settings onclick="createSafetyBaseline()">안전 복사</button><button class="btn-sub owner-only" data-dismiss-settings onclick="openRestorePointManager()">자동 복구점</button><button class="btn-sub owner-only" data-dismiss-settings onclick="document.getElementById('loadFile').click()">백업 파일로 복구</button>
        </div></div>
        <div class="card" id="accountPasswordCard" hidden><div class="settings-heading">로그인 비밀번호 변경</div><p class="settings-description">현재 로그인한 본인 계정의 비밀번호를 변경합니다.</p>
            <form id="changeAccountPasswordForm"><label for="currentAccountPassword">현재 비밀번호</label><input id="currentAccountPassword" type="password" autocomplete="current-password" required><label for="newAccountPassword">새 비밀번호 (8자 이상)</label><input id="newAccountPassword" type="password" autocomplete="new-password" minlength="8" required><label for="confirmAccountPassword">새 비밀번호 확인</label><input id="confirmAccountPassword" type="password" autocomplete="new-password" minlength="8" required><button class="btn-main" type="submit">비밀번호 변경</button></form>
        </div>
        <div class="settings-actions admin-only"><button class="btn-sub" data-dismiss-settings onclick="saveAndExit()">저장하고 나가기</button></div>
    </dialog>`;
    root.innerHTML = preview ? markup.replace(/\s+on[a-z]+="[^"]*"/gi, '') : markup;
    document.querySelector('.nav-bar').before(root);
    const loadFile = document.getElementById('loadFile');
    if (loadFile) root.append(loadFile);
    return root;
}
