// 강한 비밀값을 만들어 줍니다: npm run make-secrets
// 나온 값은 Netlify 환경변수와 비밀번호 관리 앱에만 저장하세요.
import { randomBytes, randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { passwordProblem } from '../server/secrets.mjs';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789-_.~+='; // 헷갈리는 0, O, 1, l, I 는 뺐습니다.

export function makePassword(length = 24) {
  for (;;) {
    const value = Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    if (!passwordProblem(value)) return value;
  }
}
export const makeSecret = () => randomBytes(48).toString('base64url');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`ADMIN_PASSWORD  ${makePassword()}\nSESSION_SECRET  ${makeSecret()}`);
}
