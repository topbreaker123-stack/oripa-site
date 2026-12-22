// 상품 정보. public/data 의 기본값에 구글 시트의 값을 덮어씁니다.
// 카드 금액은 adminSheet(관리자 전용)에서만 다루고, 상품 객체에는 이름만 담습니다.
import products from '../public/data/products.js';
import { HttpError } from './http.mjs';
import { profit } from './profit.mjs';
import { SHEET_PRODUCT, sheetState } from './sheet.mjs';

const nameOr = (hit, fallback) => hit?.name || fallback;

function overlay(product, data) {
  if (!data || product !== SHEET_PRODUCT) return product;
  return {
    ...product,
    name: data.name,
    total: data.total,
    price: data.price,
    hits: product.hits.map((fallback, i) => nameOr(data.hits[i], fallback)),
  };
}

export async function findProduct(ctx, slug) {
  const product = products.find((p) => p.slug === slug);
  if (!product) throw new HttpError(404, 'NO_PRODUCT', '상품을 찾을 수 없어요.');
  return product === SHEET_PRODUCT ? overlay(product, (await sheetState(ctx))?.data) : product;
}

// 방문자에게 보내는 상품 정보. 내보낼 항목을 하나씩 적어, 새 값이 실수로 섞이지 않게 합니다.
export async function publicProducts(ctx) {
  const data = (await sheetState(ctx))?.data;
  return products.map((p) => {
    const { slug, name, summary, price, total, maxPerOrder, status, image, hits, rest, lastOne } = overlay(p, data);
    return { slug, name, summary, price, total, maxPerOrder, status, image, hits: hits.map(String), rest, lastOne };
  });
}

// 관리자 전용: 동기화 상태와 이득구간
export function adminSheet(ctx, state) {
  const data = state?.data;
  const product = overlay(SHEET_PRODUCT, data);
  return {
    connected: Boolean(ctx.settings.sheet),
    syncedAt: state?.syncedAt || null,
    lastAttempt: state?.lastAttempt || null,
    usingDefaults: !data,
    name: product.name,
    total: product.total,
    price: product.price,
    cards: product.hits.map((name, i) => {
      const amount = data?.hits[i]?.amount ?? null;
      return { no: i + 1, name, amount, ...profit(amount, product.price) };
    }),
  };
}
