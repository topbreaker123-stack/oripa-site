// 보안 테스트: 비밀번호 규칙, 잠금, 세션, 위조 요청, 남의 정보 보기, 첨부, 오류 기록, 비밀값 검사
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { html } from '../public/js/lib/html.js';
import { makePassword, makeSecret } from '../scripts/make-secrets.mjs';
import { redact } from '../server/log.mjs';
import { passwordProblem, sessionSecretProblem } from '../server/secrets.mjs';
import { readSettings } from '../server/settings.mjs';
import { FAKE, newOrder, pay, startApp } from './helpers.mjs';

let app;
let routes;
before(async () => {
  app = await startApp();
  const source = await readFile('netlify/functions/api.mjs', 'utf8');
  routes = [...source.matchAll(/^ {2}'(GET|POST) (\/api\/[^']+)'/gm)].map(([, method, path]) => [method, path.replace(':id', 'x')]);
});
after(() => app.stop());

async function withEnv(patch, job) {
  const saved = Object.fromEntries(Object.keys(patch).map((k) => [k, process.env[k]]));
  Object.assign(process.env, patch);
  try { return await job(); } finally {
    for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

test('짧거나 흔한 관리자 비밀번호는 거부하고, 만들어 준 값은 통과한다', async () => {
  const weak = ['', 'admin', 'password', '1234', 'Short1!', 'Password123456789!', '@dm1n-Kx82vTq-Zz9w', 'aaaaaaaaaaaaaaaaA1!', 'Kx9!vT1234qPwZ7m#', 'onlylowercaseletters', 'BbumCard-2026-Xy!z', '관리자-Kx82vTq-Zz9wQ'];
  for (const value of weak) assert.notEqual(passwordProblem(value), '', value);
  for (let i = 0; i < 50; i += 1) assert.equal(passwordProblem(makePassword()), '');
  assert.equal(sessionSecretProblem(makeSecret(), makePassword()), '');
  for (const value of ['admin', '1234', 'password1234']) {
    await withEnv({ ADMIN_PASSWORD: value }, async () => {
      const res = await app.client('9.0.0.1')('POST', '/api/admin/login', { password: value });
      assert.deepEqual([res.status, res.data.error.code], [503, 'NOT_CONFIGURED']);
      assert.equal(res.headers.getSetCookie().length, 0);
    });
  }
});

test('SESSION_SECRET 이 없거나 약하면 로그인이 잠기지만, 현황판은 열린다', async () => {
  for (const value of ['', 'short', 'a'.repeat(40)]) {
    await withEnv({ SESSION_SECRET: value }, async () => {
      assert.equal((await app.client('9.0.0.2')('POST', '/api/admin/login', { password: FAKE.ADMIN_PASSWORD })).status, 503);
      assert.equal((await app.client('9.0.0.2')('POST', '/api/auth/test', { name: '회원' })).status, 503);
      assert.equal((await app.client()('GET', '/api/board?slug=pikachu-200')).status, 200);
      assert.equal((await app.client()('GET', '/api/products')).status, 200);
    });
  }
});

test('빠진 환경변수는 이름을 알려 주고, 값은 어디에도 담지 않는다', () => {
  const missing = readSettings({}).problems.join('\n');
  for (const name of ['ADMIN_PASSWORD', 'SESSION_SECRET', 'GOOGLE_CLIENT_ID', 'PORTONE_', 'TOSS_', 'SHEET_SCRIPT_URL']) assert.ok(missing.includes(name), name);
  const weak = readSettings({ ADMIN_PASSWORD: 'hunter2hunter2', SESSION_SECRET: 'tiny-value', SHEET_SCRIPT_TOKEN: 'tok-value' }).problems.join('\n');
  assert.doesNotMatch(weak, /hunter2|tiny-value|tok-value/);
});

test('관리자 비밀번호를 5번 틀리면 맞는 비밀번호도 잠기고, 다른 접속 주소는 영향이 없다', async () => {
  const guess = app.client('9.0.0.3');
  const tries = await Promise.all(Array.from({ length: 12 }, () => guess('POST', '/api/admin/login', { password: 'wrong' })));
  assert.equal(tries.filter((r) => r.status === 401).length, 5);
  assert.equal(tries.filter((r) => r.data.error.code === 'LOCKED').length, 7);
  assert.equal((await guess('POST', '/api/admin/login', { password: FAKE.ADMIN_PASSWORD })).data.error.code, 'LOCKED');
  assert.equal((await app.client('9.0.0.4')('POST', '/api/admin/login', { password: FAKE.ADMIN_PASSWORD })).status, 200);
});

test('관리자 쿠키는 HttpOnly, Secure, SameSite=Strict 이고 4시간 뒤 끝나며, 로그아웃하면 복사한 쿠키도 못 쓴다', async () => {
  const call = app.client('9.0.0.5');
  const login = await call('POST', '/api/admin/login', { password: FAKE.ADMIN_PASSWORD });
  const [cookie] = login.headers.getSetCookie();
  for (const part of ['__Host-bb_admin=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=14400', 'Path=/']) assert.ok(cookie.includes(part), part);
  const stolen = { cookie: cookie.split(';')[0] };
  assert.equal((await app.client()('GET', '/api/admin/status', null, stolen)).status, 200);
  await call('POST', '/api/admin/logout');
  assert.equal((await app.client()('GET', '/api/admin/status', null, stolen)).status, 401);
  assert.equal((await app.client()('GET', '/api/admin/status', null, { cookie: `${stolen.cookie}x` })).status, 401);
});

test('모든 관리자 주소는 로그인하지 않으면 401 이고 아무 정보도 주지 않는다', async () => {
  const member = await app.buyer('일반회원');
  const targets = routes.filter(([, path]) => path.startsWith('/api/admin/') && !/login|logout/.test(path));
  assert.ok(targets.length >= 12);
  for (const call of [app.client(), member]) {
    for (const [method, path] of targets) {
      const res = await call(method, path);
      assert.equal(res.status, 401, path);
      assert.deepEqual(Object.keys(res.data), ['error'], path);
      assert.equal(res.data.error.code, 'ADMIN_REQUIRED', path);
    }
  }
});

test('모든 변경 요청은 다른 사이트에서 보내거나 일반 폼으로 보내면 거절한다', async () => {
  const call = await app.buyer('위조');
  const posts = routes.filter(([method]) => method === 'POST');
  assert.ok(posts.length >= 15);
  for (const [, path] of posts) {
    assert.equal((await call('POST', path, {}, { origin: 'https://evil.test' })).status, 403, path);
    assert.equal((await call('POST', path, {}, { origin: '' })).status, 403, path);
    assert.equal((await call('POST', path, {}, { 'content-type': 'text/plain' })).status, 415, path);
  }
});

test('번호를 알아도 남의 주문, 결제, 보관함, 배송, 문의에 손댈 수 없다', async () => {
  const owner = await app.buyer('주인');
  const other = await app.buyer('남');
  const order = (await owner('POST', '/api/orders', newOrder({ numbers: [33] }))).data;
  assert.equal((await other('GET', `/api/orders/${order.id}`)).status, 404);
  assert.equal((await other('POST', `/api/orders/${order.id}/pay`, { method: 'CARD', agree: true })).status, 404);
  assert.equal((await other('POST', `/api/orders/${order.id}/cancel`)).status, 404);
  const ready = (await owner('POST', `/api/orders/${order.id}/pay`, { method: 'CARD', agree: true })).data;
  assert.equal((await other('POST', '/api/payments/confirm', { paymentKey: 'test_paid_1', pgOrderId: ready.pgOrderId, amount: order.amount })).status, 404);
  assert.equal((await pay(owner, order)).data.status, 'paid');
  const admin = await app.admin();
  await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [33], state: 'opened' });
  const [item] = (await owner('GET', '/api/vault')).data.items;
  const address = { name: '남', phone: '010-0000-0000', postcode: '04524', address1: '서울', requestKey: crypto.randomUUID() };
  assert.equal((await other('POST', '/api/shipping', { items: [item.id], ...address })).data.error.code, 'NO_ITEM');
  assert.equal((await other('GET', '/api/vault')).data.items.length, 0);
  assert.equal((await other('GET', '/api/orders')).data.length, 0);
});

test('브라우저가 보낸 금액, 수량, 번호를 믿지 않는다', async () => {
  const call = await app.buyer('조작');
  for (const bad of [{ qty: 0 }, { qty: -1 }, { qty: 11 }, { qty: 1.5 }, { qty: '1' }, { numbers: [0] }, { numbers: [201] }, { numbers: ['1'] }, { qty: 2, numbers: [5, 5] }, { slug: '__proto__' }]) {
    assert.ok((await call('POST', '/api/orders', newOrder(bad))).status >= 400, JSON.stringify(bad));
  }
  assert.equal((await call('POST', '/api/orders', newOrder({ unitPrice: 1 }))).data.error.code, 'PRICE_CHANGED');
  const order = (await call('POST', '/api/orders', newOrder({ amount: 1, status: 'paid' }))).data;
  assert.deepEqual([order.amount, order.status], [62900, 'pending']);
});

test('첨부는 확장자와 실제 내용이 같은 이미지만 받고, 실행되지 않는 형식으로 보낸다', async () => {
  const call = await app.buyer('첨부');
  const png = Buffer.from('89504e470d0a1a0a00', 'hex').toString('base64');
  const send = (files) => call('POST', '/api/inquiries', { category: '기타', title: '제목', content: '첨부 시험이에요', files });
  const svg = Buffer.from('<svg onload="alert(1)"/>').toString('base64');
  for (const f of [{ name: 'a.html', data: png }, { name: 'a.png.exe', data: png }, { name: 'a.jpg', data: png }, { name: 'a.png', data: svg }, { name: 'a.svg', data: svg }, { name: 'a.png', data: 7 }]) {
    assert.equal((await send([f])).status, 400, f.name);
  }
  assert.equal((await send([1, 2, 3].map(() => ({ name: 'a.png', data: png })))).status, 400);
  const { id } = (await send([{ name: '../a.png', data: png }])).data;
  const [file] = (await call('GET', `/api/inquiries/${id}`)).data.files;
  assert.equal(file.name, '.._a.png');
  const { headers } = await call('GET', `/api/files/${file.id}`);
  assert.deepEqual([headers.get('content-type'), headers.get('x-content-type-options')], ['image/png', 'nosniff']);
  assert.match(headers.get('content-security-policy'), /default-src 'none'.*sandbox/);
});

test('결제와 로그인은 횟수를 제한한다', async () => {
  const call = await app.buyer('반복');
  let last;
  for (let i = 0; i < 41; i += 1) last = await call('POST', '/api/payments/confirm', {});
  assert.equal(last.status, 429);
  const spam = app.client('9.0.0.6');
  for (let i = 0; i < 61; i += 1) last = await spam('POST', '/api/auth/test', { name: '' });
  assert.equal(last.status, 429);
});

test('화면에 넣는 값은 이스케이프한다', () => {
  assert.equal(String(html`<p title="${'"><script>'}">${'<img src=x onerror=alert(1)>'}</p>`), '<p title="&quot;&gt;&lt;script&gt;">&lt;img src=x onerror=alert(1)&gt;</p>');
});

test('오류 응답에는 내부 내용이 없고, 기록에서는 비밀값과 개인정보를 가린다', async () => {
  const lines = [];
  const real = console.error;
  console.error = (...a) => lines.push(a.join(' '));
  const blobs = process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    delete process.env.NETLIFY_BLOBS_CONTEXT;
    const res = await app.client()('GET', '/api/products');
    const board = await app.client()('GET', '/api/board?slug=pikachu-200');
    for (const r of [res, board].filter((x) => x.status === 500)) {
      assert.match(r.data.error.message, /^문제가 생겼어요\. 잠시 후 다시 시도해 주세요\. \(확인 번호 [0-9a-f]{8}\)$/);
    }
    assert.equal(board.status, 500);
    assert.ok(lines.length > 0);
  } finally { console.error = real; process.env.NETLIFY_BLOBS_CONTEXT = blobs; }
  const text = redact(`fail ${FAKE.ADMIN_PASSWORD} ${FAKE.SESSION_SECRET} someone@example.com 010-1234-5678`);
  assert.equal(text, 'fail [가림] [가림] [이메일] [전화번호]');
});

test('보안 헤더: 화면과 API 모두 프레임 삽입과 형식 추측을 막는다', async () => {
  const toml = await readFile('netlify.toml', 'utf8');
  for (const part of ['X-Content-Type-Options = "nosniff"', 'X-Frame-Options = "DENY"', 'Referrer-Policy', "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"]) assert.ok(toml.includes(part), part);
  assert.doesNotMatch(/script-src[^;]*/.exec(toml)[0], /unsafe/);
  const { headers } = await app.client()('GET', '/api/board?slug=pikachu-200');
  assert.deepEqual([headers.get('x-content-type-options'), headers.get('x-frame-options')], ['nosniff', 'DENY']);
});

test('파일 어디에도 실제 키처럼 보이는 값이 없고, 공개 응답에 비밀값이 없다', async () => {
  const files = (await readdir('.', { recursive: true })).filter((f) => !/node_modules|^\.(git|data)\b|^\.env$|package-lock|\.xlsx$/.test(f) && /\.\w+$/.test(f));
  const real = /(live|test)_(g?sk|g?ck)_\w{12,}|AIza[\w-]{30,}|GOCSPX-[\w-]{10,}|\d{6,}-\w{20,}\.apps\.googleusercontent|BEGIN [A-Z ]*PRIVATE KEY|AKfy[\w-]{20,}|gh[pousr]_\w{20,}|\b[0-9a-f]{40,}\b/;
  for (const f of files) {
    const body = await readFile(f, 'utf8').catch(() => '');
    assert.doesNotMatch(body, real, f);
    for (const [, name, value] of body.matchAll(/^([A-Z_]*(?:SECRET|PASSWORD|TOKEN|KEY))=(\S+)$/gm)) assert.fail(`${f}: ${name} 에 값 ${value.length}자`);
    if (f.startsWith('public')) assert.doesNotMatch(body, /process\.env|_SECRET|ADMIN_PASSWORD/, f);
  }
  const text = JSON.stringify(await Promise.all(['/api/products', '/api/me', '/api/board?slug=pikachu-200'].map(async (p) => (await app.client()('GET', p)).data)));
  for (const value of Object.values(FAKE)) assert.ok(!text.includes(value));
  const ignore = (await readFile('.gitignore', 'utf8')).split('\n');
  assert.ok(ignore.includes('.env') && ignore.includes('.env.*'));
});
