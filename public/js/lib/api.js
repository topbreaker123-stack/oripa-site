// 서버 요청과 로그인 상태
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || '연결이 원활하지 않아요. 잠시 후 다시 시도해 주세요.');
    this.status = status;
    this.code = body?.code || 'NETWORK';
    this.taken = body?.taken;
  }
}

async function call(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new ApiError(res.status, data?.error);
  return data;
}

export const get = (path) => call('GET', path);
export const post = (path, body = {}) => call('POST', path, body);

export const session = { user: null, mode: 'live', features: {} };
export async function refreshSession() {
  Object.assign(session, await get('/api/me'));
  return session;
}
