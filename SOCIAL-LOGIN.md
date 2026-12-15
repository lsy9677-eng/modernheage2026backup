# 모던 회계 카카오 로그인 운영

230매치와 같은 서버 인증 흐름을 사용하되, 운영 키·로그인 계정·권한 데이터는 230매치와 분리한다. 이 경로는 Firebase OIDC 업그레이드가 아니라 모던 프로젝트의 Firebase 커스텀 로그인을 사용한다.

1. 기존 Kakao Developers **개발자 계정**에서 모던 회계용 앱을 별도로 선택하거나 만든다. 230매치 앱의 키·리디렉션·설정은 수정하지 않는다.
2. 카카오 로그인을 활성화하고 REST API 키에 리디렉션 URI `https://modern-app.pages.dev/api/social/kakao/callback`을 등록한다. 카카오 로그인 Client Secret을 사용한다. 카카오 이메일·전화번호·프로필은 요구하지 않는다.
3. 모던 회계 Firebase 프로젝트에서 모던 전용 서명 서비스 계정을 준비한다. 다른 Firebase 프로젝트의 계정을 재사용하지 않는다. 키를 채팅·GitHub·브라우저 코드에 붙여 넣지 않는다.
4. 모던 **Cloudflare Pages 프로젝트 → Settings → Variables and Secrets → Production**에 `MODERN_KAKAO_CLIENT_ID`, `MODERN_KAKAO_CLIENT_SECRET`, `MODERN_FIREBASE_SIGNER_EMAIL`, `MODERN_FIREBASE_SIGNER_KEY`를 등록한다. 비밀 키는 Secret으로만 저장한다. 기존 운영 환경을 변경하기 전 미리보기에서 값과 대상 프로젝트를 확인한다.
5. 운영 배포 후 `/api/social/status`의 `kakao:true`와 카카오 버튼을 확인한다. 이 응답은 설정 변수 유무만 검사하고 실제 인증 성공을 보장하지 않는다. 지정된 테스트 계정으로 카카오 로그인 → 승인 전 장부 차단 → 관리자 승인 → 열람 → 회수 → 차단을 확인한다. 실제 총회·장부 기록에는 테스트 데이터를 넣지 않는다.

이메일 계정과 카카오 계정의 권한은 자동 병합하지 않는다. 현재 카카오 로그인은 회원 열람과 승인받은 운영 역할을 대상으로 한다. 감사 전자서명은 기존처럼 이메일이 확인된 감사 계정으로 한다. 기존 관리자 이메일 로그인과 무로그인 문자 서명 링크는 변경하지 않는다.

환경 변수 중 하나라도 없거나 모던 Firebase 프로젝트의 서명 서비스 계정이 아니면 버튼은 표시하지 않는다.

## 네이버 로그인 추가

- 네이버 개발자센터에서 230매치와 별개인 모던 회계용 앱을 등록한다. 서비스 URL은 `https://modern-app.pages.dev`, 콜백 URL은 `https://modern-app.pages.dev/api/social/naver/callback`이다.
- 기존 모던 서명 계정은 그대로 쓴다. Cloudflare Pages의 모던 운영 환경에 `MODERN_NAVER_CLIENT_ID`와 `MODERN_NAVER_CLIENT_SECRET`을 입력한다. 네이버 로그인으로 이메일·휴대폰 번호를 자동 저장하지 않는다.
- 개발자 계정으로 직접 로그인 경로를 검증한다. 네이버 검수 상태와 일반 회원 접근을 확인한 뒤에만 `MODERN_NAVER_ENABLED=1`을 넣고 운영을 재배포한다.
- 네이버에서 첫 로그인하면 모던 계정이 만들어지지만 회계 데이터는 공개되지 않는다. 기존과 같이 이름·휴대폰 번호가 현역 회원 명부와 일치하는 경우에만 읽기 권한이 생긴다.
