// 테스트용 임시 저장소와 요청 도구
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startLocalBlobs } from '../scripts/local-blobs.mjs';

// 테스트에서만 쓰는 가짜 값입니다.
export const FAKE = { SESSION_SECRET: 'FAKE-session-value-for-tests-only-not-real', ADMIN_PASSWORD: 'FAKE.only-For+Tests=92' };

export async function startApp(env = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'bbum-'));
  const stop = await startLocalBlobs(dir);
  for (const k of Object.keys(process.env)) if (/^(APP_MODE|SESSION_|ADMIN_|SITE_URL|GOOGLE_|ADULT_|PORTONE_|PAYMENT_|TOSS_|SHEET_)/.test(k)) delete process.env[k];
  Object.assign(process.env, { APP_MODE: 'test', ...FAKE }, env);
  const { default: handle } = await import('../netlify/functions/api.mjs');

  function client(ip = '127.0.0.1') {
    const jar = new Map();
    return async (method, path, body, headers = {}) => {
      const res = await handle(new Request(`https://shop.test${path}`, {
        method,
        headers: { origin: 'https://shop.test', 'content-type': 'application/json', cookie: [...jar].map((c) => c.join('=')).join('; '), ...headers },
        body: method === 'GET' ? undefined : JSON.stringify(body || {}),
      }), { ip, deploy: { context: 'production' } });
      for (const c of res.headers.getSetCookie()) {
        const [pair] = c.split(';');
        jar.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1));
      }
      const type = res.headers.get('content-type') || '';
      return { status: res.status, headers: res.headers, data: type.includes('json') ? await res.json() : await res.arrayBuffer() };
    };
  }
  async function buyer(name) {
    const call = client();
    await call('POST', '/api/auth/test', { name });
    await call('POST', '/api/consent', { terms: true, privacy: true });
    const { data } = await call('POST', '/api/adult/start');
    await call('POST', '/api/adult/complete', { requestId: data.requestId, testOutcome: 'adult' });
    return call;
  }
  async function admin() {
    const call = client();
    await call('POST', '/api/admin/login', { password: FAKE.ADMIN_PASSWORD });
    return call;
  }
  return { client, buyer, admin, stop: async () => { await stop(); await rm(dir, { recursive: true, force: true }); } };
}

let count = 0;
export const newOrder = (extra = {}) => ({ slug: 'pikachu-200', qty: 1, unitPrice: 62900, numbers: [], requestKey: `request-key-${String((count += 1)).padStart(8, '0')}`, ...extra });

export async function pay(call, order, result = 'paid') {
  const { data } = await call('POST', `/api/orders/${order.id}/pay`, { method: 'CARD', agree: true });
  return call('POST', '/api/payments/confirm', { paymentKey: `test_${result}_1`, pgOrderId: data.pgOrderId, amount: order.amount });
}
