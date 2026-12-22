// 번호판: 1번부터 마지막 번호까지의 판매·개봉 상태.
// 상품 하나의 상태를 문서 하나에 모아, 여러 번호를 한 번에(전부 성공 또는 전부 실패) 바꿉니다.
//
// 번호 상태(s)
//   (없음)    남음
//   reserved  주문 확인·결제 중. until 이 지나면 자동으로 남음 처리. paying 이면 결제 승인 중이라 풀리지 않음
//   sold      판매됨
//   opened    개봉됨
// 판매 경로(ch): site 홈페이지, smartstore 스마트스토어, offline 그 외
import { randomInt } from 'node:crypto';
import products from '../public/data/products.js';
import { HttpError } from './http.mjs';

export const RESERVE_MINUTES = 10;

export function findProduct(slug) {
  const product = products.find((p) => p.slug === slug);
  if (!product) throw new HttpError(404, 'NO_PRODUCT', '상품을 찾을 수 없어요.');
  return product;
}

export const boardKey = (slug) => `boards/${slug}`;
const emptyBoard = () => ({ rev: 0, updatedAt: null, numbers: {} });

export function stateOf(entry, now = Date.now()) {
  if (!entry) return 'available';
  if (entry.s === 'reserved' && !entry.paying && entry.until <= now) return 'available';
  return entry.s;
}

export async function loadBoard(store, product) {
  return (await store.get(boardKey(product.slug))) || emptyBoard();
}

export function changeBoard(store, product, change) {
  return store.mutate(boardKey(product.slug), (doc) => {
    const board = doc || emptyBoard();
    if (change(board.numbers) === false) return undefined;
    return { ...board, rev: board.rev + 1, updatedAt: new Date().toISOString() };
  });
}

// 누구나 볼 수 있는 정보만 담습니다. 구매자, 주문번호, 개봉 결과는 들어가지 않습니다.
// cells 는 번호 순서대로 한 글자씩: - 남음, r 결제 중, s 판매, o 개봉
export function publicBoard(product, board) {
  const letters = { available: '-', reserved: 'r', sold: 's', opened: 'o' };
  const counts = { available: 0, reserved: 0, sold: 0, opened: 0 };
  let cells = '';
  for (let n = 1; n <= product.total; n += 1) {
    const s = stateOf(board.numbers[n]);
    counts[s] += 1;
    cells += letters[s];
  }
  return { slug: product.slug, total: product.total, rev: board.rev, updatedAt: board.updatedAt, counts, cells };
}

export async function reserve(store, product, { orderId, uid, qty, wanted }) {
  let numbers = [];
  await changeBoard(store, product, (map) => {
    const now = Date.now();
    const mine = Object.keys(map).filter((n) => map[n].orderId === orderId);
    if (mine.length) {
      numbers = mine.map(Number);
      return false;
    }
    for (const [n, entry] of Object.entries(map)) {
      if (entry.s === 'reserved' && entry.uid === uid && entry.paying) {
        throw new HttpError(409, 'PAYMENT_IN_PROGRESS', '확인 중인 결제가 있어요. 주문 내역에서 결과를 먼저 확인해 주세요.');
      }
      // 시간이 지난 예약과, 같은 회원이 결제하지 않고 남겨 둔 예약을 정리합니다.
      if (stateOf(entry, now) === 'available' || (entry.s === 'reserved' && entry.uid === uid)) delete map[n];
    }
    const taken = wanted.filter((n) => map[n]);
    if (taken.length) {
      throw new HttpError(409, 'NUMBER_TAKEN', `${taken.join(', ')}번은 방금 다른 분이 선택했어요. 다른 번호를 골라 주세요.`, { taken });
    }
    const free = [];
    for (let n = 1; n <= product.total; n += 1) if (!map[n] && !wanted.includes(n)) free.push(n);
    if (wanted.length + free.length < qty) {
      throw new HttpError(409, 'OUT_OF_STOCK', `남은 수량이 ${wanted.length + free.length}구예요. 수량을 줄여 주세요.`);
    }
    numbers = [...wanted];
    while (numbers.length < qty) numbers.push(...free.splice(randomInt(free.length), 1));
    const until = now + RESERVE_MINUTES * 60_000;
    for (const n of numbers) map[n] = { s: 'reserved', orderId, uid, until };
    return true;
  });
  return numbers.sort((a, b) => a - b);
}

export function release(store, product, orderId) {
  return changeBoard(store, product, (map) => {
    const mine = Object.keys(map).filter((n) => map[n].orderId === orderId && map[n].s === 'reserved');
    for (const n of mine) delete map[n];
    return mine.length > 0;
  });
}

// 결제 승인 직전에 번호를 고정합니다. 하나라도 이 주문의 것이 아니면 false 이고, 승인은 진행되지 않습니다.
export async function lockForPayment(store, product, order) {
  let ok = false;
  await changeBoard(store, product, (map) => {
    const entries = order.numbers.map((n) => map[n]);
    ok = entries.every((e) => e && e.orderId === order.id);
    if (!ok || entries.every((e) => e.s !== 'reserved' || e.paying)) return false;
    for (const e of entries) if (e.s === 'reserved') e.paying = true;
    return true;
  });
  return ok;
}

export function markSold(store, product, order) {
  return changeBoard(store, product, (map) => {
    let changed = false;
    for (const n of order.numbers) {
      if (map[n]?.s === 'reserved' && map[n].orderId === order.id) {
        map[n] = { s: 'sold', ch: 'site', orderId: order.id, uid: order.uid, soldAt: new Date().toISOString() };
        changed = true;
      }
    }
    return changed;
  });
}
