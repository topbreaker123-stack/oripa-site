// 약관 동의 → 휴대폰 성인인증. 이미 마쳤으면 원래 보던 화면으로 돌아갑니다.
import site from '/data/site.js';
import { post, session } from '../lib/api.js';
import { html, show } from '../lib/html.js';
import { openIdentity } from '../lib/providers.js';
import { busy, date, formError } from '../lib/ui.js';

export const title = '성인인증';
export const needsLogin = true;

const REASONS = {
  under_age: `만 ${site.adultAge}세 이상만 이용할 수 있어요. 인증 결과 기준 나이에 해당하지 않아요.`,
  cancelled: '인증이 끝나기 전에 닫혔어요. 다시 시도해 주세요.',
  failed: '본인확인에 실패했어요. 입력한 정보를 확인하고 다시 시도해 주세요.',
  error: '인증 결과를 받아 오지 못했어요. 잠시 후 다시 시도해 주세요.',
};

export default async function verify(root, { query, navigate }) {
  const next = /^\/(?![/\\])/.test(query.get('next') || '') ? query.get('next') : '/';
  // 휴대폰에서는 인증을 마치면 이 주소로 돌아오면서 인증 번호가 붙습니다.
  const returned = query.get('identityVerificationId');
  if (returned) {
    history.replaceState(null, '', `/verify?next=${encodeURIComponent(next)}`);
    if (session.user.adult.status !== 'verified') session.user = await post('/api/adult/complete', { requestId: returned });
  }

  function draw() {
    const { consent, adult } = session.user;
    if (consent && adult.status === 'verified' && next !== '/' && !returned) return void navigate(next, { replace: true });
    const step = !consent ? 1 : adult.status !== 'verified' ? 2 : 3;
    show(root, html`
      <div class="narrow">
        <h1 tabindex="-1">${step === 3 ? '성인인증을 마쳤어요' : step === 1 ? '약관 동의' : '휴대폰 성인인증'}</h1>
        <ol class="steps" aria-label="가입 단계">
          ${['약관 동의', '성인인증', '완료'].map((s, i) => html`<li ${i + 1 === step ? html`aria-current="step"` : ''}>${s}${i + 1 < step ? html`<span class="sr"> 완료</span>` : ''}</li>`)}
        </ol>
        ${step === 1 ? consentForm() : step === 2 ? adultPanel(adult) : html`
          <p>${date(adult.verifiedAt)}에 확인했어요. 이제 오리파를 구매할 수 있어요.</p>
          <p class="actions"><a class="btn btn-primary" href="${next}">${next === '/' ? '오리파 보러 가기' : '하던 일 계속하기'}</a></p>`}
      </div>`);
    bind();
  }

  const consentForm = () => html`
    <form id="consent" class="form panel" novalidate>
      <label class="check"><input type="checkbox" name="terms"><span>[필수] 이용약관과 환불·취소 정책에 동의해요.</span></label>
      <p class="fine"><a href="/terms" target="_blank">이용약관 보기</a> <a href="/refund" target="_blank">환불·취소 정책 보기</a></p>
      <label class="check"><input type="checkbox" name="privacy"><span>[필수] 개인정보 수집·이용에 동의해요.</span></label>
      <p class="fine"><a href="/privacy" target="_blank">개인정보처리방침 보기</a></p>
      <p class="error" role="alert"></p>
      <button class="btn btn-primary btn-wide">동의하고 계속하기</button>
    </form>`;

  const adultPanel = (adult) => html`
    <form id="adult" class="form panel" novalidate>
      ${adult.status === 'failed' ? html`<p class="alert">${REASONS[adult.reason] || REASONS.failed}</p>` : ''}
      ${adult.status === 'pending' ? html`<p class="alert alert-info">진행하던 인증이 끝나지 않았어요. 처음부터 다시 시작할 수 있어요.</p>` : ''}
      <p>본인 명의 휴대폰으로 만 ${site.adultAge}세 이상인지 확인해요. 인증 전에는 구매할 수 없어요. 생년월일은 확인에만 쓰고 저장하지 않아요.</p>
      ${session.features.testLogin && session.features.adult ? html`
        <fieldset id="outcomes"><legend>테스트 결과 고르기</legend>
          ${[['adult', '성인 확인 성공'], ['minor', '나이 기준 미달'], ['failed', '본인확인 실패'], ['cancelled', '인증창 닫기']].map(([v, l], i) => html`
            <label class="check"><input type="radio" name="outcome" value="${v}" ${i ? '' : html`checked`}><span>${l}</span></label>`)}
        </fieldset>` : ''}
      <p class="error" role="alert"></p>
      <button class="btn btn-primary btn-wide" ${session.features.adult ? '' : html`disabled`}>
        ${!session.features.adult ? '성인인증 준비 중' : adult.status === 'none' ? '휴대폰으로 인증하기' : '다시 인증하기'}</button>
      <a class="btn btn-wide" href="${next}">나중에 하기</a>
    </form>`;

  function redraw() {
    draw();
    root.querySelector('h1')?.focus({ preventScroll: true });
  }

  function bind() {
    root.querySelector('#consent')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      busy(form.querySelector('button'), async () => {
        session.user = await post('/api/consent', { terms: form.elements.terms.checked, privacy: form.elements.privacy.checked });
        redraw();
      }, (_e, message) => formError(form, message));
    });
    root.querySelector('#adult')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      busy(form.querySelector('button'), async () => {
        const start = await post('/api/adult/start');
        const requestId = start.provider === 'test' ? start.requestId : await openIdentity(start, next);
        session.user = await post('/api/adult/complete', { requestId, testOutcome: form.elements.outcome?.value });
        redraw();
      }, (error, message) => formError(form, error.code ? message : error.message));
    });
  }

  draw();
}
