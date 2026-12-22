// 예시 데이터를 저장소에 넣습니다. 번호판이 이미 있으면 아무것도 하지 않습니다.
import { createHash, randomUUID } from 'node:crypto';
import products from '../public/data/products.js';
import site from '../public/data/site.js';
import { userId } from '../server/auth.mjs';
import { boardKey } from '../server/board.mjs';
import { syncVaultItem } from '../server/vault.mjs';
import * as sample from './sample.mjs';

export async function seed(store) {
  const product = products[0];
  if (await store.get(boardKey(product.slug))) return false;
  const now = new Date().toISOString();
  const uid = userId('test', sample.member.name);
  const orderId = `bb${createHash('sha256').update('sample').digest('hex').slice(0, 24)}`;
  const numbers = {};
  for (const n of sample.smartstoreSold) numbers[n] = { s: 'sold', ch: 'smartstore', soldAt: now };
  for (const n of sample.smartstoreOpened) numbers[n] = { s: 'opened', ch: 'smartstore', soldAt: now, openedAt: now };
  for (const m of sample.memberNumbers) {
    numbers[m.number] = { s: m.state, ch: 'site', orderId, uid, soldAt: m.openedAt || now, openedAt: m.openedAt, result: m.result };
  }
  await store.create(boardKey(product.slug), { rev: 1, updatedAt: now, numbers });
  await store.create(`users/${uid}`, {
    uid, name: sample.member.name, email: '', createdAt: now,
    consent: { version: site.policy.version, at: now }, adult: { status: 'verified', verifiedAt: now, provider: 'test' },
  });
  const list = sample.memberNumbers.map((m) => m.number);
  await store.create(`orders/${uid}/${orderId}`, {
    id: orderId, uid, slug: product.slug, productName: product.name, unitPrice: product.price, qty: list.length, numbers: list,
    amount: product.price * list.length, status: 'paid', attempt: 1, pgOrderId: `${orderId}-1`, paymentKey: 'test_paid_sample',
    method: 'CARD', createdAt: now, expiresAt: now, paidAt: now,
  });
  for (const n of list) await syncVaultItem(store, product, n, numbers[n]);
  for (const q of sample.inquiries) {
    const id = randomUUID();
    await store.create(`inquiries/${uid}/${id}`, {
      id, uid, category: q.category, title: q.title, content: q.content, files: [], createdAt: now,
      status: q.answer ? 'answered' : 'open', answer: q.answer && { content: q.answer, at: now },
    });
  }
  return true;
}
