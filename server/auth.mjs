// 로그인 쿠키, 구글 로그인, 관리자 로그인
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import site from '../public/data/site.js';
import { HttpError, cookie, parseCookies, redirect, safeNext } from './http.mjs';
import { logError } from './log.mjs';

const DAY = 86400;
const b64 = (v) => Buffer.from(v).toString('base64url');
const sha = (v) => createHash('sha256').update(v).digest();
const sameText = (a, b) => timingSafeEqual(sha(a), sha(b));

function mac(settings, purpose, payload) {
  if (!settings.secret) throw new HttpError(503, 'NOT_CONFIGURED', '로그인 설정이 아직 끝나지 않았어요.');
  return createHmac('sha256', settings.secret).update(`${purpose}.${payload}`).digest('base64url');
}

function seal(settings, purpose, data, maxAge) {
  const payload = b64(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + maxAge }));
  return `${payload}.${mac(settings, purpose, payload)}`;
}

function unseal(settings, purpose, token) {
  if (!settings.secret || !token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig || !sameText(sig, mac(settings, purpose, payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() / 1000 ? data : null;
  } catch {
    return null;
  }
}

// 내 컴퓨터(localhost)가 아니면 언제나 Secure 쿠키만 씁니다.
const isSecure = (req) => !['localhost', '127.0.0.1'].includes(new URL(req.url).hostname);
const cookieName = (req, name) => (isSecure(req) ? `__Host-${name}` : name);

function setCookie(ctx, name, value, maxAge, sameSite) {
  return cookie(cookieName(ctx.req, name), value, { maxAge, secure: isSecure(ctx.req), sameSite });
}

// 접속 주소는 그대로 저장하지 않고 변환한 값만 씁니다.
export const ipKey = (ctx) => createHmac('sha256', ctx.settings.secret || 'no-secret').update(ctx.ip || 'unknown').digest('hex').slice(0, 24);

const readCookie = (ctx, name) => parseCookies(ctx.req)[cookieName(ctx.req, name)];

// ── 회원 ─────────────────────────────────────────────
export const userId = (kind, id) => `u${sha(`${kind}:${id}`).toString('hex').slice(0, 24)}`;

export async function currentUser(ctx) {
  const session = unseal(ctx.settings, 'session', readCookie(ctx, 'bb_session'));
  return session ? ctx.store.get(`users/${session.uid}`) : null;
}

export async function requireUser(ctx) {
  const user = await currentUser(ctx);
  if (!user) throw new HttpError(401, 'LOGIN_REQUIRED', '로그인이 필요해요.');
  return user;
}

export const hasConsent = (user) => user.consent?.version === site.policy.version;

// 약관 동의와 성인인증을 모두 마친 회원만 통과합니다. 구매 관련 API 는 전부 이 함수를 거칩니다.
export async function requireBuyer(ctx) {
  const user = await requireUser(ctx);
  if (!hasConsent(user)) throw new HttpError(403, 'CONSENT_REQUIRED', '약관에 먼저 동의해 주세요.');
  if (user.adult?.status !== 'verified') throw new HttpError(403, 'ADULT_REQUIRED', '성인인증을 마쳐야 구매할 수 있어요.');
  return user;
}

export async function signIn(ctx, { kind, id, name, email }) {
  const uid = userId(kind, id);
  const now = new Date().toISOString();
  await ctx.store.mutate(`users/${uid}`, (u) => ({
    ...(u || { uid, createdAt: now, consent: null, adult: { status: 'none' } }),
    name,
    email,
    lastLoginAt: now,
  }));
  return setCookie(ctx, 'bb_session', seal(ctx.settings, 'session', { uid }, 7 * DAY), 7 * DAY);
}

export const signOutCookie = (ctx) => setCookie(ctx, 'bb_session', '', 0);

// ── 구글 로그인(OpenID Connect, 서버 방식) ─────────────
const callbackUrl = (ctx) => `${ctx.settings.siteUrl || new URL(ctx.req.url).origin}/api/auth/google/callback`;

export function googleStart(ctx) {
  const { google } = ctx.settings;
  if (!google) return redirect('/login?error=not_configured');
  const state = randomBytes(24).toString('base64url');
  const nonce = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const next = safeNext(ctx.url.searchParams.get('next'));
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: callbackUrl(ctx),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: sha(verifier).toString('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return redirect(url.toString(), [
    setCookie(ctx, 'bb_oauth', seal(ctx.settings, 'oauth', { state, nonce, verifier, next }, 600), 600),
  ]);
}

export async function googleCallback(ctx) {
  const { google } = ctx.settings;
  const clear = setCookie(ctx, 'bb_oauth', '', 0);
  const saved = unseal(ctx.settings, 'oauth', readCookie(ctx, 'bb_oauth'));
  const q = ctx.url.searchParams;
  const fail = (code) => redirect(`/login?error=${code}&next=${encodeURIComponent(saved?.next || '/')}`, [clear]);
  if (q.get('error')) return fail('cancelled');
  if (!google || !saved || !q.get('code') || !sameText(q.get('state') || '', saved.state)) return fail('expired');

  let claims;
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: q.get('code'),
        client_id: google.clientId,
        client_secret: google.clientSecret,
        redirect_uri: callbackUrl(ctx),
        grant_type: 'authorization_code',
        code_verifier: saved.verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`token ${res.status}`);
    const { id_token: idToken } = await res.json();
    // 토큰을 구글 서버에서 HTTPS 로 직접 받았으므로 내용(발급자, 대상, 만료, nonce)을 확인합니다.
    claims = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString());
  } catch (error) {
    logError('google login', error);
    return fail('failed');
  }
  const valid =
    ['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) &&
    claims.aud === google.clientId &&
    claims.exp > Date.now() / 1000 &&
    claims.nonce === saved.nonce &&
    claims.sub;
  if (!valid) return fail('failed');

  const session = await signIn(ctx, {
    kind: 'google',
    id: claims.sub,
    name: claims.name || '회원',
    email: claims.email_verified ? claims.email : '',
  });
  return redirect(`/verify?next=${encodeURIComponent(saved.next)}`, [session, clear]);
}

// ── 관리자 ───────────────────────────────────────────
const ADMIN_HOURS = 4;
const TRIES = 5; // 같은 접속 주소에서 이만큼 틀리면 잠급니다.
const LOCK_MINUTES = 15; // 다시 틀려 잠길 때마다 두 배로 늘어나고, 최대 하루입니다.
const FAIL_DELAY_MS = 700;

// 비밀번호를 바꾸면 기존 관리자 로그인이 모두 풀립니다.
const passwordMark = (settings) => createHmac('sha256', settings.secret).update(`mark:${settings.adminPassword}`).digest('hex').slice(0, 16);
const adminKey = (sid) => `admin-sessions/${sid}`;

export async function adminSignIn(ctx, password) {
  if (!ctx.settings.adminPassword || !ctx.settings.secret) {
    throw new HttpError(503, 'NOT_CONFIGURED', '관리자 로그인이 잠겨 있어요. Netlify 환경변수의 ADMIN_PASSWORD 와 SESSION_SECRET 이 없거나 규칙에 맞지 않아요. README 4번을 확인해 주세요.');
  }
  // 비밀번호를 확인하기 전에 시도 횟수를 먼저 올려, 동시에 여러 번 보내도 횟수를 넘길 수 없습니다.
  const key = `limits/admin/${ipKey(ctx)}`;
  await ctx.store.mutate(key, (doc) => {
    const now = Date.now();
    if (doc?.until > now) {
      const minutes = Math.ceil((doc.until - now) / 60_000);
      throw new HttpError(429, 'LOCKED', `비밀번호를 여러 번 틀려 잠겼어요. ${minutes}분 뒤에 다시 해 주세요.`);
    }
    const old = !doc || now - doc.last > DAY * 1000;
    const tries = (old ? 0 : doc.tries) + 1;
    const locks = old ? 0 : doc.locks;
    if (tries < TRIES) return { tries, locks, last: now };
    return { tries: 0, locks: locks + 1, last: now, until: now + Math.min(LOCK_MINUTES * 2 ** locks, 1440) * 60_000 };
  });
  if (typeof password !== 'string' || !sameText(password, ctx.settings.adminPassword)) {
    await new Promise((r) => setTimeout(r, FAIL_DELAY_MS));
    throw new HttpError(401, 'WRONG_PASSWORD', '비밀번호가 맞지 않아요.');
  }
  await ctx.store.remove(key);
  const sid = randomBytes(24).toString('hex');
  const maxAge = ADMIN_HOURS * 3600;
  await ctx.store.create(adminKey(sid), { exp: Date.now() + maxAge * 1000 });
  return setCookie(ctx, 'bb_admin', seal(ctx.settings, 'admin', { sid, mark: passwordMark(ctx.settings) }, maxAge), maxAge, 'Strict');
}

const adminSession = (ctx) => unseal(ctx.settings, 'admin', readCookie(ctx, 'bb_admin'));

// 로그아웃하면 서버의 기록도 지워, 쿠키가 복사됐더라도 다시 쓸 수 없습니다.
export async function adminSignOut(ctx) {
  const session = adminSession(ctx);
  if (session) await ctx.store.remove(adminKey(session.sid));
  return setCookie(ctx, 'bb_admin', '', 0, 'Strict');
}

export async function requireAdmin(ctx) {
  const session = adminSession(ctx);
  const valid = session && ctx.settings.adminPassword && sameText(session.mark, passwordMark(ctx.settings))
    && (await ctx.store.get(adminKey(session.sid)))?.exp > Date.now();
  if (!valid) throw new HttpError(401, 'ADMIN_REQUIRED', '관리자 로그인이 필요해요.');
}
