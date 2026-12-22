import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { newOrder, pay, startApp } from './helpers.mjs';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());
const cells = async (call) => (await call('GET', '/api/board?slug=pikachu-200')).data.cells;

test('처음에는 200구가 모두 남아 있고 구매자 정보는 공개되지 않는다', async () => {
  const { data } = await app.client()('GET', '/api/board?slug=pikachu-200');
  assert.equal(data.cells, '-'.repeat(200));
  assert.deepEqual(Object.keys(data).sort(), ['cells', 'counts', 'name', 'price', 'rev', 'slug', 'total', 'updatedAt']);
});

test('로그인, 약관 동의, 성인인증 전에는 주문할 수 없다', async () => {
  const call = app.client();
  assert.equal((await call('POST', '/api/orders', newOrder())).data.error.code, 'LOGIN_REQUIRED');
  await call('POST', '/api/auth/test', { name: '미인증' });
  assert.equal((await call('POST', '/api/orders', newOrder())).data.error.code, 'CONSENT_REQUIRED');
  await call('POST', '/api/consent', { terms: true, privacy: true });
  assert.equal((await call('POST', '/api/orders', newOrder())).data.error.code, 'ADULT_REQUIRED');
  let start = (await call('POST', '/api/adult/start')).data;
  let me = (await call('POST', '/api/adult/complete', { requestId: start.requestId, testOutcome: 'minor' })).data;
  assert.deepEqual([me.adult.status, me.adult.reason], ['failed', 'under_age']);
  assert.equal((await call('POST', '/api/orders', newOrder())).data.error.code, 'ADULT_REQUIRED');
  assert.equal((await call('POST', '/api/adult/complete', { requestId: start.requestId, testOutcome: 'adult' })).status, 409);
  start = (await call('POST', '/api/adult/start')).data;
  me = (await call('POST', '/api/adult/complete', { requestId: start.requestId, testOutcome: 'adult' })).data;
  assert.equal(me.adult.status, 'verified');
});

test('결제하면 판매로 바뀌고, 개봉하면 보관함에 3개월 보관된다', async () => {
  const call = await app.buyer('구매자');
  const order = (await call('POST', '/api/orders', newOrder({ qty: 2, numbers: [10] }))).data;
  assert.equal(order.amount, 125800);
  assert.ok(order.numbers.includes(10));
  assert.equal((await cells(call))[9], 'r');
  assert.equal((await pay(call, order)).data.status, 'paid');
  assert.equal((await cells(call))[9], 's');

  const admin = await app.admin();
  const opened = await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [10], state: 'opened', result: '시험 카드' });
  assert.equal(opened.data.cells[9], 'o');
  const { items } = (await call('GET', '/api/vault')).data;
  const item = items.find((i) => i.number === 10);
  assert.deepEqual([item.cardName, item.status], ['시험 카드', 'stored']);
  assert.ok(item.daysLeft >= 89 && item.daysLeft <= 92);

  const address = { name: '홍길동', phone: '010-1234-5678', postcode: '04524', address1: '서울시 중구' };
  const waiting = items.find((i) => i.number !== 10);
  const ask = (items, extra) => call('POST', '/api/shipping', { items, ...address, requestKey: crypto.randomUUID(), ...extra });
  const statusOf = async () => (await call('GET', '/api/vault')).data.items.find((i) => i.number === 10).status;
  assert.equal((await ask([item.id, waiting.id])).data.error.code, 'NOT_SHIPPABLE');
  // 배송비는 지역에 따라 서버가 계산하고, 결제가 끝나야 신청됩니다.
  assert.equal((await ask([item.id], { postcode: '63100', address1: '제주특별자치도 제주시' })).data.amount, 8000);
  assert.equal((await ask([item.id], { amount: 1 })).data.amount, 3000);
  const declined = (await ask([item.id])).data;
  assert.equal((await pay(call, declined, 'declined')).data.status, 'failed');
  assert.equal(await statusOf(), 'stored');
  const [one, two] = [(await ask([item.id])).data, (await ask([item.id])).data];
  assert.equal((await pay(call, one)).data.status, 'paid');
  assert.equal(await statusOf(), 'requested');
  const second = (await pay(call, two)).data;
  assert.deepEqual([second.status, second.failure.code], ['expired', 'OUT_OF_STOCK']);
  assert.equal((await ask([item.id])).data.error.code, 'NOT_SHIPPABLE');
  // 발송 전에는 배송비를 환불하고 카드를 보관함으로 되돌립니다.
  const { uid } = (await admin('GET', '/api/admin/shipping')).data[0];
  assert.equal((await admin('POST', '/api/admin/orders/refund', { uid, id: one.id })).data.status, 'refunded');
  assert.equal(await statusOf(), 'stored');
  assert.equal((await call('GET', '/api/vault')).data.shipping.length, 0);
  const last = (await ask([item.id])).data;
  assert.equal((await pay(call, last, 'slow')).data.status, 'confirming');
  assert.equal((await call('GET', `/api/orders/${last.id}`)).data.status, 'paid');
  assert.equal((await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [10], state: 'sold' })).data.error.code, 'SHIPPING');
  const request = (await admin('GET', '/api/admin/shipping')).data[0];
  await admin('POST', '/api/admin/shipping', { uid: request.uid, id: request.id, carrier: '택배', tracking: '1234' });
  assert.equal(await statusOf(), 'shipped');
  assert.equal((await admin('POST', '/api/admin/orders/refund', { uid, id: last.id })).data.error.code, 'SHIPPED');
});

test('여러 명이 같은 번호를 동시에 주문해도 한 명만 성공한다', async () => {
  const buyers = await Promise.all(Array.from({ length: 8 }, (_, i) => app.buyer(`동시${i}`)));
  const results = await Promise.all(buyers.map((call) => call('POST', '/api/orders', newOrder({ numbers: [77] }))));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.data.error?.code === 'NUMBER_TAKEN').length, 7);
});

test('같은 요청을 여러 번 보내도 주문과 결제는 한 번만 된다', async () => {
  const call = await app.buyer('중복');
  const body = newOrder({ numbers: [88] });
  const made = await Promise.all([1, 2, 3].map(() => call('POST', '/api/orders', body)));
  assert.equal(new Set(made.map((r) => r.data.id)).size, 1);
  const order = made[0].data;
  const first = (await call('POST', `/api/orders/${order.id}/pay`, { method: 'CARD', agree: true })).data;
  const second = (await call('POST', `/api/orders/${order.id}/pay`, { method: 'CARD', agree: true })).data;
  const confirm = (pgOrderId, key, amount = order.amount) => call('POST', '/api/payments/confirm', { paymentKey: key, pgOrderId, amount });
  assert.equal((await confirm(first.pgOrderId, 'test_paid_1')).data.error.code, 'OLD_ATTEMPT');
  assert.equal((await confirm(second.pgOrderId, 'test_paid_2', 100)).data.error.code, 'AMOUNT_MISMATCH');
  const both = await Promise.all([confirm(second.pgOrderId, 'test_paid_2'), confirm(second.pgOrderId, 'test_paid_2')]);
  assert.ok(both.every((r) => ['paid', 'confirming'].includes(r.data.status)));
  assert.equal((await confirm(second.pgOrderId, 'test_paid_2')).data.status, 'paid');
  assert.equal((await confirm(second.pgOrderId, 'test_paid_9')).data.error.code, 'DUPLICATE');
  assert.equal((await call('GET', '/api/vault')).data.items.length, 1);
});

test('결제 거절과 주문 취소는 번호를 풀고, 응답 지연은 번호를 잡아 둔다', async () => {
  const call = await app.buyer('복구');
  let order = (await call('POST', '/api/orders', newOrder({ numbers: [120] }))).data;
  assert.equal((await pay(call, order, 'declined')).data.status, 'failed');
  assert.equal((await cells(call))[119], '-');
  order = (await call('POST', '/api/orders', newOrder({ numbers: [120] }))).data;
  await call('POST', `/api/orders/${order.id}/cancel`);
  assert.equal((await cells(call))[119], '-');
  order = (await call('POST', '/api/orders', newOrder({ numbers: [120] }))).data;
  assert.equal((await pay(call, order, 'slow')).data.status, 'confirming');
  assert.equal((await cells(call))[119], 'r');
  const admin = await app.admin();
  assert.equal((await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [120], state: 'sold' })).data.error.code, 'PAYING');
  assert.equal((await call('POST', '/api/orders', newOrder({ numbers: [121] }))).data.error.code, 'PAYMENT_IN_PROGRESS');
  assert.equal((await call('GET', `/api/orders/${order.id}`)).data.status, 'paid');
  assert.equal((await cells(call))[119], 's');
});

test('결제 직전에 관리자가 판매로 바꾼 번호는 승인하지 않는다', async () => {
  const call = await app.buyer('경합');
  const admin = await app.admin();
  const order = (await call('POST', '/api/orders', newOrder({ numbers: [130] }))).data;
  const { data } = await call('POST', `/api/orders/${order.id}/pay`, { method: 'CARD', agree: true });
  await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [130], state: 'sold' });
  const done = await call('POST', '/api/payments/confirm', { paymentKey: 'test_paid_1', pgOrderId: data.pgOrderId, amount: order.amount });
  assert.deepEqual([done.data.status, done.data.failure.code], ['expired', 'OUT_OF_STOCK']);
  assert.equal((await cells(call))[129], 's');
});

test('남은 수량보다 많이 살 수 없다', async () => {
  const admin = await app.admin();
  const free = [...(await cells(admin))].flatMap((c, i) => (c === '-' ? [i + 1] : []));
  await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: free.slice(2), state: 'sold' });
  const call = await app.buyer('재고');
  assert.equal((await call('POST', '/api/orders', newOrder({ qty: 3 }))).data.error.code, 'OUT_OF_STOCK');
  assert.equal((await call('POST', '/api/orders', newOrder({ qty: 11 }))).status, 400);
  await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: free.slice(2), state: 'available' });
});

test('환불하면 번호가 풀리고 보관함에서 빠진다. 개봉한 뒤에는 막힌다', async () => {
  const call = await app.buyer('환불');
  const admin = await app.admin();
  const order = (await call('POST', '/api/orders', newOrder({ numbers: [150] }))).data;
  await pay(call, order);
  const { uid } = (await admin('GET', '/api/admin/orders')).data.find((o) => o.id === order.id);
  assert.equal((await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [150], state: 'available' })).data.error.code, 'SITE_ORDER');
  await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [150], state: 'opened' });
  assert.equal((await admin('POST', '/api/admin/orders/refund', { uid, id: order.id })).data.error.code, 'ALREADY_OPENED');
  await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [150], state: 'sold' });
  assert.equal((await admin('POST', '/api/admin/orders/refund', { uid, id: order.id })).data.status, 'refunded');
  assert.equal((await cells(call))[149], '-');
  assert.equal((await call('GET', '/api/vault')).data.items.length, 0);
});

test('문의는 본인만 보고, 이미지가 아닌 첨부는 거절한다', async () => {
  const call = await app.buyer('문의자');
  const other = await app.buyer('다른사람');
  const png = Buffer.from('89504e470d0a1a0a00', 'hex').toString('base64');
  const base = { category: '기타', title: '제목', content: '문의 내용이에요' };
  assert.equal((await call('POST', '/api/inquiries', { ...base, files: [{ name: 'a.png', data: Buffer.from('<script>').toString('base64') }] })).status, 400);
  const { id } = (await call('POST', '/api/inquiries', { ...base, files: [{ name: 'a.png', data: png }] })).data;
  const row = (await call('GET', `/api/inquiries/${id}`)).data;
  assert.equal((await call('GET', `/api/files/${row.files[0].id}`)).headers.get('content-type'), 'image/png');
  assert.equal((await other('GET', `/api/inquiries/${id}`)).status, 404);
  assert.equal((await other('GET', `/api/files/${row.files[0].id}`)).status, 404);
  const admin = await app.admin();
  const { uid } = (await admin('GET', '/api/admin/inquiries')).data.find((r) => r.id === id);
  await admin('POST', '/api/admin/inquiries', { uid, id, content: '답변이에요' });
  assert.equal((await call('GET', `/api/inquiries/${id}`)).data.answer.content, '답변이에요');
});

test('관리자 기능과 변경 요청은 권한과 출처를 확인한다', async () => {
  const call = await app.buyer('일반');
  for (const path of ['board?slug=pikachu-200', 'orders', 'shipping', 'inquiries', 'status', 'sheet']) {
    assert.equal((await call('GET', `/api/admin/${path}`)).status, 401);
  }
  assert.equal((await call('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [1], state: 'sold' })).status, 401);
  assert.equal((await call('POST', '/api/auth/logout', {}, { origin: 'https://evil.test' })).status, 403);
});
