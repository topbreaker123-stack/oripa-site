// 결제사 연동 지점. 다른 PG 로 바꾸려면 아래 네 함수를 가진 파일을 만들어 여기에 등록하세요.
//   clientParams(settings, order) 브라우저 결제창에 넘길 공개 값
//   confirm(settings, payment)    결제 승인. { result: 'paid' | 'failed' | 'unknown', code?, message?, method? }
//   lookup(settings, payment)     결과 조회. confirm 과 같고, 아직 승인 전이면 { result: 'ready' }
//   cancel(settings, payment)     전액 취소. { result: 'cancelled' | 'failed' | 'unknown', message? }
// payment = { paymentKey, pgOrderId, amount }
// 응답을 못 받았으면 'failed' 가 아니라 'unknown' 을 돌려주세요. 실제로는 결제됐을 수 있습니다.
// 화면 쪽 결제창 호출은 public/js/lib/providers.js 에 있습니다.
import * as test from './test.mjs';
import * as toss from './toss.mjs';

const adapters = { test, toss };
export const paymentAdapter = (settings) => adapters[settings.payment] || null;
