// 로그인·회원가입. 첫 로그인이 곧 가입이고, 이어서 약관 동의와 성인인증으로 넘어갑니다.
import { post, refreshSession, session } from '../lib/api.js';
import { html, show } from '../lib/html.js';
import { busy, formError } from '../lib/ui.js';

export const title = '로그인';

const ERRORS = {
  cancelled: '구글 로그인을 취소했어요.',
  expired: '로그인 시간이 지났어요. 다시 시도해 주세요.',
  failed: '구글 로그인에 실패했어요. 잠시 후 다시 시도해 주세요.',
  not_configured: '구글 로그인을 준비하고 있어요.',
};

export default function login(root, { query, navigate }) {
  const next = /^\/(?![/\\])/.test(query.get('next') || '') ? query.get('next') : '/';
  if (session.user) return void navigate(next, { replace: true });
  const { google, testLogin } = session.features;
  show(root, html`
    <div class="narrow">
      <h1 tabindex="-1">로그인·회원가입</h1>
      <p class="muted">구글 계정으로 시작하세요. 처음이라면 약관 동의와 휴대폰 성인인증이 이어져요.</p>
      ${query.get('error') ? html`<p class="alert" role="alert">${ERRORS[query.get('error')] || ERRORS.failed}</p>` : ''}
      ${google
        ? html`<a class="btn btn-wide" href="/api/auth/google?next=${encodeURIComponent(next)}">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.7 7.2l7.7 6C44.4 38 47 31.9 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>
            구글로 계속하기</a>`
        : html`<button type="button" class="btn btn-wide" disabled>구글 로그인 준비 중</button>`}
      ${testLogin ? html`
        <form id="test" class="form panel" novalidate>
          <h2>테스트 로그인</h2>
          <label>이름<input name="name" maxlength="20" value="테스트회원" required></label>
          <p class="error" role="alert"></p>
          <button class="btn btn-primary btn-wide">테스트 계정으로 로그인</button>
        </form>` : ''}
      <p class="fine">가입하면 <a href="/terms">이용약관</a>, <a href="/privacy">개인정보처리방침</a>, <a href="/refund">환불·취소 정책</a> 동의 단계로 이어져요.</p>
    </div>`);
  root.querySelector('#test')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    busy(form.querySelector('button'), async () => {
      await post('/api/auth/test', { name: form.elements.name.value });
      await refreshSession();
      await navigate(`/verify?next=${encodeURIComponent(next)}`, { replace: true });
    }, (_e, message) => formError(form, message));
  });
}
