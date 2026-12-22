// 관리자 기능: 번호 상태 변경(스마트스토어 판매분, 방송 개봉), 목록 조회
import { HttpError, integer, text } from './http.mjs';
import { changeBoard, findProduct, loadBoard, publicBoard, stateOf } from './board.mjs';
import { syncVaultItem, vaultItem } from './vault.mjs';

export async function adminBoard(ctx, slug) {
  const product = findProduct(slug);
  const board = await loadBoard(ctx.store, product);
  const numbers = {};
  for (const [n, e] of Object.entries(board.numbers)) {
    const s = stateOf(e);
    if (s !== 'available') numbers[n] = { s, ch: e.ch, orderId: e.orderId, uid: e.uid, result: e.result, paying: e.paying };
  }
  return { ...publicBoard(product, board), numbers };
}

export async function setNumbers(ctx, body) {
  const product = findProduct(body.slug);
  const list = Array.isArray(body.numbers) ? [...new Set(body.numbers)] : [];
  if (!list.length || list.length > product.total) throw new HttpError(400, 'INVALID', '번호를 선택해 주세요.');
  list.forEach((n) => integer(n, '번호', 1, product.total));
  if (!['sold', 'opened', 'available'].includes(body.state)) throw new HttpError(400, 'INVALID', '바꿀 상태를 선택해 주세요.');
  const channel = body.channel === 'offline' ? 'offline' : 'smartstore';
  const result = text(body.result, '카드 이름', { max: 80, optional: true });
  if (result && list.length > 1) throw new HttpError(400, 'INVALID', '카드 이름은 번호를 하나만 선택했을 때 저장할 수 있어요.');

  // 이미 배송을 신청한 카드는 개봉 전으로 되돌릴 수 없습니다.
  if (body.state !== 'opened') {
    const current = await loadBoard(ctx.store, product);
    for (const n of list) {
      const e = current.numbers[n];
      if (e?.s === 'opened' && e.uid && ['requested', 'shipped'].includes((await vaultItem(ctx.store, e.uid, e.orderId, n))?.status)) {
        throw new HttpError(409, 'SHIPPING', `${n}번은 배송 신청된 카드라 되돌릴 수 없어요.`);
      }
    }
  }

  const board = await changeBoard(ctx.store, product, (map) => {
    const at = new Date().toISOString();
    for (const n of list) {
      const cur = map[n];
      if (cur?.paying) throw new HttpError(409, 'PAYING', `${n}번은 홈페이지에서 결제 승인 중이에요. 잠시 후 다시 해 주세요.`);
      if (cur?.refunding) throw new HttpError(409, 'REFUNDING', `${n}번은 환불 처리 중이에요.`);
      const kept = cur && cur.s !== 'reserved' ? cur : { ch: channel, soldAt: at };
      if (body.state === 'available') {
        if (kept.ch === 'site') throw new HttpError(409, 'SITE_ORDER', `${n}번은 홈페이지 주문이에요. 주문 탭에서 환불해 주세요.`);
        delete map[n];
      } else if (body.state === 'sold') {
        const { openedAt, result: _old, ...rest } = kept;
        map[n] = { ...rest, s: 'sold' };
      } else {
        map[n] = { ...kept, s: 'opened', openedAt: kept.openedAt || at, ...(result ? { result } : {}) };
      }
    }
    return true;
  });
  for (const n of list) await syncVaultItem(ctx.store, product, n, board.numbers[n]);
  return adminBoard(ctx, product.slug);
}

const newest = (a, b) => b.createdAt.localeCompare(a.createdAt);

export async function adminList(ctx, kind) {
  const [rows, users] = await Promise.all([ctx.store.list(`${kind}/`), ctx.store.list('users/')]);
  const names = new Map(users.map((u) => [u.uid, { name: u.name, email: u.email }]));
  return rows.sort(newest).slice(0, 500).map((r) => ({ ...r, paymentKey: undefined, user: names.get(r.uid) || null }));
}
