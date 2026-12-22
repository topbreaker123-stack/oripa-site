// 요청·응답 공통 도구: 오류 형식, 입력 검증, 쿠키, 출처 확인
export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function json(data, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

export function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

export async function readJson(req, maxBytes = 64 * 1024) {
  if (Number(req.headers.get('content-length') || 0) > maxBytes) {
    throw new HttpError(413, 'TOO_LARGE', '보내는 내용이 너무 커요.');
  }
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) throw new HttpError(413, 'TOO_LARGE', '보내는 내용이 너무 커요.');
  let body;
  try {
    body = JSON.parse(text || '{}');
  } catch {
    throw new HttpError(400, 'BAD_JSON', '요청 형식이 올바르지 않아요.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'BAD_JSON', '요청 형식이 올바르지 않아요.');
  }
  return body;
}

// 다른 사이트에서 몰래 보낸 변경 요청(CSRF)을 막습니다.
export function assertSameOrigin(req, siteUrl) {
  const origin = req.headers.get('origin');
  const allowed = [new URL(req.url).origin, siteUrl && new URL(siteUrl).origin];
  if (!origin || !allowed.includes(origin)) {
    throw new HttpError(403, 'BAD_ORIGIN', '허용되지 않은 요청이에요.');
  }
  // 일반 폼으로는 보낼 수 없는 형식만 받아, 다른 사이트의 폼이 흉내 낼 수 없게 합니다.
  if (!(req.headers.get('content-type') || '').startsWith('application/json')) {
    throw new HttpError(415, 'BAD_CONTENT_TYPE', '요청 형식이 올바르지 않아요.');
  }
}

// 모든 API 응답에 붙이는 보안 헤더. 화면 파일의 헤더는 netlify.toml 에 있습니다.
const API_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; sandbox",
};
export function harden(response) {
  for (const [name, value] of Object.entries(API_HEADERS)) response.headers.set(name, value);
  return response;
}

export function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export function cookie(name, value, { maxAge, secure, sameSite = 'Lax' }) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

export function text(value, label, { min = 1, max = 200, pattern, optional = false } = {}) {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v && optional) return '';
  if (v.length < min) {
    throw new HttpError(400, 'INVALID', min > 1 ? `${label}: ${min}자 이상 입력해 주세요.` : `${label}: 내용을 입력해 주세요.`);
  }
  if (v.length > max) throw new HttpError(400, 'INVALID', `${label}: ${max}자까지 입력할 수 있어요.`);
  if (pattern && !pattern.test(v)) throw new HttpError(400, 'INVALID', `${label}: 형식을 확인해 주세요.`);
  return v;
}

export function integer(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, 'INVALID', `${label}: ${min}부터 ${max} 사이로 입력해 주세요.`);
  }
  return value;
}

// 로그인 뒤 돌아갈 주소는 우리 사이트 안의 경로만 허용합니다.
export function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.length > 500) return '/';
  try {
    const url = new URL(value, 'https://internal.invalid');
    return url.origin === 'https://internal.invalid' ? url.pathname + url.search : '/';
  } catch {
    return '/';
  }
}
