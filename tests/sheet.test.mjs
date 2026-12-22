// 구글 시트 연동, 이득구간 계산, 금액 비공개 테스트. 여기 금액은 계산 확인용으로 만든 값입니다.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { profit } from '../server/profit.mjs';
import { readSettings } from '../server/settings.mjs';
import { hasPrice, parseSheet } from '../server/sheet.mjs';
import { newOrder, startApp } from './helpers.mjs';

const TOKEN = 't'.repeat(64);
const URL_ = 'https://script.google.com/macros/s/TEST/exec';
const AMOUNTS = [777001, 188700, 62900, 50000, 913577];
const tabs = ({ name = '피카츄 오리파', total = 200, price = 62900, names = [], amounts = AMOUNTS } = {}) => ({
  ok: true,
  settings: [['', '설정', ''], ['', '항목', '값'], ['', '상품명', name], ['', '전체 구 수', total], ['', '1구 가격', price]],
  hits: [['', '힛카드 10장', '', ''], ['', '번호', '카드 이름', '내부 금액'],
    ...Array.from({ length: 10 }, (_, i) => ['', i + 1, names[i] ?? `시험 카드 ${i + 1}`, amounts[i] ?? '']),
    ['', '', '', ''], ['', '안내', '', ''], ['', '카드 이름에는 금액을 적지 마세요.', '', '']],
});

let app;
let admin;
let reply;
const realFetch = globalThis.fetch;
before(async () => {
  app = await startApp({ SHEET_SCRIPT_URL: URL_, SHEET_SCRIPT_TOKEN: TOKEN });
  globalThis.fetch = async (url, init) => (String(url) === URL_ ? reply(init) : realFetch(url, init));
  reply = async () => { throw new TypeError('offline'); };
  admin = await app.admin();
});
beforeEach(() => { reply = async () => Response.json(tabs()); });
after(async () => { globalThis.fetch = realFetch; await app.stop(); });
const sync = async () => (await admin('POST', '/api/admin/sheet')).data;
const product = async () => (await app.client()('GET', '/api/products')).data[0];

test('이득구간: 1구 가격의 배수에서는 본전이고, 1원 차이도 구분한다', () => {
  const p = 62900;
  assert.deepEqual(profit(p * 3, p), { breakEven: 3, maxDraws: 2, spent: 125800, gap: 62900, evenAt: 3 });
  assert.deepEqual(profit(p * 3 + 1, p), { breakEven: 3, maxDraws: 3, spent: 188700, gap: 1, evenAt: null });
  assert.deepEqual(profit(p * 3 - 1, p), { breakEven: 2.99, maxDraws: 2, spent: 125800, gap: 62899, evenAt: null });
  assert.deepEqual([profit(p, p).maxDraws, profit(p, p).evenAt, profit(p - 1, p).maxDraws], [0, 1, 0]);
  assert.equal(profit(null, p), null);
  for (let a = 1; a < p * 5; a += 777) {
    const r = profit(a, p);
    assert.ok(r.spent < a && r.spent + p >= a, String(a));
  }
});

test('시트를 한 번도 못 읽으면 기본값을 쓴다', async () => {
  reply = async () => { throw new TypeError('offline'); };
  const state = await sync();
  assert.deepEqual([state.lastAttempt.ok, state.syncedAt, state.usingDefaults], [false, null, true]);
  const p = await product();
  assert.deepEqual([p.name, p.total, p.price], ['피카츄 오리파', 200, 62900]);
});

test('시트 값이 홈페이지에 반영되고, 비밀 값은 주소가 아니라 본문으로 보낸다', async () => {
  let sent;
  reply = async (init) => { sent = init; return Response.json(tabs({ total: 150, price: '63,000원', names: ['시험 이름'] })); };
  const state = await sync();
  assert.deepEqual([sent.method, JSON.parse(sent.body).token], ['POST', TOKEN]);
  assert.equal(state.lastAttempt.ok, true);
  assert.deepEqual([state.cards[0].amount, state.cards[0].maxDraws], [777001, 12]);
  const p = await product();
  assert.deepEqual([p.total, p.price, p.hits[0], p.hits.length], [150, 63000, '시험 이름', 10]);
  const board = (await app.client()('GET', '/api/board?slug=pikachu-200')).data;
  assert.deepEqual([board.cells.length, board.price], [150, 63000]);
  const call = await app.buyer('가격확인');
  assert.equal((await call('POST', '/api/orders', newOrder())).data.error.code, 'PRICE_CHANGED');
  assert.equal((await call('POST', '/api/orders', newOrder({ unitPrice: 63000 }))).data.amount, 63000);
});

test('카드 금액은 공개 응답, 회원 응답, 브라우저 파일 어디에도 없다', async () => {
  await sync();
  const call = await app.buyer('금액확인');
  const order = await call('POST', '/api/orders', newOrder({ numbers: [9] }));
  const replies = [order];
  for (const path of ['/api/products', '/api/board?slug=pikachu-200', '/api/me', '/api/orders', `/api/orders/${order.data.id}`, '/api/vault', '/api/inquiries']) {
    replies.push(await call('GET', path), await app.client()('GET', path));
  }
  for (const method of ['GET', 'POST']) {
    const res = await call(method, '/api/admin/sheet');
    assert.equal(res.status, 401);
    replies.push(res);
  }
  const text = JSON.stringify(replies.map((r) => r.data));
  for (const secret of [777001, 188700, 913577]) assert.ok(!text.includes(String(secret)));
  assert.doesNotMatch(text, /amounts|maxDraws|breakEven|"gap"|syncedAt|script\.google/);
  assert.deepEqual(Object.keys(replies[1].data[0]).sort(), ['hits', 'image', 'lastOne', 'maxPerOrder', 'name', 'price', 'rest', 'slug', 'status', 'summary', 'total']);
  assert.ok(replies[1].data[0].hits.every((h) => typeof h === 'string'));
  assert.ok((await admin('GET', '/api/admin/sheet')).data.cards.some((c) => c.amount === 777001));
});

test('시트 연결이 끊기거나 값이 이상하면 마지막 값을 유지하고 이유를 알려 준다', async () => {
  const good = await sync();
  const cases = [
    [async () => { throw new TypeError('offline'); }, /연결하지 못했어요/],
    [async () => new Response('<html>login</html>'), /모든 사용자/],
    [async () => Response.json({ ok: false, error: 'TOKEN' }), /SHEET_SCRIPT_TOKEN/],
    [async () => Response.json({ ok: false, error: 'TAB' }), /탭을 찾지 못했어요/],
    [async () => Response.json(tabs({ price: '무료' })), /1구 가격/],
    [async () => Response.json(tabs({ names: ['시험 777,001'] })), /1번 이름/],
    [async () => Response.json(tabs({ total: 5 })), /줄일 수 없어요/],
  ];
  await admin('POST', '/api/admin/numbers', { slug: 'pikachu-200', numbers: [120], state: 'sold' });
  for (const [next, message] of cases) {
    reply = next;
    const state = await sync();
    assert.equal(state.lastAttempt.ok, false);
    assert.match(state.lastAttempt.message, message);
    assert.ok(!state.lastAttempt.message.includes('777'));
    assert.deepEqual([state.syncedAt, state.cards[0].amount, state.price], [good.syncedAt, 777001, 62900]);
  }
  assert.equal((await product()).hits[0], '시험 카드 1');
});

test('시트 형식: 칸 위치가 달라도 제목으로 찾고, 빈 이름과 금액은 허용한다', () => {
  const data = parseSheet(tabs({ names: [''], amounts: [''] }));
  assert.deepEqual(data.hits[0], { no: 1, name: '', amount: null });
  assert.equal(data.hits.length, 10);
  const twice = tabs();
  twice.hits.push(['', 3, '또 3번', '']);
  assert.throws(() => parseSheet(twice), /두 번/);
});

test('이름에 섞인 금액은 막고, 카드 이름에 흔한 숫자는 통과시킨다', () => {
  for (const bad of ['카드 62,900원', '카드 5만원', '₩5000', '카드 913577', '카드 25만', '카드 1,250,000']) assert.ok(hasPrice(bad, [913577, 250000]), bad);
  for (const good of ['10만볼트 피카츄', '피카츄 165/165', '25주년 피카츄', 'SV2a 025', '[힛 카드 1 이름 입력]']) assert.ok(!hasPrice(good, [100000, 913577, 25]), good);
});

test('시트 주소와 비밀 값이 맞지 않으면 연결하지 않는다', () => {
  assert.equal(readSettings({}).sheet, null);
  assert.equal(readSettings({ SHEET_SCRIPT_URL: 'https://evil.test/exec', SHEET_SCRIPT_TOKEN: TOKEN }).sheet, null);
  assert.equal(readSettings({ SHEET_SCRIPT_URL: URL_, SHEET_SCRIPT_TOKEN: 'short' }).sheet, null);
  assert.deepEqual(readSettings({ SHEET_SCRIPT_URL: URL_, SHEET_SCRIPT_TOKEN: TOKEN }).sheet, { url: URL_, token: TOKEN });
});

test('쓰지 않는 판매처 이름과, 코드에 박힌 시트 주소·비밀 값이 없다', async () => {
  const old = new RegExp(['스마트\\s?스', '토어|smart\\s?st', 'ore'].join(''), 'i');
  const files = (await readdir('.', { recursive: true })).filter((f) => !/node_modules|^\.(git|data)\b|\.xlsx$/.test(f) && /\.\w+$/.test(f));
  for (const f of files) {
    const body = await readFile(f, 'utf8').catch(() => '');
    assert.doesNotMatch(body, old, f);
    if (!f.startsWith('tests')) assert.doesNotMatch(body, /macros\/s\/[\w-]{10,}|docs\.google\.com\/spreadsheets\/d\//, f);
  }
  for (const f of files.filter((x) => x.startsWith('public'))) {
    assert.doesNotMatch(await readFile(f, 'utf8').catch(() => ''), /SHEET_SCRIPT_(URL|TOKEN)/, f);
  }
});
