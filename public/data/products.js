// 판매 상품 목록. 상품을 추가하려면 { } 묶음을 하나 더 넣으세요.
// price 는 1구 구매 가격입니다. 힛 카드의 시세나 가격은 어디에도 적지 않습니다.
import hits from './hits.js';

export default [
  {
    slug: 'pikachu-200',
    name: '피카츄 오리파',
    summary: '200구 구성, 번호 하나에 한 구씩이에요.',
    price: 62900,
    // 번호 1~total 이 스마트스토어 옵션 1~total 과 그대로 대응됩니다(옵션별 재고 1개).
    total: 200,
    maxPerOrder: 10, // 한 번에 살 수 있는 최대 수량
    status: 'open', // open: 판매 중, scheduled: 판매 예정, closed: 판매 종료
    image: '', // 예: '/images/pikachu.jpg' (public/images 폴더에 파일을 넣으세요)
    hits: hits['pikachu-200'],
    rest: '나머지 190구는 일판 스톰에메랄다 1팩',
    lastOne: '메가리자몽 UPC + PSA10 100덱 연번 세트',
  },
];
