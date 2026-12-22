import { PASSWORD_RULE, passwordProblem, sessionSecretProblem } from './secrets.mjs';

// 환경변수를 읽어 어떤 기능을 켤지 정합니다. 키가 없거나 맞지 않으면 그 기능은 잠깁니다.
export function readSettings(env = process.env, deployContext = 'production') {
  const mode = env.APP_MODE === 'test' ? 'test' : 'live';
  const test = mode === 'test';
  const problems = [];

  const passwordIssue = passwordProblem(env.ADMIN_PASSWORD);
  if (passwordIssue) problems.push(`ADMIN_PASSWORD: ${passwordIssue}. 관리자 로그인이 잠겨 있어요. (${PASSWORD_RULE})`);
  const secretIssue = sessionSecretProblem(env.SESSION_SECRET, env.ADMIN_PASSWORD);
  if (secretIssue) problems.push(`SESSION_SECRET: ${secretIssue}. 회원과 관리자 로그인이 모두 잠겨 있어요. (무작위 32자 이상)`);

  const missing = (...names) => names.filter((name) => !env[name]).join(', ');
  const google = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  if (!google) problems.push(`구글 로그인이 꺼져 있어요. 빠진 값: ${missing('GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET')}`);

  let adult = null;
  if (env.ADULT_PROVIDER === 'portone' && env.PORTONE_STORE_ID && env.PORTONE_CHANNEL_KEY && env.PORTONE_API_SECRET) {
    adult = 'portone';
  } else if (test && env.ADULT_PROVIDER !== 'portone') {
    adult = 'test';
  } else {
    problems.push(`성인인증이 꺼져 있어 구매가 잠겨 있어요. ADULT_PROVIDER 는 portone 이어야 해요. 빠진 값: ${missing('ADULT_PROVIDER', 'PORTONE_STORE_ID', 'PORTONE_CHANNEL_KEY', 'PORTONE_API_SECRET') || '없음'}`);
  }

  let payment = null;
  if (env.PAYMENT_PROVIDER === 'toss' && env.TOSS_CLIENT_KEY && env.TOSS_SECRET_KEY) {
    // 운영 모드에서 PG 테스트 키를 쓰면 돈을 받지 않고 상품이 팔리므로 막습니다.
    const liveKeys = env.TOSS_CLIENT_KEY.startsWith('live_') && env.TOSS_SECRET_KEY.startsWith('live_');
    if (test && liveKeys) problems.push('테스트 모드에서는 토스페이먼츠 테스트 키(test_)만 쓸 수 있어요.');
    else if (!test && !liveKeys) problems.push('운영 모드에서는 토스페이먼츠 라이브 키(live_)가 필요해요.');
    else payment = 'toss';
  } else if (test && env.PAYMENT_PROVIDER !== 'toss') {
    payment = 'test';
  } else {
    problems.push(`결제가 꺼져 있어 구매가 잠겨 있어요. PAYMENT_PROVIDER 는 toss 여야 해요. 빠진 값: ${missing('PAYMENT_PROVIDER', 'TOSS_CLIENT_KEY', 'TOSS_SECRET_KEY') || '없음'}`);
  }

  if (google && !test && !env.SITE_URL) problems.push('SITE_URL 이 없어요. 구글 로그인이 돌아올 주소를 https:// 로 시작하게 적어 주세요.');

  let sheet = null;
  const sheetUrl = (env.SHEET_SCRIPT_URL || '').trim();
  const sheetToken = (env.SHEET_SCRIPT_TOKEN || '').trim();
  if (!sheetUrl && !sheetToken) problems.push('구글 시트가 연결되지 않아 코드에 적힌 기본값을 쓰고 있어요. (SHEET_SCRIPT_URL, SHEET_SCRIPT_TOKEN)');
  else if (!/^https:\/\/script\.google\.com\/(a\/)?macros\/[\w./-]+\/exec$/.test(sheetUrl)) problems.push('SHEET_SCRIPT_URL 은 https://script.google.com/macros/ 로 시작하고 /exec 로 끝나는 주소여야 해요.');
  else if (sheetToken.length < 32) problems.push('SHEET_SCRIPT_TOKEN 이 비었거나 너무 짧아요. 시트의 연결 정보에서 다시 복사해 주세요.');
  else sheet = { url: sheetUrl, token: sheetToken };

  // 테스트, 미리보기 배포, 실제 운영 데이터가 섞이지 않게 저장소를 나눕니다.
  const preview = deployContext && !['production', 'dev'].includes(deployContext);
  const storeName = `bbum-${preview ? 'preview-' : ''}${mode}`;

  return {
    mode,
    storeName,
    problems,
    secret: !secretIssue ? env.SESSION_SECRET : null,
    adminPassword: !passwordIssue ? env.ADMIN_PASSWORD : null,
    siteUrl: env.SITE_URL ? env.SITE_URL.replace(/\/+$/, '') : '',
    google: google ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null,
    sheet,
    testLogin: test,
    adult,
    portone: { storeId: env.PORTONE_STORE_ID, channelKey: env.PORTONE_CHANNEL_KEY, secret: env.PORTONE_API_SECRET },
    payment,
    toss: { clientKey: env.TOSS_CLIENT_KEY, secretKey: env.TOSS_SECRET_KEY },
  };
}
