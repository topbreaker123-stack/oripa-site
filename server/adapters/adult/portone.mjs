// 포트원 V2 휴대폰 본인인증(다날, KG이니시스 등 채널은 포트원 콘솔에서 선택) 연동
import { logError } from '../../log.mjs';

export const clientParams = (settings, requestId) => ({
  provider: 'portone',
  requestId,
  storeId: settings.portone.storeId,
  channelKey: settings.portone.channelKey,
});

export async function verify(settings, requestId) {
  try {
    const url = `https://api.portone.io/identity-verifications/${encodeURIComponent(requestId)}?storeId=${encodeURIComponent(settings.portone.storeId)}`;
    const res = await fetch(url, {
      headers: { Authorization: `PortOne ${settings.portone.secret}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) return { ok: false, reason: 'cancelled' };
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = await res.json();
    if (data.status === 'READY') return { ok: false, reason: 'cancelled' };
    if (data.status !== 'VERIFIED') return { ok: false, reason: 'failed' };
    // 운영 모드에서 테스트 채널로 받은 인증은 인정하지 않습니다.
    if (settings.mode === 'live' && data.channel?.type !== 'LIVE') throw new Error('test channel in live mode');
    const birthDate = data.verifiedCustomer?.birthDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate || '')) throw new Error('no birthDate');
    return { ok: true, birthDate };
  } catch (error) {
    logError('portone verify', error);
    return { ok: false, reason: 'error' };
  }
}
