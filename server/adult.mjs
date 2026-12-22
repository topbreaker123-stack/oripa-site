// 약관 동의와 성인인증 진행 상태. 생년월일은 나이 확인에만 쓰고 저장하지 않습니다.
import { randomBytes } from 'node:crypto';
import site from '../public/data/site.js';
import { adultAdapter } from './adapters/adult/index.mjs';
import { hasConsent } from './auth.mjs';
import { HttpError } from './http.mjs';
import { limit } from './store.mjs';
import { fullAge } from './time.mjs';

const update = (ctx, uid, patch) => ctx.store.mutate(`users/${uid}`, (u) => (u ? { ...u, ...patch(u) } : undefined));

export const viewUser = (u) => ({
  name: u.name,
  email: u.email,
  consent: hasConsent(u),
  adult: { status: u.adult?.status || 'none', reason: u.adult?.reason || null, verifiedAt: u.adult?.verifiedAt || null },
});

export async function giveConsent(ctx, user, body) {
  if (body.terms !== true || body.privacy !== true) throw new HttpError(400, 'INVALID', '필수 약관에 모두 동의해 주세요.');
  return viewUser(await update(ctx, user.uid, () => ({ consent: { version: site.policy.version, at: new Date().toISOString() } })));
}

export async function startAdult(ctx, user) {
  const adapter = adultAdapter(ctx.settings);
  if (!adapter) throw new HttpError(503, 'ADULT_OFF', '성인인증을 준비하고 있어요.');
  if (!hasConsent(user)) throw new HttpError(403, 'CONSENT_REQUIRED', '약관에 먼저 동의해 주세요.');
  if (user.adult?.status === 'verified') throw new HttpError(409, 'ALREADY_VERIFIED', '이미 성인인증을 마쳤어요.');
  await limit(ctx.store, 'adult', user.uid, 10, 60, '인증을 여러 번 시도했어요. 한 시간 뒤에 다시 해 주세요.');
  const requestId = `adult-${randomBytes(16).toString('hex')}`;
  await update(ctx, user.uid, () => ({ adult: { status: 'pending', requestId } }));
  return adapter.clientParams(ctx.settings, requestId);
}

export async function completeAdult(ctx, user, body) {
  const adapter = adultAdapter(ctx.settings);
  if (!adapter) throw new HttpError(503, 'ADULT_OFF', '성인인증을 준비하고 있어요.');
  if (user.adult?.status === 'verified') return viewUser(user);
  // 이 회원이 방금 시작한 인증만 받습니다. 다른 사람의 인증 번호를 넣어도 통과하지 않습니다.
  if (!user.adult?.requestId || body.requestId !== user.adult.requestId) {
    throw new HttpError(409, 'OLD_REQUEST', '인증을 처음부터 다시 시작해 주세요.');
  }
  const { requestId } = user.adult;
  const outcome = await adapter.verify(ctx.settings, requestId, body.testOutcome);
  const adult = !outcome.ok
    ? { status: 'failed', reason: outcome.reason }
    : fullAge(outcome.birthDate) >= site.adultAge
      ? { status: 'verified', verifiedAt: new Date().toISOString(), provider: ctx.settings.adult }
      : { status: 'failed', reason: 'under_age' };
  // 일시 오류면 같은 인증 결과를 다시 확인할 수 있게 요청 번호를 남겨 둡니다.
  if (adult.reason === 'error') adult.requestId = requestId;
  return viewUser(await update(ctx, user.uid, (u) => (u.adult?.requestId === requestId ? { adult } : {})));
}
