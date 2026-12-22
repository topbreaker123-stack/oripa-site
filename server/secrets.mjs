// 비밀값 규칙. 관리자 비밀번호와 세션 비밀값이 규칙에 맞지 않으면 관리자 화면과 로그인이 열리지 않습니다.
const COMMON = [
  'admin', 'password', 'passwd', 'qwer', 'asdf', 'zxcv', 'letmein', 'welcome', 'iloveyou', 'master', 'root', 'secret', 'changeme',
  'default', 'manager', 'abc123', 'bbum', 'pikachu', 'pokemon', 'oripa', 'netlify', '뿜카드', '관리자', '비밀번호', '피카츄', '오리파',
];
// admin 을 @dm1n 처럼 바꿔 적어도 알아봅니다.
const LEET = { '@': 'a', 4: 'a', 3: 'e', 1: 'i', '!': 'i', 0: 'o', $: 's', 5: 's', 7: 't' };
const unleet = (s) => s.replace(/[@431!0$57]/g, (c) => LEET[c]);

// 1234, abcd, 4321, aaaa 처럼 이어지거나 반복되는 네 글자
function hasRun(value) {
  const codes = [...value].map((c) => c.codePointAt(0));
  return [0, 1, -1].some((step) => codes.some((_, i) => i >= 3 && [0, 1, 2].every((k) => codes[i - k] - codes[i - k - 1] === step)));
}

export const PASSWORD_RULE = '16자 이상, 영문 대문자·소문자·숫자·기호 중 3가지 이상, 흔한 단어나 1234·aaaa 같은 반복 없이';

// 문제가 있으면 이유를, 없으면 '' 를 돌려줍니다. 이유에는 비밀번호의 내용을 담지 않습니다.
export function passwordProblem(value = '') {
  if (!value) return '값이 없어요';
  if (value.length < 16) return '16자보다 짧아요';
  if (value.length > 200) return '200자보다 길어요';
  if ([/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter((r) => r.test(value)).length < 3) return '대문자, 소문자, 숫자, 기호 중 3가지 이상을 섞어야 해요';
  if (new Set(value).size < 10) return '서로 다른 글자가 10개보다 적어요';
  const lower = value.toLowerCase();
  if (COMMON.some((w) => lower.includes(w) || unleet(lower).includes(w))) return '흔히 쓰는 단어가 들어 있어요';
  if (hasRun(lower)) return '이어지거나 반복되는 글자가 있어요';
  return '';
}

export function sessionSecretProblem(value = '', password = '') {
  if (!value) return '값이 없어요';
  if (value.length < 32) return '32자보다 짧아요';
  if (new Set(value).size < 10) return '서로 다른 글자가 10개보다 적어요';
  if (password && value.includes(password)) return '관리자 비밀번호와 다른 값이어야 해요';
  return '';
}
