# 전체 파일 목록

| 경로 | 역할 |
|---|---|
| [`netlify.toml`](netlify.toml) | Netlify 배포 설정(배포 폴더, 함수, 주소 처리, 보안 헤더) |
| [`package.json`](package.json) | 실행 명령과 사용하는 패키지 |
| [`package-lock.json`](package-lock.json) | 패키지 버전 고정(자동 생성) |
| [`.env.example`](.env.example) | 환경변수 견본. 복사해서 .env 로 사용 |
| [`.gitignore`](.gitignore) | GitHub 에 올리지 않을 파일 목록 |
| [`README.md`](README.md) | 실행, 배포, 환경변수, 연동 안내 |
| [`FILES.md`](FILES.md) | 이 파일 목록 |
| [`public/index.html`](public/index.html) | 모든 화면의 시작 HTML |
| [`public/css/style.css`](public/css/style.css) | 전체 디자인(브랜드 색, 배너, 카드 효과, 버튼, 배지, 표, 폼, 번호판, 현황판, 모바일) |
| [`public/images/favicon.svg`](public/images/favicon.svg) | 브라우저 탭 아이콘 |
| [`public/data/site.js`](public/data/site.js) | 사업자 정보, 채널 주소, 방송 안내, 보관 기간 등 공통 설정 |
| [`public/data/products.js`](public/data/products.js) | 상품 기본값, 190구 구성, 라스트원 상품(시트를 못 읽을 때 사용, 금액 없음) |
| [`public/data/shipping.js`](public/data/shipping.js) | 배송비와 제주·도서 우편번호, 배송비 계산 |
| [`public/data/hits.js`](public/data/hits.js) | 힛 카드 이름 기본값 |
| [`public/data/policies/terms.js`](public/data/policies/terms.js) | 이용약관 본문 |
| [`public/data/policies/privacy.js`](public/data/policies/privacy.js) | 개인정보처리방침 본문 |
| [`public/data/policies/refund.js`](public/data/policies/refund.js) | 환불·취소 정책 본문 |
| [`public/js/app.js`](public/js/app.js) | 화면 전환, 머리말·꼬리말, ?display=1 판별 |
| [`public/js/lib/art.js`](public/js/lib/art.js) | 직접 그린 카드 그림, 별 무늬, 로고 표시(SVG) |
| [`public/js/lib/api.js`](public/js/lib/api.js) | 서버 요청과 로그인 상태 |
| [`public/js/lib/catalog.js`](public/js/lib/catalog.js) | 상품 정보 불러오기(서버 값, 실패하면 기본값) |
| [`public/js/lib/board.js`](public/js/lib/board.js) | 번호판 표시와 자동 갱신(상세, 관리자, 현황판 공용) |
| [`public/js/lib/html.js`](public/js/lib/html.js) | 안전한 HTML 조각 만들기 |
| [`public/js/lib/providers.js`](public/js/lib/providers.js) | 결제창·본인인증창 호출(연동 교체 지점) |
| [`public/js/lib/ui.js`](public/js/lib/ui.js) | 배지, 알림, 날짜·금액 표시 |
| [`public/js/pages/home.js`](public/js/pages/home.js) | 메인 |
| [`public/js/pages/product.js`](public/js/pages/product.js) | 오리파 상세, 수량·번호 선택 |
| [`public/js/pages/login.js`](public/js/pages/login.js) | 로그인·회원가입 |
| [`public/js/pages/verify.js`](public/js/pages/verify.js) | 약관 동의, 성인인증 진행·실패·재시도 |
| [`public/js/pages/checkout.js`](public/js/pages/checkout.js) | 주문 확인, 결제 수단 선택 |
| [`public/js/pages/pay.js`](public/js/pages/pay.js) | 테스트 결제창, 결제 성공·실패 처리 |
| [`public/js/pages/orders.js`](public/js/pages/orders.js) | 주문 내역, 결제 결과 |
| [`public/js/pages/vault.js`](public/js/pages/vault.js) | 보관함, 배송 신청 |
| [`public/js/pages/inquiries.js`](public/js/pages/inquiries.js) | 1:1 문의 작성, 목록, 상세·답변 |
| [`public/js/pages/policy.js`](public/js/pages/policy.js) | 약관·개인정보·환불 화면 |
| [`public/js/pages/display.js`](public/js/pages/display.js) | OBS 방송 현황판 |
| [`public/js/pages/admin.js`](public/js/pages/admin.js) | 관리자(번호, 시트·이득구간, 주문, 배송, 문의, 설정 상태) |
| [`netlify/functions/api.mjs`](netlify/functions/api.mjs) | 서버 입구. /api 주소별 연결 |
| [`server/settings.mjs`](server/settings.mjs) | 환경변수 확인, 운영·테스트 구분 |
| [`server/store.mjs`](server/store.mjs) | 데이터 저장(Netlify Blobs)과 저장 구조 설명 |
| [`server/secrets.mjs`](server/secrets.mjs) | 관리자 비밀번호와 세션 비밀값 규칙 |
| [`server/log.mjs`](server/log.mjs) | 오류 기록(키와 개인정보 가림) |
| [`server/http.mjs`](server/http.mjs) | 오류, 입력 검증, 쿠키, 출처 확인, API 보안 헤더 |
| [`server/time.mjs`](server/time.mjs) | 한국 시간 날짜, 보관 기간, 만 나이 계산 |
| [`server/auth.mjs`](server/auth.mjs) | 로그인 쿠키, 구글 로그인, 관리자 로그인 |
| [`server/adult.mjs`](server/adult.mjs) | 약관 동의와 성인인증 상태 |
| [`server/sheet.mjs`](server/sheet.mjs) | 구글 시트 읽기, 값 확인, 마지막 값 보관 |
| [`server/catalog.mjs`](server/catalog.mjs) | 상품 정보 합치기, 방문자에게 보낼 항목 고르기 |
| [`server/profit.mjs`](server/profit.mjs) | 이득구간 계산(관리자 전용) |
| [`server/board.mjs`](server/board.mjs) | 번호별 판매·개봉 상태와 예약 |
| [`server/orders.mjs`](server/orders.mjs) | 오리파·배송비 주문, 결제 승인, 취소, 환불 |
| [`server/vault.mjs`](server/vault.mjs) | 보관함, 배송비 계산과 배송 신청 |
| [`server/inquiries.mjs`](server/inquiries.mjs) | 1:1 문의, 첨부, 답변 |
| [`server/admin.mjs`](server/admin.mjs) | 관리자 번호 변경과 목록 |
| [`server/adapters/adult/index.mjs`](server/adapters/adult/index.mjs) | 인증사 연결 규칙(연동 교체 지점) |
| [`server/adapters/adult/portone.mjs`](server/adapters/adult/portone.mjs) | 포트원 본인인증 |
| [`server/adapters/adult/test.mjs`](server/adapters/adult/test.mjs) | 테스트 성인인증 |
| [`server/adapters/payment/index.mjs`](server/adapters/payment/index.mjs) | 결제사 연결 규칙(연동 교체 지점) |
| [`server/adapters/payment/toss.mjs`](server/adapters/payment/toss.mjs) | 토스페이먼츠 결제 |
| [`server/adapters/payment/test.mjs`](server/adapters/payment/test.mjs) | 테스트 결제 |
| [`google-sheet/bbumcard-sheet-template.xlsx`](google-sheet/bbumcard-sheet-template.xlsx) | 구글 시트 템플릿(설정, 힛카드, 계산 탭) |
| [`google-sheet/Code.gs`](google-sheet/Code.gs) | 시트에 붙이는 스크립트(보호, 서버에 값 전달) |
| [`sample-data/sample.mjs`](sample-data/sample.mjs) | 예시 판매·개봉·보관함·문의 데이터 |
| [`sample-data/seed.mjs`](sample-data/seed.mjs) | 예시 데이터를 테스트 저장소에 넣기 |
| [`scripts/dev.mjs`](scripts/dev.mjs) | 내 컴퓨터용 실행 서버 |
| [`scripts/make-secrets.mjs`](scripts/make-secrets.mjs) | 강한 비밀번호와 비밀값 만들기 |
| [`scripts/check-env.mjs`](scripts/check-env.mjs) | 배포할 때 빠진 환경변수 이름 알리기 |
| [`scripts/local-blobs.mjs`](scripts/local-blobs.mjs) | 내 컴퓨터용 데이터 저장소 |
| [`tests/helpers.mjs`](tests/helpers.mjs) | 테스트 공통 도구 |
| [`tests/shop.test.mjs`](tests/shop.test.mjs) | 주문·결제·보관함·문의·관리자 테스트 |
| [`tests/sheet.test.mjs`](tests/sheet.test.mjs) | 시트 연동, 이득구간, 금액 비공개 테스트 |
| [`tests/security.test.mjs`](tests/security.test.mjs) | 보안 테스트(비밀번호, 잠금, 위조 요청, 권한, 첨부, 비밀값 검사) |
| [`tests/rules.test.mjs`](tests/rules.test.mjs) | 가격·확률 미표시, 날짜, 연동 규칙 테스트 |
