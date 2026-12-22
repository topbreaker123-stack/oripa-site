// 상품 정보. 서버가 구글 시트 값을 반영해 보내 주고, 서버에 연결되지 않으면 기본값(data/products.js)을 씁니다.
import defaults from '/data/products.js';
import { get } from './api.js';

let list = defaults;
let loadedAt = 0;

export async function loadProducts({ force = false } = {}) {
  if (force || Date.now() - loadedAt > 30_000) {
    try {
      list = await get('/api/products');
      loadedAt = Date.now();
    } catch { /* 마지막 값이나 기본값을 그대로 씁니다. */ }
  }
  return list;
}

export const cachedProduct = (slug) => list.find((p) => p.slug === slug);
export const outdated = (shown, now) => ['name', 'price', 'total'].some((k) => shown[k] !== now[k]);
