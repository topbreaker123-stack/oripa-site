# 뿜카드 오리파 홈페이지

화면은 빌드 없이 그대로 올라가는 HTML·CSS·JavaScript이고, 서버 기능은 Netlify Functions, 데이터는 Netlify Blobs를 씁니다. 별도 DB 가입이 필요 없습니다. 전체 파일의 경로와 역할은 [FILES.md](FILES.md)에 있습니다.

## 1. 내 컴퓨터에서 실행

[Node.js 22 이상](https://nodejs.org)을 설치한 뒤 이 폴더에서 실행합니다.

```bash
npm install
npm run dev:sample   # 예시 데이터를 넣고 시작. 빈 상태로 시작하려면 npm run dev
```

| 화면 | 주소 |
|---|---|
| 홈페이지 | http://localhost:8888 |
| 방송 현황판 | http://localhost:8888/?display=1 |
| 관리자 | http://localhost:8888/admin (비밀번호 `local-admin-password`) |

기본은 테스트 모드입니다. 이름만 넣고 로그인하고, 성인인증과 결제의 성공·실패를 직접 골라 볼 수 있습니다. 데이터는 `.data` 폴더에 쌓이며, 폴더를 지우면 처음 상태가 됩니다. 자동 테스트는 `npm test`입니다.

## 2. 내용 바꾸기

| 바꿀 내용 | 파일 |
|---|---|
| 힛 카드 이름 10개 | `public/data/hits.js` |
| 상품 가격, 수량, 판매 상태, 이미지 | `public/data/products.js` |
| 사업자 정보, 유튜브·스마트스토어 주소, 방송 안내, 배송비 | `public/data/site.js` |
| 이용약관, 개인정보처리방침, 환불 정책 | `public/data/policies/*.js` |
| 색, 간격, 글자 크기 | `public/css/style.css` 맨 위 |

`[대괄호]`로 된 값은 아직 정해지지 않은 항목입니다. 화면에도 회색으로 그대로 보이니 공개 전에 채워 주세요.
약관을 확정하면 각 파일의 `draft`를 `''`로 비우고 `site.js`의 `policy.version`을 바꾸세요. 회원에게 다시 동의를 받습니다.

판매가 시작된 뒤에는 상품의 `slug`와 `total`을 바꾸지 마세요. 번호판 데이터가 `slug`로 저장됩니다.

## 3. GitHub와 Netlify에 올리기

이미 연결된 저장소를 그대로 씁니다. 기본 브랜치에 올리는 순간 bbumcard.online이 바뀌므로, **새 브랜치에 먼저 올려 미리보기로 확인**하는 순서를 권합니다.

1. GitHub 저장소에서 브랜치 목록을 열고 `renewal` 같은 새 브랜치를 만듭니다.
2. 그 브랜치에서 예전 홈페이지 파일을 지웁니다. 특히 `netlify.toml`, `package-lock.json`, `netlify/functions` 안의 예전 파일이 남으면 섞입니다. 기본 브랜치에는 예전 파일이 그대로 남아 있습니다.
3. **Add file → Upload files**에 이 폴더 **안의** 파일과 폴더를 모두 끌어다 놓고 커밋합니다. `netlify.toml`과 `package.json`이 저장소 맨 위에 있어야 합니다. `node_modules`, `.data`, `.env`는 올리지 않습니다.
4. Netlify의 **Project configuration → Environment variables**에 아래 4번의 값을 넣습니다.
5. GitHub에서 Pull Request를 만들면 Netlify가 미리보기 주소를 만들어 줍니다. 홈, 상세, `/?display=1`, `/admin`을 확인합니다. 미리보기의 데이터는 실제 사이트와 따로 저장됩니다.
6. 문제가 없으면 병합합니다. 몇 분 안에 bbumcard.online에 반영됩니다.

명령어로 올린다면 다음과 같습니다.

```bash
git checkout -b renewal
# 예전 파일을 지우고 이 폴더의 내용을 복사한 뒤
git add -A && git commit -m "홈페이지 새로 제작" && git push -u origin renewal
```

- 빌드 명령, 배포 폴더(`public`), 함수 폴더는 `netlify.toml`에 있어 Netlify 화면에서 따로 설정하지 않아도 됩니다. 단, **Base directory**가 지정돼 있다면 비워 주세요.
- 새 화면에 문제가 있으면 Netlify의 **Deploys**에서 이전 배포를 골라 **Publish deploy**를 누르면 예전 화면으로 돌아갑니다.
- 환경변수를 바꾼 뒤에는 **Trigger deploy**로 다시 배포해야 적용됩니다.

## 4. 환경변수

| 이름 | 필요할 때 | 값 |
|---|---|---|
| `APP_MODE` | 항상 | `live` 운영, `test` 테스트. 비우면 `live` |
| `SESSION_SECRET` | 항상 | 32자 이상 무작위 문자열. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` 로 만들 수 있습니다 |
| `ADMIN_PASSWORD` | 항상 | 관리자 비밀번호, 12자 이상 |
| `SITE_URL` | 구글 로그인 | `https://bbumcard.online` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | 구글 로그인 | Google Cloud Console에서 발급 |
| `ADULT_PROVIDER` | 성인인증 | `portone` |
| `PORTONE_STORE_ID`, `PORTONE_CHANNEL_KEY`, `PORTONE_API_SECRET` | 성인인증 | 포트원 콘솔에서 발급 |
| `PAYMENT_PROVIDER` | 결제 | `toss` |
| `TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY` | 결제 | 토스페이먼츠 API 개별 연동 키 |

값이 빠진 기능은 "준비 중"으로 잠깁니다. 무엇이 빠졌는지는 관리자 화면의 **설정 상태**에서 볼 수 있습니다. 실제 키는 코드나 GitHub에 넣지 마세요.

Netlify에서는 환경변수를 배포 종류별로 다르게 넣을 수 있습니다. Production은 `live`, Deploy Previews는 `test`로 두면 미리보기에서 테스트 결제까지 눌러 볼 수 있습니다.

**테스트 모드와 운영 모드는 데이터를 따로 저장합니다.** 테스트 모드에서 표시한 판매·개봉 기록은 운영 모드로 넘어오지 않습니다. 방송에 쓸 번호 기록은 처음부터 `live`에서 입력하세요.

## 5. 방송 준비

`APP_MODE=live`, `SESSION_SECRET`, `ADMIN_PASSWORD` 세 개만 있으면 현황판과 관리자 화면을 쓸 수 있습니다. 구글 로그인, 성인인증, 결제 연동을 기다리지 않아도 됩니다.

1. `/admin`에 로그인해 스마트스토어에서 이미 팔린 번호를 입력하고(예: `3, 10-15`) **판매로 바꾸기**를 누릅니다.
2. OBS에 **브라우저** 소스를 추가합니다. URL `https://bbumcard.online/?display=1`, 너비 1920, 높이 1080.
3. 방송 중 번호를 열면 `/admin`에서 그 번호를 **개봉으로 바꾸기** 합니다. 현황판은 3초마다 새 상태를 가져옵니다.

세로 방송은 너비 1080, 높이 1920으로 넣으면 배열이 바뀝니다. 배경을 투명하게 하려면 주소 끝에 `&bg=transparent`를 붙이세요.

인터넷이 끊겨도 현황판은 마지막 상태를 유지하고, 오른쪽 아래에 재연결 안내가 나옵니다.

## 6. 스마트스토어와 번호 맞추기

홈페이지 번호 1~200이 스마트스토어 옵션 1~200과 같습니다. **두 곳의 재고는 자동으로 연결되지 않습니다.**

- 스마트스토어에서 팔리면: 관리자 화면에서 그 번호를 판매로 바꿉니다.
- 홈페이지에서 팔리면: 스마트스토어에서 그 옵션의 재고를 0으로 바꿉니다.

동시에 팔면 같은 번호가 양쪽에서 팔릴 수 있습니다. 홈페이지 결제를 열 때는 한 곳에서만 팔거나, 스마트스토어 옵션을 먼저 품절 처리하는 것이 안전합니다.

## 7. 실제 서비스 연동

### 구글 로그인
1. Google Cloud Console에서 OAuth 동의 화면을 만들고, **웹 애플리케이션** 클라이언트 ID를 발급합니다.
2. 승인된 리디렉션 URI에 `https://bbumcard.online/api/auth/google/callback`을 넣습니다.
3. 발급받은 값과 `SITE_URL`을 환경변수에 넣습니다.

코드 위치: `server/auth.mjs`

### 휴대폰 성인인증
포트원 V2 본인인증용 코드가 들어 있습니다. 포트원에서 본인인증 채널을 계약·등록하고 환경변수를 넣으면 켜집니다. 운영 모드에서는 포트원의 테스트 채널 인증을 거절합니다.

다른 인증사를 쓰려면 다음을 바꿉니다.
- 서버: `server/adapters/adult/`에 파일을 추가하고 `index.mjs`에 등록
- 환경변수 판정: `server/settings.mjs`
- 화면의 인증창 호출: `public/js/lib/providers.js`의 `openIdentity`

나이 기준은 `site.js`의 `adultAge`(만 19세)입니다.

### 결제
토스페이먼츠 결제창(SDK v2, **API 개별 연동 키**)용 코드가 들어 있습니다. 먼저 `APP_MODE=test`에 토스페이먼츠 테스트 키(`test_`)로 확인한 뒤, 운영에서 라이브 키(`live_`)로 바꾸세요. 운영 모드에 테스트 키를 넣으면 결제가 열리지 않습니다.
토스페이먼츠 문서는 이 결제창 방식을 구버전으로 안내하므로, 계약할 때 이 방식을 쓸 수 있는지 확인하세요. 카드·계좌이체·휴대폰 결제만 지원하고 가상계좌는 뺐습니다.

다른 PG를 쓰려면 다음을 바꿉니다.
- 서버: `server/adapters/payment/`에 파일을 추가하고 `index.mjs`에 등록
- 환경변수 판정: `server/settings.mjs`
- 화면의 결제창 호출: `public/js/lib/providers.js`의 `openPayment`
- 외부 주소 허용: `netlify.toml`의 `Content-Security-Policy`

## 8. 동작 방식

- **재고**: 200개 번호의 상태를 문서 하나에 모으고, 읽은 뒤 바뀌지 않았을 때만 저장합니다. 여러 명이 같은 번호를 동시에 주문해도 한 명만 성공합니다.
- **예약**: 주문 확인으로 넘어가면 번호를 10분간 잡아 둡니다. 시간이 지나거나 취소·거절되면 풀립니다.
- **중복 결제 방지**: 같은 요청은 같은 주문번호가 되고, 결제 시도 중 마지막 것만 승인합니다. 승인 직전에 금액과 번호를 다시 확인합니다.
- **응답 지연**: 결제사 응답을 못 받으면 실패로 처리하지 않고 번호를 잡아 둔 채 결과를 다시 조회합니다. 남아 있으면 관리자 **주문**에서 **결과 확인**을 누르세요.
- **보관함**: 입고일은 개봉한 날이고, 3개월 뒤 같은 날까지 보관합니다. 14일 이하로 남으면 만료 임박입니다. 만료된 카드는 배송 신청만 막히고 기록은 지워지지 않습니다.
- **보안**: 로그인 쿠키 서명, 서버에서 권한과 입력값 확인, 다른 사이트의 요청 차단, 관리자 로그인 시도 제한. 생년월일과 카드번호는 저장하지 않습니다.
- **갱신 간격**: 현황판 3초, 상세 6초, 메인 15초입니다. Netlify 사용량을 줄이려면 각 화면 파일의 `interval`을 늘리세요.
