import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import products from '../public/data/products.js';
import { shippingFee } from '../public/data/shipping.js';
import * as portone from '../server/adapters/adult/portone.mjs';
import * as toss from '../server/adapters/payment/toss.mjs';
import { safeNext } from '../server/http.mjs';
import { readSettings } from '../server/settings.mjs';
import { addMonthsEnd, daysLeft, fullAge, kstDate } from '../server/time.mjs';
import { viewItem } from '../server/vault.mjs';

test('상품 구성: 피카츄 오리파 200구 62,900원, 힛 카드 10장은 이름만', () => {
  const [p] = products;
  assert.deepEqual([p.name, p.total, p.price, p.hits.length], ['피카츄 오리파', 200, 62900, 10]);
  assert.ok(p.hits.every((h) => typeof h === 'string' && !/\d[\d,]*\s*원|₩/.test(h)));
});

test('화면 코드와 데이터에 확률·시세 문구가 없다', async () => {
  const files = (await readdir('public', { recursive: true })).filter((f) => /\.(js|html)$/.test(f));
  for (const f of files) {
    const code = (await readFile(`public/${f}`, 'utf8')).replace(/\/\/ .*$/gm, '');
    assert.doesNotMatch(code, /확률|당첨률|시세|감정가/, f);
  }
});

test('배송비: 기본 3,000원, 제주·도서 지역은 5,000원 추가', () => {
  const fee = (...a) => shippingFee(...a).amount;
  assert.deepEqual([fee('04524'), fee('63000'), fee('63644'), fee('63645'), fee('40200'), fee('59790'), fee('59791')], [3000, 8000, 8000, 3000, 8000, 8000, 3000]);
  assert.equal(fee('04524', '제주특별자치도 제주시'), 8000);
  assert.equal(fee('', ''), 3000);
});

test('약관에 배송비와 CCTV 안내가 있고, 넣지 않기로 한 문구와 초안 표시가 없다', async () => {
  const banned = new RegExp(['위', '탁|미성', '년'].join(''));
  for (const name of ['terms', 'privacy', 'refund']) {
    const { default: doc } = await import(`../public/data/policies/${name}.js`);
    const text = JSON.stringify(doc.sections);
    assert.equal(doc.draft, '');
    assert.match(text, /CCTV 영상을 공개할 수 있습니다/);
    assert.doesNotMatch(text, /\[[^\]"]*입력\]/);
    if (name !== 'privacy') assert.match(text, /policy\.shippingFee/);
  }
  const files = (await readdir('.', { recursive: true })).filter((f) => /^(public|server|netlify|sample-data|scripts|tests|google-sheet)\/.*\.(js|mjs|html|css|gs)$|^README\.md$/.test(f));
  for (const f of files) assert.doesNotMatch(await readFile(f, 'utf8'), banned, f);
});

test('보관 기간은 한국 날짜 기준 3개월이다', () => {
  assert.equal(kstDate(addMonthsEnd('2026-12-23T12:00:00Z', 3)), '2027-03-23');
  assert.equal(kstDate(addMonthsEnd('2026-11-30T03:00:00Z', 3)), '2027-02-28');
  assert.equal(kstDate(addMonthsEnd('2026-12-23T15:30:00Z', 3)), '2027-03-24');
  const expiresAt = addMonthsEnd('2026-12-23T12:00:00Z', 3);
  const at = (now) => viewItem({ status: 'stored', expiresAt }, Date.parse(now)).status;
  assert.equal(daysLeft(expiresAt, Date.parse('2027-03-23T14:00:00Z')), 0);
  assert.equal(at('2027-03-08T00:00:00Z'), 'stored');
  assert.equal(at('2027-03-09T00:00:00Z'), 'soon');
  assert.equal(at('2027-03-23T14:59:00Z'), 'soon');
  assert.equal(at('2027-03-23T15:01:00Z'), 'expired');
});

test('만 나이는 생일 당일부터 올라간다', () => {
  const now = Date.parse('2026-12-23T00:00:00+09:00');
  assert.equal(fullAge('2007-12-23', now), 19);
  assert.equal(fullAge('2007-12-24', now), 18);
});

test('로그인 뒤 이동은 우리 사이트 안으로만 한다', () => {
  assert.equal(safeNext('/vault?a=1'), '/vault?a=1');
  for (const bad of ['//evil.test', '/\\evil.test', 'https://evil.test', '/\t/evil.test', undefined]) assert.equal(safeNext(bad), '/');
});

test('운영 모드에서는 테스트 기능과 테스트 키가 켜지지 않는다', () => {
  const live = readSettings({ APP_MODE: 'live', PAYMENT_PROVIDER: 'test', ADULT_PROVIDER: 'test' });
  assert.deepEqual([live.payment, live.adult, live.testLogin, live.storeName], [null, null, false, 'bbum-live']);
  const toss = { PAYMENT_PROVIDER: 'toss', TOSS_CLIENT_KEY: 'test_ck_1', TOSS_SECRET_KEY: 'test_sk_1' };
  assert.equal(readSettings(toss).payment, null);
  assert.equal(readSettings({ ...toss, APP_MODE: 'test' }).payment, 'toss');
  assert.equal(readSettings({ ...toss, TOSS_CLIENT_KEY: 'live_ck_1', TOSS_SECRET_KEY: 'live_sk_1' }).payment, 'toss');
  assert.equal(readSettings({}, 'deploy-preview').storeName, 'bbum-preview-live');
});

async function withFetch(replies, job) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const [status, body] = replies.shift();
    if (!status) throw new Error('timeout');
    return new Response(JSON.stringify(body), { status });
  };
  try { return { value: await job(), calls }; } finally { globalThis.fetch = real; }
}

test('토스페이먼츠: 승인, 거절, 응답 없음을 구분한다', async () => {
  const settings = { toss: { secretKey: 'sk' } };
  const payment = { paymentKey: 'pk', pgOrderId: 'bb1-1', amount: 62900 };
  const done = { status: 'DONE', orderId: 'bb1-1', totalAmount: 62900, method: '카드', paymentKey: 'pk' };
  const run = (...replies) => withFetch(replies, () => toss.confirm(settings, payment));
  const paid = await run([200, done]);
  assert.equal(paid.value.result, 'paid');
  assert.equal(paid.calls[0].url, 'https://api.tosspayments.com/v1/payments/confirm');
  assert.equal(paid.calls[0].init.headers.Authorization, `Basic ${Buffer.from('sk:').toString('base64')}`);
  assert.deepEqual(JSON.parse(paid.calls[0].init.body), { paymentKey: 'pk', orderId: 'bb1-1', amount: 62900 });
  assert.equal((await run([400, { code: 'REJECT_CARD_COMPANY', message: '거절' }])).value.result, 'failed');
  assert.equal((await run([0], [0])).value.result, 'unknown');
  assert.equal((await run([0], [200, done])).value.result, 'paid');
  assert.equal((await run([400, { code: 'ALREADY_PROCESSED_PAYMENT' }], [200, done])).value.result, 'paid');
  assert.equal((await run([200, { ...done, totalAmount: 1 }])).value.result, 'unknown');
});

test('포트원: 서버에서 조회한 결과만 인정하고 운영 모드에서는 테스트 채널을 거절한다', async () => {
  const settings = { mode: 'live', portone: { storeId: 's', secret: 'k' } };
  const verified = (type) => ({ status: 'VERIFIED', channel: { type }, verifiedCustomer: { birthDate: '1990-01-01' } });
  const run = (...reply) => withFetch([reply], () => portone.verify(settings, 'adult-1')).then((r) => r.value);
  assert.deepEqual(await run(200, verified('LIVE')), { ok: true, birthDate: '1990-01-01' });
  assert.equal((await run(200, verified('TEST'))).ok, false);
  assert.equal((await run(200, { status: 'FAILED' })).reason, 'failed');
  assert.equal((await run(200, { status: 'READY' })).reason, 'cancelled');
  assert.equal((await run(500, {})).reason, 'error');
});
