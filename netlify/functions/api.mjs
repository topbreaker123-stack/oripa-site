// /api/* 로 들어오는 모든 요청의 입구. 주소별로 server/ 의 함수를 부릅니다.
import { createHash } from 'node:crypto';
import { adminBoard, adminList, setNumbers } from '../../server/admin.mjs';
import { completeAdult, giveConsent, startAdult, viewUser } from '../../server/adult.mjs';
import * as auth from '../../server/auth.mjs';
import { loadBoard, publicBoard } from '../../server/board.mjs';
import { adminSheet, findProduct, publicProducts } from '../../server/catalog.mjs';
import { HttpError, assertSameOrigin, json, readJson, text } from '../../server/http.mjs';
import * as inquiries from '../../server/inquiries.mjs';
import * as orders from '../../server/orders.mjs';
import { readSettings } from '../../server/settings.mjs';
import { sheetState, syncSheet } from '../../server/sheet.mjs';
import { limit, openStore } from '../../server/store.mjs';
import { listVault, markShipped, requestShipping } from '../../server/vault.mjs';

const ok = (data = { ok: true }) => json(data);
const withCookie = (value) => json({ ok: true }, { headers: { 'Set-Cookie': value } });
const user = auth.requireUser;
const buyer = auth.requireBuyer;

const routes = {
  // 공개
  'GET /api/products': async (c) => ok(await publicProducts(c)),
  'GET /api/board': async (c) => {
    const product = await findProduct(c, c.url.searchParams.get('slug'));
    // 방송 중 접속이 몰려도 저장소를 매번 읽지 않도록 CDN 이 2초만 대신 응답합니다.
    return json(publicBoard(product, await loadBoard(c.store, product)), {
      headers: { 'Netlify-CDN-Cache-Control': 'public, max-age=2', 'Netlify-Vary': 'query=slug' },
    });
  },
  'GET /api/me': async (c) => {
    const me = await auth.currentUser(c);
    const { mode, google, testLogin, adult, payment } = c.settings;
    return ok({ user: me ? viewUser(me) : null, mode, features: { google: Boolean(google), testLogin, adult: Boolean(adult), payment: Boolean(payment) } });
  },

  // 로그인
  'GET /api/auth/google': (c) => auth.googleStart(c),
  'GET /api/auth/google/callback': (c) => auth.googleCallback(c),
  'POST /api/auth/test': async (c) => {
    if (!c.settings.testLogin) throw new HttpError(404, 'NOT_FOUND', '없는 주소예요.');
    const name = text((await c.body()).name, '이름', { max: 20 });
    return withCookie(await auth.signIn(c, { kind: 'test', id: name, name, email: '' }));
  },
  'POST /api/auth/logout': (c) => withCookie(auth.signOutCookie(c)),

  // 약관 동의, 성인인증
  'POST /api/consent': async (c) => ok(await giveConsent(c, await user(c), await c.body())),
  'POST /api/adult/start': async (c) => ok(await startAdult(c, await user(c))),
  'POST /api/adult/complete': async (c) => ok(await completeAdult(c, await user(c), await c.body())),

  // 주문, 결제
  'GET /api/orders': async (c) => ok(await orders.listOrders(c, await user(c))),
  'POST /api/orders': async (c) => ok(await orders.createOrder(c, await buyer(c), await c.body())),
  'GET /api/orders/:id': async (c) => ok(await orders.getOrder(c, await user(c), c.id)),
  'POST /api/orders/:id/pay': async (c) => ok(await orders.startPayment(c, await buyer(c), c.id, await c.body())),
  'POST /api/orders/:id/cancel': async (c) => ok(await orders.cancelOrder(c, await user(c), c.id)),
  'POST /api/payments/confirm': async (c) => ok(await orders.confirmPayment(c, await buyer(c), await c.body())),

  // 보관함, 배송
  'GET /api/vault': async (c) => ok(await listVault(c, await user(c))),
  'POST /api/shipping': async (c) => ok(await requestShipping(c, await user(c), await c.body())),

  // 1:1 문의
  'GET /api/inquiries': async (c) => ok(await inquiries.listInquiries(c, await user(c))),
  'POST /api/inquiries': async (c) => ok(await inquiries.createInquiry(c, await user(c), await c.body(5 * 1024 * 1024))),
  'GET /api/inquiries/:id': async (c) => ok(await inquiries.getInquiry(c, await user(c), c.id)),
  'GET /api/files/:id': async (c) => inquiries.getFile(c, (await user(c)).uid, c.id),

  // 관리자
  'POST /api/admin/login': async (c) => {
    const { password } = await c.body();
    const who = createHash('sha256').update(c.ip || 'unknown').digest('hex').slice(0, 24);
    await limit(c.store, 'admin', who, 10, 15, '로그인을 여러 번 시도했어요. 15분 뒤에 다시 해 주세요.');
    const cookie = auth.adminSignIn(c, password);
    await c.store.remove(`limits/admin/${who}`);
    return withCookie(cookie);
  },
  'POST /api/admin/logout': (c) => withCookie(auth.adminSignOutCookie(c)),
  'GET /api/admin/board': admin(async (c) => ok(await adminBoard(c, c.url.searchParams.get('slug')))),
  'POST /api/admin/numbers': admin(async (c) => ok(await setNumbers(c, await c.body()))),
  'GET /api/admin/status': admin((c) => ok({ mode: c.settings.mode, storeName: c.settings.storeName, problems: c.settings.problems })),
  'GET /api/admin/sheet': admin(async (c) => ok(adminSheet(c, await sheetState(c)))),
  'POST /api/admin/sheet': admin(async (c) => {
    if (!c.settings.sheet) throw new HttpError(409, 'SHEET_OFF', '구글 시트가 아직 연결되지 않았어요.');
    return ok(adminSheet(c, await syncSheet(c)));
  }),
  'GET /api/admin/orders': admin(async (c) => ok(await adminList(c, 'orders'))),
  'POST /api/admin/orders/check': admin(async (c) => {
    const { uid, id } = await ids(c);
    const order = await orders.loadOrder(c.store, uid, id);
    return ok(order.status === 'confirming' ? await orders.settle(c, order) : order);
  }),
  'POST /api/admin/orders/refund': admin(async (c) => {
    const { uid, id } = await ids(c);
    return ok(await orders.refundOrder(c, uid, id));
  }),
  'GET /api/admin/shipping': admin(async (c) => ok(await adminList(c, 'shipping'))),
  'POST /api/admin/shipping': admin(async (c) => ok(await markShipped(c, await c.body()))),
  'GET /api/admin/inquiries': admin(async (c) => ok(await adminList(c, 'inquiries'))),
  'POST /api/admin/inquiries': admin(async (c) => ok(await inquiries.answerInquiry(c, await c.body()))),
  'GET /api/admin/files/:id': admin((c) => inquiries.getFile(c, c.url.searchParams.get('uid') || '', c.id)),
};

function admin(handler) {
  return async (c) => {
    auth.requireAdmin(c);
    return handler(c);
  };
}

async function ids(c) {
  const body = await c.body();
  return { uid: text(body.uid, '회원', { max: 40, pattern: /^u[0-9a-f]{24}$/ }), id: text(body.id, '주문', { max: 40 }) };
}

const table = Object.entries(routes).map(([key, handler]) => {
  const [method, path] = key.split(' ');
  return { method, pattern: new RegExp(`^${path.replace(':id', '(?<id>[\\w-]{1,64})')}$`), handler };
});

export default async function handle(req, context = {}) {
  const url = new URL(req.url);
  try {
    const found = table.filter((r) => r.pattern.test(url.pathname));
    if (!found.length) throw new HttpError(404, 'NOT_FOUND', '없는 주소예요.');
    const route = found.find((r) => r.method === req.method);
    if (!route) throw new HttpError(405, 'BAD_METHOD', '허용되지 않은 요청이에요.');
    const settings = readSettings(process.env, context.deploy?.context);
    if (req.method !== 'GET') assertSameOrigin(req, settings.siteUrl);
    const store = openStore(settings.storeName);
    if (!['/api/board', '/api/products'].includes(url.pathname)) await auth.ensureSecret(settings, store);
    return await route.handler({
      req,
      url,
      settings,
      store,
      ip: context.ip,
      waitUntil: context.waitUntil && ((job) => context.waitUntil(job)),
      id: route.pattern.exec(url.pathname).groups?.id,
      body: (max) => readJson(req, max),
    });
  } catch (error) {
    if (error instanceof HttpError) return json({ error: { code: error.code, message: error.message, ...error.extra } }, { status: error.status });
    console.error(req.method, url.pathname, error);
    return json({ error: { code: 'SERVER', message: '문제가 생겼어요. 잠시 후 다시 시도해 주세요.' } }, { status: 500 });
  }
}

export const config = { path: '/api/*' };
