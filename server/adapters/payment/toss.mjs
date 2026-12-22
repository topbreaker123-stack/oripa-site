// 토스페이먼츠 결제창(SDK v2, API 개별 연동 키) 연동
const API = 'https://api.tosspayments.com/v1/payments';

async function call(settings, path, { body, idempotencyKey } = {}) {
  const headers = { Authorization: `Basic ${Buffer.from(`${settings.toss.secretKey}:`).toString('base64')}` };
  if (body) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  try {
    const res = await fetch(`${API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  } catch (error) {
    console.error('toss request failed', path.split('/')[1], error.name);
    return { status: 0, data: {} };
  }
}

function fromPayment(data, payment) {
  if (data.status === 'DONE') {
    const matches = data.orderId === payment.pgOrderId && data.totalAmount === payment.amount;
    if (!matches) console.error('toss payment mismatch', payment.pgOrderId);
    return matches ? { result: 'paid', method: data.method, paymentKey: data.paymentKey } : { result: 'unknown' };
  }
  if (['ABORTED', 'EXPIRED', 'CANCELED'].includes(data.status)) {
    return { result: 'failed', code: data.failure?.code || data.status, message: data.failure?.message || '결제가 완료되지 않았어요.' };
  }
  if (['READY', 'IN_PROGRESS'].includes(data.status)) return { result: 'ready' };
  return { result: 'unknown' };
}

export const clientParams = (settings) => ({ provider: 'toss', clientKey: settings.toss.clientKey });

export async function confirm(settings, payment) {
  const { status, data } = await call(settings, '/confirm', {
    body: { paymentKey: payment.paymentKey, orderId: payment.pgOrderId, amount: payment.amount },
    idempotencyKey: `confirm-${payment.pgOrderId}`,
  });
  if (status === 200) return fromPayment(data, payment);
  const retryable = status === 0 || status >= 500 || status === 409 || status === 429 || data.code === 'ALREADY_PROCESSED_PAYMENT';
  if (retryable) {
    const found = await lookup(settings, payment);
    return found.result === 'ready' ? { result: 'unknown' } : found;
  }
  return { result: 'failed', code: data.code || `HTTP_${status}`, message: data.message || '결제가 승인되지 않았어요.' };
}

export async function lookup(settings, payment) {
  const { status, data } = await call(settings, `/orders/${encodeURIComponent(payment.pgOrderId)}`);
  if (status === 200) return fromPayment(data, payment);
  return status === 404 ? { result: 'ready' } : { result: 'unknown' };
}

export async function cancel(settings, payment) {
  const { status, data } = await call(settings, `/${encodeURIComponent(payment.paymentKey)}/cancel`, {
    body: { cancelReason: '판매자 환불 처리' },
    idempotencyKey: `cancel-${payment.pgOrderId}`,
  });
  if ((status === 200 && data.status === 'CANCELED') || data.code === 'ALREADY_CANCELED_PAYMENT') return { result: 'cancelled' };
  if (status === 0 || status >= 500 || status === 409) return { result: 'unknown' };
  return { result: 'failed', message: data.message || '결제사에서 취소를 거절했어요.' };
}
