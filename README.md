# 뿜카드 오리파 홈페이지 (Netlify 최소 버전)

정적 페이지 + Netlify Functions, DB 없이 시작하는 버전입니다.
회원가입/로그인/결제/성인인증은 연동 전 자리만 표시했고, 1:1 문의 폼은
연동 전이라 입력 내용을 저장하지 않고 "준비 중" 안내를 반환합니다.

## 구성
- `index.html` 메인 + 오리파 목록
- `oripa.html?id=pikachu` 피카츄 오리파 상세 (200구, 1구 62,900원, 힛 10장, 라스트원)
- `oripa.html?id=eevee` 이브이 테스트 오리파 (100구, 1구 39,900원, 힛 5장 예시)
- `faq.html` 자주 묻는 질문
- `inquiry.html` 1:1 문의 폼
- `login.html` 구글 로그인 준비 안내 (연동 전)
- `terms.html` / `privacy.html` / `refund.html` 약관·개인정보·취소환불
- `assets/data.js` 오리파 데이터 (힛 이름만, 카드 개별 가격 없음)
- `netlify/functions/inquiry.js` 문의 접수 함수 자리
- `netlify.toml` 배포 설정

## 배포 방법 1: 드래그앤드롭 (가장 쉬움)
1. Netlify 대시보드(https://app.netlify.com)에 로그인합니다. (뿜카드 팀, Free)
2. Sites 화면에서 이 폴더(`oripa-site`) 전체를 드래그앤드롭합니다.
   - 주의: 폴더 안 파일이 아니라 폴더 자체를 올리거나, 폴더를 zip으로 압축해 올립니다.
3. 배포가 끝나면 `https://무작위이름.netlify.app` 주소가 생깁니다.
4. Site configuration > Change site name에서 이름을 바꾸면
   `https://바꾼이름.netlify.app` 주소로 쓸 수 있습니다. (예: bbumcard)
5. 수정 후 다시 올릴 때는 Deploys 탭에 폴더를 다시 드래그앤드롭합니다.

## 배포 방법 2: Netlify CLI
```bash
npm install -g netlify-cli
cd ~/workspace/oripa-site
netlify login
netlify deploy --prod --dir .
```
처음 실행하면 새 사이트를 만들지 기존 사이트에 연결할지 묻습니다.
Functions까지 로컬에서 테스트하려면 `netlify dev`를 실행합니다.

## 배포 후 체크
- [ ] 메인, 피카츄/이브이 상세, FAQ, 문의, 약관 페이지가 열리는지
- [ ] 모바일에서 가로 스크롤이 없는지
- [ ] 문의 폼 제출 시 "연동 준비 중" 안내가 뜨는지 (저장 안 됨)
- [ ] 사이트 이름 변경 후 최종 주소 확정

## 실제 판매 전 남은 연동
- [ ] 사업자 정보 하단 표기 채우기 (상호/대표자/사업자등록번호/통신판매업 신고번호/주소/연락처/이메일)
- [ ] 구글 로그인 OAuth 연동 (승인된 출처·리디렉션 URI에 최종 주소 등록)
- [ ] 성인인증(본인인증) 업체 계약·연동
- [ ] 토스페이먼츠 결제 연동 (번호 선점 중복 방지 포함), 카카오페이는 이후
- [ ] DB 연결: 회원/주문/번호 상태(판매=초록, 개봉=노랑)/힛 토글/보관함/문의
- [ ] 문의 접수 저장 또는 운영자 메일 발송 연동
- [ ] OBS 현황판 주소를 새 홈페이지 표시 화면으로 교체
- [ ] 이브이 테스트 오리파 제거, 배송비 정책·방송 일시 확정
- [ ] 토스에 무료 주소(netlify.app)로 가맹 심사 가능한지 확인, 필요하면 도메인 연결
