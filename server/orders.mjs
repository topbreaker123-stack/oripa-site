// 주문과 결제. 종류(kind)가 shipping 이면 보관함 카드의 배송비 주문이고, 없으면 오리파 주문입니다.
// 상태: pending 주문 확인 중 → confirming 승인 확인 중 → paid 결제 완료 → refunding → refunded
//       그 외 종료: failed 승인 거절, cancelled 직접 취소, expired 시간 초과·재고 없음(결제 안 됨)
import { createHash } from 'node:crypto';
import { paymentAdapter } from './adapters/payment/index.mjs';
import { RESERVE_MINUTES, changeBoard, loadBoard, lockForPayment, markSold, release, reserve } from './board.mjs';
import { findProduct } from './catalog.mjs';
import { HttpError, integer, text } from './http.mjs';
import { limit } from './store.mjs';
import {
  claimItems, closeShipping, holdShipping, openShipping, quoteShipping, releaseItems, removeVaultItem, resumeShipping, syncVaultItem,
} from './vault.mjs';

const METHODS = ['CARD', 'TRANSFER', 'MOBILE_PHONE'];
const orderKey = (uid, id) => `orders/${uid}/${id}`;
const now = () => new Date().toISOString();

export async function loadOrder(store, uid, id) {
  const order = /^bb[0-9a-f]{24}$/.test(id || '') ? await store.get(orderKey(uid, id)) : null;
  if (!order) throw new HttpError(404, 'NO_ORDER', '주문을 찾을 수 없어요.');
  return order;
}

export function viewOrder(order) {
  const overdue = order.status === 'pending' && Date.parse(order.expiresAt) <= Date.now();
  const { id, slug, productName, unitPrice, qty, numbers, amount, method, createdAt, expiresAt, paidAt, failure } = order;
  const { kind = 'product', address, items, remote } = order;
  return {
    ...(kind === 'shipping' ? { address, items, remote } : {}),
    id, kind, slug, productName, unitPrice, qty, numbers, amount, method, createdAt, expiresAt, paidAt, failure,
    status: overdue ? 'expired' : order.status,
  };
}

// 같은 요청 번호면 주문번호도 같아서, 버튼을 여러 번 눌러도 주문은 하나만 생깁니다.
const orderId = (uid, requestKey) => `bb${createHash('sha256').update(`${uid}:${requestKey}`).digest('hex').slice(0, 24)}`;
const expiry = () => new Date(Date.now() + RESERVE_MINUTES * 60_000).toISOString();
const readKey = (body) => text(body.requestKey, '요청 번호', { min: 16, max: 80, pattern: /^[\w-]+$/ });

// 배송 신청: 배송비 주문을 만들고, 결제가 끝나면 배송 신청이 접수됩니다.
export async function createShippingOrder(ctx, user, body) {
  if (!ctx.settings.payment) throw new HttpError(503, 'PAYMENT_OFF', '배송비 결제를 준비하고 있어요. 1:1 문의로 배송을 신청해 주세요.');
  const id = orderId(user.uid, `shipping:${readKey(body)}`);
  const existing = await ctx.store.get(orderKey(user.uid, id));
  if (existing) return viewOrder(existing);
  await limit(ctx.store, 'order', user.uid, 30, 10, '주문을 너무 자주 시도했어요. 잠시 후 다시 해 주세요.');
  const quote = await quoteShipping(ctx, user, body);
  const order = {
    ...quote, id, uid: user.uid, kind: 'shipping', productName: '카드 배송비', unitPrice: quote.amount, qty: 1,
    numbers: quote.items.map((i) => i.number), status: 'pending', attempt: 0, createdAt: now(), expiresAt: expiry(),
  };
  if (await ctx.store.create(orderKey(user.uid, id), order)) return viewOrder(order);
  return viewOrder(await loadOrder(ctx.store, user.uid, id));
}

export async function createOrder(ctx, user, body) {
  const product = await findProduct(ctx, body.slug);
  if (!ctx.settings.payment) throw new HttpError(503, 'PAYMENT_OFF', '홈페이지 결제를 준비하고 있어요.');
  if (product.status !== 'open') throw new HttpError(409, 'NOT_ON_SALE', '지금은 판매하지 않는 상품이에요.');
  const qty = integer(body.qty, '수량', 1, product.maxPerOrder);
  const wanted = Array.isArray(body.numbers) ? body.numbers : [];
  if (wanted.length > qty || new Set(wanted).size !== wanted.length) {
    throw new HttpError(400, 'INVALID', '선택한 번호를 다시 확인해 주세요.');
  }
  wanted.forEach((n) => integer(n, '번호', 1, product.total));
  const requestKey = readKey(body);

  const id = orderId(user.uid, requestKey);
  const existing = await ctx.store.get(orderKey(user.uid, id));
  if (existing) return viewOrder(existing);
  if (body.unitPrice !== product.price) {
    throw new HttpError(409, 'PRICE_CHANGED', '상품 정보가 방금 바뀌었어요. 가격을 다시 확인한 뒤 구매해 주세요.');
  }

  await limit(ctx.store, 'order', user.uid, 30, 10, '주문을 너무 자주 시도했어요. 잠시 후 다시 해 주세요.');
  const numbers = await reserve(ctx.store, product, { orderId: id, uid: user.uid, qty, wanted });
  const order = {
    id,
    uid: user.uid,
    slug: product.slug,
    productName: product.name,
    unitPrice: product.price,
    qty: numbers.length,
    numbers,
    amount: product.price * numbers.length,
    status: 'pending',
    attempt: 0,
    createdAt: now(),
    expiresAt: expiry(),
  };
  if (await ctx.store.create(orderKey(user.uid, id), order)) return viewOrder(order);
  return viewOrder(await loadOrder(ctx.store, user.uid, id));
}

// 결제창을 열기 직전. 시도마다 PG 주문번호를 새로 만들어, 마지막 시도만 승인될 수 있게 합니다.
export async function startPayment(ctx, user, id, body) {
  const adapter = paymentAdapter(ctx.settings);
  if (!adapter) throw new HttpError(503, 'PAYMENT_OFF', '홈페이지 결제를 준비하고 있어요.');
  if (!METHODS.includes(body.method)) throw new HttpError(400, 'INVALID', '결제 수단을 선택해 주세요.');
  if (body.agree !== true) throw new HttpError(400, 'INVALID', '구매 조건과 환불 정책에 동의해 주세요.');
  await loadOrder(ctx.store, user.uid, id);
  const order = await ctx.store.mutate(orderKey(user.uid, id), (o) => {
    if (o.status === 'paid') throw new HttpError(409, 'ALREADY_PAID', '이미 결제가 끝난 주문이에요.');
    if (o.status === 'confirming') throw new HttpError(409, 'PAYMENT_IN_PROGRESS', '결제 결과를 확인하고 있어요.');
    if (viewOrder(o).status !== 'pending') throw new HttpError(409, 'ORDER_CLOSED', '시간이 지났거나 끝난 주문이에요. 다시 주문해 주세요.');
    const attempt = o.attempt + 1;
    return { ...o, attempt, pgOrderId: `${o.id}-${attempt}`, method: body.method, agreedAt: now() };
  });
  const board = order.kind === 'shipping' ? null : await loadBoard(ctx.store, await findProduct(ctx, order.slug));
  if (board && !order.numbers.every((n) => board.numbers[n]?.orderId === order.id)) {
    await finish(ctx, order, ['pending'], { status: 'expired' });
    throw new HttpError(409, 'ORDER_CLOSED', '예약한 번호가 풀렸어요. 번호를 다시 골라 주세요.');
  }
  return {
    ...adapter.clientParams(ctx.settings, order),
    pgOrderId: order.pgOrderId,
    amount: order.amount,
    method: order.method,
    orderName: order.qty > 1 ? `${order.productName} ${order.qty}구` : order.productName,
  };
}

const finish = (ctx, order, from, patch) =>
  ctx.store.mutate(orderKey(order.uid, order.id), (o) => (from.includes(o.status) ? { ...o, ...patch } : undefined));

export async function confirmPayment(ctx, user, body) {
  const pgOrderId = text(body.pgOrderId, '주문번호', { max: 64, pattern: /^bb[0-9a-f]{24}-\d+$/ });
  const paymentKey = text(body.paymentKey, '결제 정보', { max: 200 });
  const id = pgOrderId.split('-')[0];
  await loadOrder(ctx.store, user.uid, id);
  const order = await ctx.store.mutate(orderKey(user.uid, id), (o) => {
    if (o.pgOrderId !== pgOrderId) throw new HttpError(409, 'OLD_ATTEMPT', '이전 결제 시도예요. 이 시도로는 결제되지 않았어요.');
    if (body.amount !== o.amount) throw new HttpError(400, 'AMOUNT_MISMATCH', '결제 금액이 주문 금액과 달라 결제를 멈췄어요. 돈은 빠져나가지 않았어요.');
    if (o.status !== 'pending') {
      if (o.paymentKey && o.paymentKey !== paymentKey) throw new HttpError(409, 'DUPLICATE', '이미 다른 결제로 처리 중인 주문이에요.');
      return undefined;
    }
    return { ...o, status: 'confirming', paymentKey, confirmingAt: now() };
  });
  return viewOrder(order.status === 'confirming' ? await settle(ctx, order) : order);
}

// 주문 종류마다 승인 전에 잡을 것(hold), 승인 뒤 할 일(done), 승인되지 않았을 때 풀 것(undo)이 다릅니다.
async function steps(ctx, order) {
  if (order.kind === 'shipping') {
    return {
      hold: () => claimItems(ctx, order),
      done: () => openShipping(ctx, order),
      undo: () => releaseItems(ctx, order),
      lost: '이미 배송을 신청했거나 상태가 바뀐 카드가 있어요. 돈은 빠져나가지 않았어요.',
    };
  }
  const product = await findProduct(ctx, order.slug);
  return {
    hold: () => lockForPayment(ctx.store, product, order),
    async done() {
      await markSold(ctx.store, product, order);
      const board = await loadBoard(ctx.store, product);
      for (const n of order.numbers) await syncVaultItem(ctx.store, product, n, board.numbers[n]);
    },
    undo: () => release(ctx.store, product, order.id),
    lost: '결제 전에 번호 예약이 풀렸어요. 돈은 빠져나가지 않았어요.',
  };
}

// 승인 확인 중인 주문을 끝까지 처리합니다. 중간에 끊겨도 여러 번 다시 불러도 결과는 같습니다.
export async function settle(ctx, order) {
  const adapter = paymentAdapter(ctx.settings);
  if (!adapter) return order;
  const step = await steps(ctx, order);

  // 1) 번호나 카드를 고정하지 못하면 승인을 요청하지 않습니다. 돈이 빠져나가지 않습니다.
  if (!(await step.hold())) {
    await step.undo();
    return finish(ctx, order, ['confirming'], {
      status: 'expired',
      failure: { code: 'OUT_OF_STOCK', message: step.lost },
    });
  }

  // 2) 이전에 승인 요청을 보냈다면 결과부터 조회하고, 아직이면 승인을 요청합니다.
  const payment = { paymentKey: order.paymentKey, pgOrderId: order.pgOrderId, amount: order.amount };
  let outcome = order.requested ? await adapter.lookup(ctx.settings, payment) : { result: 'ready' };
  if (outcome.result === 'ready') {
    await finish(ctx, order, ['confirming'], { requested: true });
    outcome = await adapter.confirm(ctx.settings, payment);
  }

  // 3) 결과를 반영합니다. 결과를 모르면 번호를 잡아 둔 채 다음 확인을 기다립니다.
  if (outcome.result === 'paid') {
    await step.done();
    return finish(ctx, order, ['confirming'], { status: 'paid', paidAt: now(), payMethod: outcome.method });
  }
  if (outcome.result === 'failed') {
    const done = await finish(ctx, order, ['confirming'], {
      status: 'failed',
      failure: { code: outcome.code, message: outcome.message },
    });
    await step.undo();
    return done;
  }
  return order;
}

export async function getOrder(ctx, user, id) {
  const order = await loadOrder(ctx.store, user.uid, id);
  return viewOrder(order.status === 'confirming' ? await settle(ctx, order) : order);
}

export async function listOrders(ctx, user) {
  const orders = await ctx.store.list(`orders/${user.uid}/`);
  return orders.map(viewOrder).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function cancelOrder(ctx, user, id) {
  await loadOrder(ctx.store, user.uid, id);
  const order = await ctx.store.mutate(orderKey(user.uid, id), (o) => {
    if (o.status === 'cancelled') return undefined;
    if (o.status !== 'pending') throw new HttpError(409, 'CANNOT_CANCEL', '이 단계에서는 직접 취소할 수 없어요. 1:1 문의로 알려 주세요.');
    return { ...o, status: 'cancelled' };
  });
  if (order.kind !== 'shipping') await release(ctx.store, await findProduct(ctx, order.slug), id);
  return viewOrder(order);
}

// 배송비 환불: 발송 전에만 하고, 환불되면 배송 신청을 취소해 카드를 보관함으로 되돌립니다.
async function refundShipping(ctx, adapter, order) {
  await holdShipping(ctx, order);
  await finish(ctx, order, ['paid'], { status: 'refunding' });
  const outcome = await adapter.cancel(ctx.settings, { paymentKey: order.paymentKey, pgOrderId: order.pgOrderId, amount: order.amount });
  if (outcome.result === 'unknown') {
    throw new HttpError(502, 'REFUND_UNKNOWN', '결제사 응답을 받지 못했어요. 환불 버튼을 다시 눌러 결과를 확인해 주세요.');
  }
  if (outcome.result !== 'cancelled') {
    await resumeShipping(ctx, order);
    await finish(ctx, order, ['refunding'], { status: 'paid' });
    throw new HttpError(502, 'REFUND_FAILED', outcome.message);
  }
  await closeShipping(ctx, order);
  return finish(ctx, order, ['refunding'], { status: 'refunded', refundedAt: now() });
}

// 관리자 환불: 개봉 전 주문만, 결제사 취소가 확인된 뒤 번호를 다시 판매 상태로 돌립니다.
export async function refundOrder(ctx, uid, id) {
  const adapter = paymentAdapter(ctx.settings);
  if (!adapter) throw new HttpError(503, 'PAYMENT_OFF', '결제 연동이 꺼져 있어요.');
  const order = await loadOrder(ctx.store, uid, id);
  if (!['paid', 'refunding'].includes(order.status)) throw new HttpError(409, 'CANNOT_REFUND', '결제 완료된 주문만 환불할 수 있어요.');
  if (order.kind === 'shipping') return refundShipping(ctx, adapter, order);
  const product = await findProduct(ctx, order.slug);
  // 환불하는 동안 개봉 처리되지 않도록 번호에 표시합니다.
  await changeBoard(ctx.store, product, (map) => {
    const entries = order.numbers.map((n) => map[n]);
    if (entries.some((e) => e?.orderId === id && e.s === 'opened')) {
      throw new HttpError(409, 'ALREADY_OPENED', '개봉한 번호가 있어 여기서 전액 환불할 수 없어요. 결제사 화면에서 처리해 주세요.');
    }
    for (const e of entries) if (e?.orderId === id) e.refunding = true;
    return true;
  });
  await finish(ctx, order, ['paid'], { status: 'refunding' });
  const outcome = await adapter.cancel(ctx.settings, { paymentKey: order.paymentKey, pgOrderId: order.pgOrderId, amount: order.amount });
  if (outcome.result === 'unknown') {
    throw new HttpError(502, 'REFUND_UNKNOWN', '결제사 응답을 받지 못했어요. 환불 버튼을 다시 눌러 결과를 확인해 주세요.');
  }
  const refunded = outcome.result === 'cancelled';
  await changeBoard(ctx.store, product, (map) => {
    for (const n of order.numbers) {
      if (map[n]?.orderId !== id) continue;
      if (refunded) delete map[n];
      else delete map[n].refunding;
    }
    return true;
  });
  if (!refunded) {
    await finish(ctx, order, ['refunding'], { status: 'paid' });
    throw new HttpError(502, 'REFUND_FAILED', outcome.message);
  }
  for (const n of order.numbers) await removeVaultItem(ctx.store, uid, id, n);
  return finish(ctx, order, ['refunding'], { status: 'refunded', refundedAt: now() });
}
