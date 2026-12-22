// 휴대폰 본인확인 연동 지점. 다른 인증사로 바꾸려면 아래 두 함수를 가진 파일을 만들어 여기에 등록하세요.
//   clientParams(settings, requestId)        브라우저 인증창에 넘길 공개 값
//   verify(settings, requestId, testOutcome) 인증사 서버에서 결과를 직접 조회
//     성공: { ok: true, birthDate: 'YYYY-MM-DD' }
//     실패: { ok: false, reason: 'cancelled' | 'failed' | 'error' }
// 브라우저가 보낸 성공 여부는 믿지 않고, 반드시 서버에서 조회한 결과만 사용합니다.
// 화면 쪽 인증창 호출은 public/js/lib/providers.js 에 있습니다.
import * as portone from './portone.mjs';
import * as test from './test.mjs';

const adapters = { test, portone };
export const adultAdapter = (settings) => adapters[settings.adult] || null;
