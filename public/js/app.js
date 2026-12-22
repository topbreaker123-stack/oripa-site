// 화면 전환과 공통 머리말·꼬리말
import site from '/data/site.js';
import { post, refreshSession, session } from './lib/api.js';
import { brandMark } from './lib/art.js';
import { fillable, html, show } from './lib/html.js';
import { errorView, toast } from './lib/ui.js';

const pages = [
  [/^\/$/, () => import('./pages/home.js')],
  [/^\/products\/(?<slug>[\w-]+)$/, () => import('./pages/product.js')],
  [/^\/checkout\/(?<id>\w+)$/, () => import('./pages/checkout.js')],
  [/^\/pay\/(?<step>test|success)$/, () => import('./pages/pay.js')],
  [/^\/pay\/(?<step>fail)\/(?<id>\w+)$/, () => import('./pages/pay.js')],
  [/^\/orders(?:\/(?<id>\w+))?$/, () => import('./pages/orders.js')],
  [/^\/login$/, () => import('./pages/login.js')],
  [/^\/verify$/, () => import('./pages/verify.js')],
  [/^\/vault$/, () => import('./pages/vault.js')],
  [/^\/inquiries(?:\/(?<id>[\w-]+))?$/, () => import('./pages/inquiries.js')],
  [/^\/(?<policy>terms|privacy|refund)$/, () => import('./pages/policy.js')],
  [/^\/admin$/, () => import('./pages/admin.js')],
];

const main = document.getElementById('main');
let cleanup = null;
let visit = 0;

export function navigate(to, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  return render(true);
}

const youtubeUrl = site.youtube.url || `https://www.youtube.com/results?search_query=${encodeURIComponent(site.youtube.name)}`;

export function drawFrame() {
  const here = location.pathname;
  const link = (to, label) => html`<a href="${to}" ${here === to ? html`aria-current="page"` : ''}>${label}</a>`;
  show(document.getElementById('header'), html`
    <div class="wrap header-in">
      <a class="brand" href="/">${brandMark}${site.name}</a>
      <nav aria-label="주요 메뉴">
        ${link('/', '오리파')}
        ${link('/vault', '보관함')}
        ${link('/orders', '주문 내역')}
        ${link('/inquiries', '1:1 문의')}
      </nav>
      <div class="header-user">
        ${session.user
          ? html`<span class="who">${session.user.name}님</span><button type="button" class="linkbtn" id="logout">로그아웃</button>`
          : link('/login', '로그인')}
      </div>
    </div>`);
  document.getElementById('logout')?.addEventListener('click', async () => {
    try {
      await post('/api/auth/logout');
      await refreshSession();
      toast('로그아웃했어요.');
      navigate('/');
    } catch (error) { toast(error.message); }
  });
  const b = site.business;
  show(document.getElementById('footer'), html`
    <div class="wrap">
      <nav class="footer-links" aria-label="약관과 채널">
        <a href="/terms">이용약관</a>
        <a href="/privacy"><strong>개인정보처리방침</strong></a>
        <a href="/refund">환불·취소 정책</a>
        <a href="/inquiries">1:1 문의</a>
        <a href="${youtubeUrl}" target="_blank" rel="noopener">유튜브 ${site.youtube.name}<span class="sr"> (새 창)</span></a>
      </nav>
      <dl class="business">
        <div><dt>상호</dt><dd>${fillable(b.company)}</dd></div>
        <div><dt>대표자</dt><dd>${fillable(b.ceo)}</dd></div>
        <div><dt>사업자등록번호</dt><dd>${fillable(b.businessNumber)}</dd></div>
        <div><dt>통신판매업 신고</dt><dd>${fillable(b.mailOrderNumber)}</dd></div>
        <div><dt>주소</dt><dd>${fillable(b.address)}</dd></div>
        <div><dt>전화</dt><dd>${fillable(b.phone)}</dd></div>
        <div><dt>이메일</dt><dd>${fillable(b.email)}</dd></div>
        <div><dt>상담 시간</dt><dd>${fillable(b.hours)}</dd></div>
      </dl>
      ${session.mode === 'test' ? html`<p class="fine">테스트 모드로 실행 중이에요. 실제 결제는 되지 않아요.</p>` : ''}
    </div>`);
}

async function render(moveFocus) {
  const mine = ++visit;
  cleanup?.();
  cleanup = null;
  const path = location.pathname.replace(/(.)\/$/, '$1');
  const found = pages.map(([pattern, load]) => ({ match: pattern.exec(path), load })).find((p) => p.match);
  drawFrame();
  if (moveFocus) window.scrollTo(0, 0);
  // 화면마다 새 상자를 써서, 늦게 끝난 이전 화면이 지금 화면을 덮지 않습니다.
  const root = document.createElement('div');
  try {
    if (!found) {
      document.title = `페이지를 찾을 수 없어요 | ${site.serviceName}`;
      show(root, html`<h1 tabindex="-1">페이지를 찾을 수 없어요</h1><p>주소가 바뀌었거나 없는 페이지예요.</p><p class="actions"><a class="btn" href="/">메인으로</a></p>`);
    } else {
      const page = await found.load();
      const params = found.match.groups || {};
      const query = new URLSearchParams(location.search);
      if (page.needsLogin && !session.user) return void navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
      const title = typeof page.title === 'function' ? page.title(params) : page.title;
      const done = await page.default(root, { params, query, navigate });
      if (mine !== visit) return void (typeof done === 'function' && done());
      cleanup = typeof done === 'function' ? done : null;
      document.title = title ? `${title} | ${site.serviceName}` : site.serviceName;
    }
  } catch (error) {
    if (mine !== visit) return;
    if (error.status === 401 && path !== '/admin') {
      session.user = null;
      return void navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    }
    if (!error.code) console.error(error);
    errorView(root, error.code ? error : { message: '잠시 후 다시 시도해 주세요.' }, () => render(true));
  }
  if (mine !== visit) return;
  main.replaceChildren(root);
  if (moveFocus) (root.querySelector('h1') || main).focus({ preventScroll: true });
}

function start() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.origin !== location.origin) return;
    if (a.pathname.startsWith('/api/')) return;
    if (a.hash && a.pathname === location.pathname) return;
    e.preventDefault();
    navigate(a.pathname + a.search);
  });
  window.addEventListener('popstate', () => render(true));
  refreshSession()
    .catch(() => {}) // 연결이 안 되면 구매·로그인 버튼만 준비 중으로 남기고 화면은 그대로 엽니다.
    .finally(() => render(false));
}

// ?display=1 이면 메뉴 없이 방송용 현황판만 엽니다.
if (new URLSearchParams(location.search).get('display') === '1') {
  import('./pages/display.js').then((page) => page.default(document.body));
} else {
  start();
}
