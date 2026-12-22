// 데이터 저장소. Netlify Blobs 에 JSON 문서로 저장합니다.
// 다른 DB 로 옮길 때는 이 파일의 다섯 함수(get, create, mutate, remove, list)만 다시 만들면 됩니다.
//
// 저장 구조
//   boards/{상품}                     번호별 판매·개봉 상태
//   users/{회원}                      회원, 약관 동의, 성인인증 결과
//   orders/{회원}/{주문}              주문과 결제 상태
//   vault/{회원}/{주문}-{번호}        보관함 항목
//   shipping/{회원}/{신청}            배송 신청
//   inquiries/{회원}/{문의}           1:1 문의와 답변
//   files/{회원}/{파일}               문의 첨부 이미지
//   sheet/state                       구글 시트에서 마지막으로 읽은 값과 동기화 기록(카드 금액 포함, 비공개)
//   limits/{종류}/{대상}              반복 시도 제한 기록
//   admin-sessions/{번호}              관리자 로그인 기록(로그아웃하면 삭제)
import { getStore } from '@netlify/blobs';
import { HttpError } from './http.mjs';

const queues = new Map();

// 같은 서버 안에서 같은 문서를 고치는 작업은 줄을 세워 충돌을 줄입니다.
async function inOrder(key, job) {
  const before = queues.get(key) || Promise.resolve();
  const run = before.then(job, job);
  const tail = run.catch(() => {});
  queues.set(key, tail);
  try {
    return await run;
  } finally {
    if (queues.get(key) === tail) queues.delete(key);
  }
}

export function openStore(name) {
  const raw = getStore({ name, consistency: 'strong' });

  const get = (key) => raw.get(key, { type: 'json' });

  const create = async (key, value) => (await raw.setJSON(key, value, { onlyIfNew: true })).modified;

  // 읽은 뒤 바뀌지 않았을 때만 저장하고, 그 사이 바뀌었으면 다시 읽어 시도합니다.
  // 서로 다른 서버에서 동시에 주문해도 같은 번호가 두 번 팔리지 않는 이유입니다.
  const mutate = (key, change) =>
    inOrder(`${name}:${key}`, async () => {
      for (let attempt = 0; attempt < 15; attempt += 1) {
        const found = await raw.getWithMetadata(key, { type: 'json' });
        const next = change(found ? structuredClone(found.data) : null);
        if (next === undefined) return found ? found.data : null;
        const { modified } = await raw.setJSON(key, next, found ? { onlyIfMatch: found.etag } : { onlyIfNew: true });
        if (modified) return next;
        await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (attempt + 1)));
      }
      throw new HttpError(503, 'BUSY', '지금 요청이 많아요. 잠시 후 다시 시도해 주세요.');
    });

  const remove = (key) => raw.delete(key);

  const list = async (prefix) => {
    const { blobs } = await raw.list({ prefix });
    const rows = [];
    for (let i = 0; i < blobs.length; i += 40) {
      rows.push(...(await Promise.all(blobs.slice(i, i + 40).map((b) => get(b.key)))));
    }
    return rows.filter(Boolean);
  };

  return { get, create, mutate, remove, list };
}

// 일정 시간 안에 정해진 횟수만 허용합니다.
export async function limit(store, kind, who, max, minutes, message) {
  const now = Date.now();
  await store.mutate(`limits/${kind}/${who}`, (doc) => {
    const hits = (doc?.hits || []).filter((t) => t > now - minutes * 60_000);
    if (hits.length >= max) throw new HttpError(429, 'TOO_MANY', message);
    return { hits: [...hits, now] };
  });
}
