// 환경변수를 읽어 어떤 기능을 켤지 정합니다. 키가 없거나 맞지 않으면 그 기능은 잠깁니다.
export function readSettings(env = process.env, deployContext = 'production') {
  const mode = env.APP_MODE === 'test' ? 'test' : 'live';
  const test = mode === 'test';
  const problems = [];

  // 비워 두면 첫 요청 때 무작위 값을 만들어 저장소에 보관합니다(server/auth.mjs 의 ensureSecret).
  const secretOk = (env.SESSION_SECRET || '').length >= 32;
  if (env.SESSION_SECRET && !secretOk) problems.push('SESSION_SECRET 이 32자보다 짧아 쓰지 않고, 자동으로 만든 값을 쓰고 있어요.');
  const adminOk = (env.ADMIN_PASSWORD || '').length >= 12;
  if (!adminOk) problems.push('ADMIN_PASSWORD 를 12자 이상으로 설정해야 관리자 화면을 쓸 수 있어요.');

  const google = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  if (!google) problems.push('GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET 이 없어 구글 로그인이 꺼져 있어요.');

  let adult = null;
  if (env.ADULT_PROVIDER === 'portone' && env.PORTONE_STORE_ID && env.PORTONE_CHANNEL_KEY && env.PORTONE_API_SECRET) {
    adult = 'portone';
  } else if (test && env.ADULT_PROVIDER !== 'portone') {
    adult = 'test';
  } else {
    problems.push('성인인증 연동 값이 없어 구매가 잠겨 있어요. (ADULT_PROVIDER, PORTONE_*)');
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
    problems.push('결제 연동 값이 없어 홈페이지 구매가 잠겨 있어요. (PAYMENT_PROVIDER, TOSS_*)');
  }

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
    secret: secretOk ? env.SESSION_SECRET : null,
    adminPassword: adminOk ? env.ADMIN_PASSWORD : null,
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
