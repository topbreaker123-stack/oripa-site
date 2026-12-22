// 화면 확인용 예시 데이터. npm run dev:sample 로 실행할 때 내 컴퓨터의 테스트 저장소에만 들어갑니다.
// 실제 판매 기록이나 카드 이름이 아닙니다.
const day = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * day).toISOString();

export const member = { name: '테스트회원' };

// 번호판: 스마트스토어 판매분과 개봉분
export const smartstoreSold = [3, 8, 14, 21, 22, 37, 45, 58, 63, 77, 90, 101, 118, 126, 133, 149, 156, 172, 185, 199];
export const smartstoreOpened = [5, 12, 30, 41, 66, 84, 109, 140, 167, 190];

// 회원 보관함: 상태마다 하나씩
export const memberNumbers = [
  { number: 7, state: 'opened', openedAt: ago(5), result: '[예시 카드 A]' },
  { number: 18, state: 'opened', openedAt: ago(82), result: '[예시 카드 B]' },
  { number: 27, state: 'opened', openedAt: ago(120), result: '[예시 카드 C]' },
  { number: 52, state: 'sold' },
];

export const inquiries = [
  { category: '보관함·배송', title: '배송은 언제 시작하나요?', content: '보관함에서 신청하면 며칠 뒤에 출발하는지 궁금해요.', answer: '[예시 답변] 신청 순서대로 보내 드려요.' },
  { category: '주문·결제', title: '번호를 바꿀 수 있나요?', content: '결제하기 전에 다른 번호로 바꾸고 싶어요.', answer: null },
];
