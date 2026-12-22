// 테스트 결제. 돈이 오가지 않습니다. 테스트 결제창에서 고른 결과가 paymentKey 에 담겨 옵니다.
export const clientParams = () => ({ provider: 'test' });

export async function confirm(_settings, { paymentKey }) {
  if (paymentKey.startsWith('test_paid_')) return { result: 'paid', method: '테스트 결제' };
  if (paymentKey.startsWith('test_slow_')) return { result: 'unknown' };
  return { result: 'failed', code: 'TEST_DECLINED', message: '테스트로 만든 결제 거절이에요.' };
}

export async function lookup(_settings, { paymentKey }) {
  if (paymentKey.startsWith('test_slow_')) return { result: 'paid', method: '테스트 결제' };
  return { result: 'ready' };
}

export const cancel = async () => ({ result: 'cancelled' });
