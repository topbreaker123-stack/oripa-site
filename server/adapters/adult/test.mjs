// 테스트 성인인증. APP_MODE=test 에서만 켜집니다. 화면에서 고른 결과를 그대로 돌려줍니다.
export const clientParams = (_settings, requestId) => ({ provider: 'test', requestId });

export async function verify(_settings, _requestId, outcome) {
  const thisYear = new Date().getFullYear();
  if (outcome === 'adult') return { ok: true, birthDate: `${thisYear - 30}-01-01` };
  if (outcome === 'minor') return { ok: true, birthDate: `${thisYear - 15}-01-01` };
  return { ok: false, reason: outcome === 'cancelled' ? 'cancelled' : 'failed' };
}
