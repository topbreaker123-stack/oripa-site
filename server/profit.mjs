// 이득구간 계산(내부용). 관리자 화면에만 쓰고, 공개 주소의 응답에는 넣지 않습니다.
// 구글 시트의 '계산' 탭과 같은 방식입니다.
//   손익분기 횟수   카드 금액 ÷ 1구 가격 (소수 둘째 자리까지, 버림)
//   이득 최대 횟수  쓴 총액이 카드 금액보다 적은 마지막 횟수
export function profit(amount, price) {
  if (!Number.isInteger(amount) || amount < 1 || !Number.isInteger(price) || price < 1) return null;
  const maxDraws = Math.floor((amount - 1) / price);
  const spent = maxDraws * price;
  return {
    breakEven: Math.floor((amount * 100) / price) / 100,
    maxDraws,
    spent,
    gap: amount - spent,
    evenAt: amount % price === 0 ? amount / price : null, // 딱 나누어떨어질 때 본전이 되는 횟수
  };
}
