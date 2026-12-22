// 보관함과 배송 신청
// 항목 상태: waiting 개봉 대기 → stored 보관 중 → requested 배송 신청 → shipped 발송 완료
// 입고일은 개봉한 날이고, 보관 기간은 입고일부터 site.storageMonths 개월입니다.
import { shippingFee } from '../public/data/shipping.js';
import site from '../public/data/site.js';
import { HttpError, text } from './http.mjs';
import { addMonthsEnd, daysLeft } from './time.mjs';

const itemKey = (uid, id) => `vault/${uid}/${id}`;

// 번호판의 상태를 구매자의 보관함에 반영합니다. 여러 번 불러도 결과가 같습니다.
export function syncVaultItem(store, product, number, entry) {
  if (!entry?.uid || !['sold', 'opened'].includes(entry.s)) return null;
  const id = `${entry.orderId}-${number}`;
  return store.mutate(itemKey(entry.uid, id), (old) => {
    const item = old || { id, uid: entry.uid, orderId: entry.orderId, slug: product.slug, productName: product.name, number, purchasedAt: entry.soldAt };
    if (['requested', 'shipped'].includes(item.status)) return { ...item, cardName: entry.result || item.cardName };
    if (entry.s === 'sold') return { ...item, status: 'waiting', cardName: null, storedAt: null, expiresAt: null };
    return {
      ...item,
      status: 'stored',
      cardName: entry.result || null,
      storedAt: entry.openedAt,
      expiresAt: addMonthsEnd(entry.openedAt, site.storageMonths),
    };
  });
}

export const removeVaultItem = (store, uid, orderId, number) => store.remove(itemKey(uid, `${orderId}-${number}`));
export const vaultItem = (store, uid, orderId, number) => store.get(itemKey(uid, `${orderId}-${number}`));

export function viewItem(item, now = Date.now()) {
  const { id, orderId, slug, productName, number, cardName, status, purchasedAt, storedAt, expiresAt, shippingId } = item;
  const left = expiresAt ? daysLeft(expiresAt, now) : null;
  let shown = status;
  if (status === 'stored') {
    if (Date.parse(expiresAt) < now) shown = 'expired';
    else if (left <= site.storageSoonDays) shown = 'soon';
  }
  return { id, orderId, slug, productName, number, cardName, status: shown, purchasedAt, storedAt, expiresAt, daysLeft: left, shippingId };
}

export async function listVault(ctx, user) {
  const [items, shipping] = await Promise.all([ctx.store.list(`vault/${user.uid}/`), ctx.store.list(`shipping/${user.uid}/`)]);
  return {
    items: items.map((i) => viewItem(i)).sort((a, b) => (b.storedAt || b.purchasedAt).localeCompare(a.storedAt || a.purchasedAt) || a.number - b.number),
    shipping: shipping
      .map(({ id, status, items: list, createdAt, fee, carrier, tracking, shippedAt }) => ({ id, status, items: list, createdAt, fee, carrier, tracking, shippedAt }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

// 배송 신청 내용을 확인하고 배송비를 계산합니다. 카드는 배송비 결제를 승인하기 직전에 잡습니다.
export async function quoteShipping(ctx, user, body) {
  const ids = Array.isArray(body.items) ? [...new Set(body.items)] : [];
  if (!ids.length || ids.length > 100 || ids.some((i) => !/^bb[0-9a-f]{24}-\d{1,4}$/.test(i))) {
    throw new HttpError(400, 'INVALID', '배송받을 카드를 선택해 주세요.');
  }
  const address = {
    name: text(body.name, '받는 분', { max: 40 }),
    phone: text(body.phone, '휴대폰 번호', { max: 13, pattern: /^01\d-?\d{3,4}-?\d{4}$/ }),
    postcode: text(body.postcode, '우편번호', { max: 5, pattern: /^\d{5}$/ }),
    address1: text(body.address1, '주소', { max: 120 }),
    address2: text(body.address2, '상세 주소', { max: 120, optional: true }),
    memo: text(body.memo, '배송 메모', { max: 100, optional: true }),
  };
  const items = await Promise.all(ids.map((id) => ctx.store.get(itemKey(user.uid, id))));
  items.forEach(assertShippable);
  const fee = shippingFee(address.postcode, address.address1);
  return {
    address,
    amount: fee.amount,
    remote: fee.remote,
    items: items.map((i) => ({ id: i.id, number: i.number, productName: i.productName, cardName: i.cardName })),
  };
}

function assertShippable(item) {
  if (!item) throw new HttpError(404, 'NO_ITEM', '보관함에서 카드를 찾을 수 없어요.');
  if (!['stored', 'soon'].includes(viewItem(item).status)) {
    throw new HttpError(409, 'NOT_SHIPPABLE', `${item.number}번 카드는 지금 배송 신청을 할 수 없어요. 보관함을 새로고침해 주세요.`);
  }
}

// 배송비 주문의 카드를 이 주문 몫으로 잡습니다. 하나라도 안 되면 모두 되돌리고 false 입니다.
export async function claimItems(ctx, order) {
  try {
    for (const { id } of order.items) {
      await ctx.store.mutate(itemKey(order.uid, id), (item) => {
        if (item?.shippingId === order.id) return undefined;
        assertShippable(item);
        return { ...item, status: 'requested', shippingId: order.id };
      });
    }
    return true;
  } catch (error) {
    if (!(error instanceof HttpError) || error.status >= 500) throw error;
    await releaseItems(ctx, order);
    return false;
  }
}

export async function releaseItems(ctx, order) {
  for (const { id } of order.items) {
    await ctx.store.mutate(itemKey(order.uid, id), (item) =>
      item?.shippingId === order.id && item.status === 'requested' ? { ...item, status: 'stored', shippingId: undefined } : undefined);
  }
}

const shippingKey = (uid, id) => `shipping/${uid}/${id}`;

export const openShipping = (ctx, { uid, id, address, items, amount, remote }) =>
  ctx.store.create(shippingKey(uid, id), { id, uid, status: 'requested', createdAt: new Date().toISOString(), address, items, fee: amount, remote });

// 배송비 환불을 시작하면 발송 처리를 막고, 끝나면 신청을 지우고 카드를 보관함으로 되돌립니다.
export const holdShipping = (ctx, order) =>
  ctx.store.mutate(shippingKey(order.uid, order.id), (s) => {
    if (s?.status === 'shipped') throw new HttpError(409, 'SHIPPED', '이미 발송한 배송 신청이라 배송비를 환불할 수 없어요.');
    return s ? { ...s, status: 'refunding' } : undefined;
  });
export const resumeShipping = (ctx, order) =>
  ctx.store.mutate(shippingKey(order.uid, order.id), (s) => (s?.status === 'refunding' ? { ...s, status: 'requested' } : undefined));
export async function closeShipping(ctx, order) {
  await releaseItems(ctx, order);
  await ctx.store.remove(shippingKey(order.uid, order.id));
}

export async function markShipped(ctx, body) {
  const uid = text(body.uid, '회원', { max: 40, pattern: /^u[0-9a-f]{24}$/ });
  const id = text(body.id, '배송 신청', { max: 40, pattern: /^bb[0-9a-f]{24}$/ });
  const carrier = text(body.carrier, '택배사', { max: 30 });
  const tracking = text(body.tracking, '운송장 번호', { max: 40, pattern: /^[\w-]+$/ });
  const doc = await ctx.store.mutate(shippingKey(uid, id), (s) => {
    if (!s) throw new HttpError(404, 'NO_SHIPPING', '배송 신청을 찾을 수 없어요.');
    if (s.status === 'refunding') throw new HttpError(409, 'REFUNDING', '배송비를 환불하고 있는 신청이에요.');
    return { ...s, status: 'shipped', carrier, tracking, shippedAt: new Date().toISOString() };
  });
  for (const i of doc.items) {
    await ctx.store.mutate(itemKey(uid, i.id), (cur) => (cur ? { ...cur, status: 'shipped' } : undefined));
  }
  return doc;
}
