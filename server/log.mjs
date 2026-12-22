// 오류 기록. 키, 이메일, 전화번호, 긴 숫자와 토큰을 가리고, 요청 내용은 남기지 않습니다.
import { randomBytes } from 'node:crypto';

const SECRET_NAMES = /SECRET|PASSWORD|TOKEN|KEY|SHEET_SCRIPT_URL/;

export function redact(value) {
  let text = String(value ?? '');
  for (const [name, secret] of Object.entries(process.env)) {
    if (SECRET_NAMES.test(name) && secret && secret.length >= 6) text = text.replaceAll(secret, '[가림]');
  }
  return text
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, '[이메일]')
    .replace(/\b01\d-?\d{3,4}-?\d{4}\b/g, '[전화번호]')
    .replace(/[\w+/=-]{24,}/g, '[가림]')
    .replace(/\d{7,}/g, '[숫자]')
    .slice(0, 300);
}

// 사용자에게는 확인 번호만 보여 주고, 같은 번호로 기록을 찾습니다.
export function logError(where, error) {
  const ref = randomBytes(4).toString('hex');
  const at = String(error?.stack || '').split('\n').find((l) => /\/(server|netlify)\//.test(l))?.match(/[\w.-]+\.mjs:\d+/)?.[0] || '';
  console.error(`[${ref}] ${where} ${error?.name || 'Error'} ${redact(error?.message)} ${at}`.trim());
  return ref;
}
