// 구글 시트 연동. 시트는 비공개로 두고, 시트에 붙인 Apps Script(google-sheet/Code.gs)에 서버만 물어봅니다.
// 읽은 값에는 카드 금액이 들어 있습니다. 공개 주소에는 server/catalog.mjs 가 고른 항목만 내보냅니다.
import products from '../public/data/products.js';
import { boardKey, stateOf } from './board.mjs';
import { logError } from './log.mjs';

const KEY = 'sheet/state';
const FRESH_MS = 60_000; // 이 시간이 지나면 다시 읽습니다.
const TIMEOUT_MS = 8_000;
const LEASE_MS = 15_000;
const HITS = 10;

export const SHEET_PRODUCT = products[0]; // 시트는 상품 목록의 첫 상품에 적용됩니다.

class SheetError extends Error {}
const fail = (message) => { throw new SheetError(message); };

const clean = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const squeeze = (v) => clean(v).replace(/\s/g, '');

// 숫자 칸. "62,900원" 처럼 글자로 적어도 숫자로 읽습니다.
function number(value, label, min, max) {
  const n = typeof value === 'number' ? value : /^[₩￦]?\d[\d,]*(원|구)?$/.test(squeeze(value)) ? Number(squeeze(value).replace(/\D/g, '')) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) fail(`${label}: ${min.toLocaleString('ko-KR')}부터 ${max.toLocaleString('ko-KR')} 사이의 숫자로 적어 주세요.`);
  return n;
}

// 이름은 방문자에게 보이므로, 금액처럼 보이는 글자가 섞이면 받지 않습니다.
export function hasPrice(name, amounts = []) {
  const s = name.replace(/\s/g, '').normalize('NFKC');
  if (/[₩￦]|\d{1,3}(,\d{3})+(?!\d)|\d[\d,.]*(천|만|억)*원(?!피스|더|작|시|형)|krw/i.test(s)) return true;
  const digits = s.replace(/,/g, '');
  return amounts.some((a) => a >= 1000 && (
    new RegExp(`(?<!\\d)${a}(?!\\d)`).test(digits)
    || (a % 1000 === 0 && new RegExp(`(?<![\\d.])${String(a / 10_000).replace('.', '\\.')}만(?!볼트)`).test(digits))
  ));
}

function name(value, label, amounts) {
  const v = clean(value);
  if (v.length > 80) fail(`${label}: 80자까지 적을 수 있어요.`);
  if (hasPrice(v, amounts)) fail(`${label}: 이름은 방문자에게 보여요. 금액으로 보이는 글자를 빼 주세요.`);
  return v;
}

// 시트 두 탭의 값(행과 열)을 확인해서 필요한 항목만 꺼냅니다. 하나라도 이상하면 전체를 받지 않습니다.
export function parseSheet(tabs) {
  const settings = tabs?.settings;
  const hits = tabs?.hits;
  if (![settings, hits].every((t) => Array.isArray(t) && t.every(Array.isArray))) fail('시트에서 받은 값의 형식이 달라요. 스크립트를 다시 배포해 주세요.');

  const setting = (label) => {
    for (const row of settings) {
      const i = row.findIndex((v) => squeeze(v) === squeeze(label));
      if (i >= 0) return row[i + 1];
    }
    return fail(`설정 탭에서 '${label}' 칸을 찾지 못했어요.`);
  };

  const top = hits.findIndex((row) => row.some((v) => squeeze(v) === '번호') && row.some((v) => squeeze(v) === '카드이름'));
  if (top < 0) fail("힛카드 탭에서 '번호', '카드 이름' 제목 줄을 찾지 못했어요.");
  const column = (label) => {
    const i = hits[top].findIndex((v) => squeeze(v) === squeeze(label));
    return i >= 0 ? i : fail(`힛카드 탭에서 '${label}' 열을 찾지 못했어요.`);
  };
  const [no, title, money] = ['번호', '카드 이름', '내부 금액'].map(column);

  const rows = [];
  for (const row of hits.slice(top + 1)) {
    if (!/^\d+$/.test(clean(row[no]))) continue; // 빈 줄과 아래쪽 안내 문구는 건너뜁니다.
    const n = number(row[no], '힛카드 탭 번호', 1, HITS);
    if (rows[n]) fail(`힛카드 탭에 ${n}번이 두 번 있어요.`);
    rows[n] = { no: n, name: row[title], amount: clean(row[money]) ? number(row[money], `힛카드 ${n}번 내부 금액`, 1, 1_000_000_000) : null };
  }
  const list = Array.from({ length: HITS }, (_, i) => rows[i + 1] || { no: i + 1, name: '', amount: null });
  const amounts = list.map((h) => h.amount).filter(Boolean);
  return {
    name: name(setting('상품명'), '상품명', amounts) || fail('설정 탭의 상품명이 비어 있어요.'),
    total: number(setting('전체 구 수'), '전체 구 수', 1, 1000),
    price: number(setting('1구 가격'), '1구 가격', 100, 10_000_000),
    hits: list.map((h) => ({ ...h, name: name(h.name, `힛카드 ${h.no}번 이름`, amounts) })),
  };
}

async function fetchTabs({ url, token }) {
  let body;
  try {
    // 비밀 값은 주소에 남지 않도록 본문에 담습니다.
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await res.text();
  } catch (error) {
    fail(error?.name === 'TimeoutError' ? '구글 시트가 제때 응답하지 않았어요.' : '구글 시트에 연결하지 못했어요.');
  }
  let data;
  try { data = JSON.parse(body); } catch { fail("구글이 시트 값 대신 다른 화면을 보냈어요. 웹 앱 주소와 액세스 권한('모든 사용자')을 확인해 주세요."); }
  if (data?.error === 'TOKEN') fail('연결 비밀 값이 달라요. SHEET_SCRIPT_TOKEN 을 확인해 주세요.');
  if (data?.error === 'TAB') fail("시트에서 '설정' 또는 '힛카드' 탭을 찾지 못했어요.");
  if (data?.ok !== true) fail('시트 스크립트에서 오류가 났어요.');
  return data;
}

// 지금 시트를 읽습니다. 실패하면 마지막으로 읽은 값은 그대로 두고 실패 기록만 남깁니다.
export async function syncSheet(ctx) {
  let data = null;
  let message = '';
  try {
    data = parseSheet(await fetchTabs(ctx.settings.sheet));
    const board = await ctx.store.get(boardKey(SHEET_PRODUCT.slug));
    const last = Math.max(0, ...Object.entries(board?.numbers || {}).filter(([, e]) => stateOf(e) !== 'available').map(([n]) => Number(n)));
    if (data.total < last) fail(`이미 판매되거나 개봉된 ${last}번이 있어 전체 구 수를 ${data.total}구로 줄일 수 없어요.`);
  } catch (error) {
    data = null;
    if (!(error instanceof SheetError)) logError('sheet sync', error);
    message = error instanceof SheetError ? error.message : '시트를 읽는 중 문제가 생겼어요.';
  }
  const at = new Date().toISOString();
  return ctx.store.mutate(KEY, (doc) => ({
    data: data || doc?.data || null,
    syncedAt: data ? at : doc?.syncedAt || null,
    lastAttempt: { at, ok: Boolean(data), message },
    leaseUntil: 0,
  }));
}

// 최근 값을 돌려줍니다. 오래됐으면 한 요청만 대표로 다시 읽고, 나머지는 기다리지 않고 저장된 값을 씁니다.
export async function sheetState(ctx) {
  if (!ctx.settings.sheet) return null;
  const doc = await ctx.store.get(KEY);
  const now = Date.now();
  if (doc?.lastAttempt && now - Date.parse(doc.lastAttempt.at) < FRESH_MS) return doc;
  if (doc?.leaseUntil > now) return doc;

  let mine = false;
  await ctx.store.mutate(KEY, (d) => {
    mine = !(d?.leaseUntil > Date.now()) && !(d?.lastAttempt && Date.now() - Date.parse(d.lastAttempt.at) < FRESH_MS);
    return mine ? { ...d, leaseUntil: Date.now() + LEASE_MS } : undefined;
  });
  if (!mine) return ctx.store.get(KEY);
  const job = syncSheet(ctx);
  if (doc?.data && ctx.waitUntil) {
    ctx.waitUntil(job.catch((error) => logError('sheet sync', error)));
    return doc;
  }
  return job;
}
