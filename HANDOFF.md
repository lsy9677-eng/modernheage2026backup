# 모던회계 작업 인계

## 프로젝트

- GitHub: `https://github.com/lsy9677-eng/modernheage2026backup`
- 운영 사이트: `https://modern-app.pages.dev/`
- Firebase 프로젝트: `modern-account-2026`

## 완료된 작업

### 모던회계 웹앱

- 카카오뱅크 입금 알림 정보를 URL fragment로 받아 관리자 확인창에 표시한다.
- 계좌 끝자리 `7917`만 모던 계좌로 처리한다.
- 입금자, 금액, 날짜를 추출한다.
- 기본 항목은 `월회비`이며 관리자가 `찬조금`, `가입비`, `기타수입`으로 변경할 수 있다.
- 자동 저장하지 않고 기존 장부 입력란에 적용한 뒤 관리자가 최종 저장한다.
- 관련 파일: `bank-alert.js`, `index.html`, `scripts/test-bank-alert.mjs`

### Android 보조 앱

- 위치: `android-companion/`
- 패키지: `com.modernaccount.banknotifier`
- 카카오뱅크 패키지 `com.kakaobank.channel`의 알림만 검사한다.
- 입금 및 계좌 끝자리 `7917`이 확인되면 자체 확인 알림을 만든다.
- 자체 알림을 누르면 `https://modern-app.pages.dev/#bank-alert?...`가 열린다.
- 입금정보를 별도 서버에 저장하지 않는다.
- 앱 안에 테스트 입금 알림 생성 기능이 있다.

## 빌드 상태

- GitHub Actions 워크플로: `.github/workflows/android-companion.yml`
- 성공한 빌드: `https://github.com/lsy9677-eng/modernheage2026backup/actions/runs/41955478200`
- Artifact 이름: `modern-account-bank-notifier`
- 생성 APK: `app-debug.apk`
- 데스크톱에서 검증한 APK SHA-256:
  `FB6EC749DED0B04410AF5072AECCAFA7C9F85CCC3881AAAD8313B11BAE4DE99E`

## 현재 문제와 다음 단계

Google Play Protect가 스토어 외부 APK의 민감한 알림 접근 권한을 이유로 일반 설치를 차단했다.
Play Protect 전체 비활성화는 권장하지 않는다.

노트북에서 이어서 할 작업:

1. Android 공식 Platform Tools(ADB)를 준비한다.
2. 휴대폰에서 개발자 옵션과 USB 디버깅을 켠다.
3. USB로 연결하고 휴대폰에서 디버깅 권한을 승인한다.
4. `adb devices`로 연결을 확인한다.
5. GitHub Actions Artifact에서 APK를 내려받고 `adb install -r app-debug.apk`로 설치한다.
6. 휴대폰 앱 정보에서 필요한 경우 `제한된 설정 허용`을 선택한다.
7. `모던회계 입금알림` 앱의 알림 접근 권한을 허용한다.
8. 앱의 테스트 입금 알림을 눌러 웹앱 확인창까지 검증한다.

## 검증 기록

- 웹앱 전체 테스트: 32개 통과
- Android APK GitHub Actions 빌드: 성공
- MacroDroid 방식은 사용하지 않기로 결정했으며 Android 보조 앱으로 대체했다.
