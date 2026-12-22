// 판매 상품 목록. 상품을 추가하려면 { } 묶음을 하나 더 넣으세요.
// 구글 시트를 연결하면 첫 상품의 이름, 가격, 전체 구 수, 힛 카드 이름은 시트 값이 우선이고, 여기 값은 시트를 못 읽을 때의 기본값입니다.
// price 는 1구 구매 가격입니다. 이 파일은 방문자에게 공개되므로 힛 카드의 금액은 적지 않습니다.
import hits from './hits.js';

export default [
  {
    slug: 'pikachu-200',
    name: '피카츄 오리파',
    summary: '번호 하나에 한 구씩 열어요.',
    price: 62900,
    total: 200, // 전체 구 수. 번호는 1번부터 이 숫자까지이고 번호마다 1개씩입니다.
    maxPerOrder: 10, // 한 번에 살 수 있는 최대 수량
    status: 'open', // open: 판매 중, scheduled: 판매 예정, closed: 판매 종료
    image: '', // 비우면 직접 그린 카드 그림이 나옵니다. 사진을 쓰려면 예: '/images/pikachu.jpg' (public/images 폴더에 파일을 넣으세요)
    hits: hits['pikachu-200'],
    rest: '스톰에메랄다 1팩(일본판)', // 힛 카드를 뺀 나머지 구에 들어가는 상품
    lastOne: '메가리자몽 UPC + PSA10 100덱 연번 세트', // 마지막 구를 구매한 분께 드리는 상품. 없으면 ''
  },
];
