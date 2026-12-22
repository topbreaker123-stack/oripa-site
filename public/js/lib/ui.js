// 여러 화면이 함께 쓰는 표시 도구
import { cardArt } from './art.js';
import { html, show } from './html.js';

export const won = (n) => `${n.toLocaleString('ko-KR')}원`;

// 결제하지 않은 주문에서 다시 시작할 화면
export const backLink = (o) => (o.kind === 'shipping' ? '/vault' : `/products/${o.slug}?qty=${o.qty}&numbers=${o.numbers.join(',')}`);

const dateFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const date = (v) => (v ? dateFormat.format(new Date(v)) : '-');
export const dateTime = (v) => (v ? timeFormat.format(new Date(v)) : '-');

// 배지는 색과 글자를 함께 써서, 색을 구분하기 어려워도 상태를 알 수 있습니다.
const BADGES = {
  open: ['판매 중', 'solid'], scheduled: ['판매 예정', 'plain'], closed: ['판매 종료', 'plain'], soldout: ['품절', 'plain'],
  pending: ['결제 전', 'plain'], confirming: ['결제 확인 중', 'warn'], paid: ['결제 완료', 'good'], failed: ['결제 실패', 'bad'],
  cancelled: ['주문 취소', 'plain'], expired: ['시간 만료', 'plain'], refunding: ['환불 처리 중', 'warn'], refunded: ['환불 완료', 'plain'],
  waiting: ['개봉 대기', 'plain'], stored: ['보관 중', 'good'], soon: ['만료 임박', 'warn'], over: ['보관 만료', 'bad'],
  requested: ['배송 신청', 'solid'], shipped: ['발송 완료', 'good'],
  inquiry_open: ['답변 대기', 'plain'], answered: ['답변 완료', 'good'],
};
export function badge(key) {
  const [label, tone] = BADGES[key];
  return html`<span class="badge badge-${tone}">${label}</span>`;
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 4500);
}

// 버튼을 누르는 동안 다시 눌리지 않게 막고, 실패하면 이유를 보여 줍니다.
export async function busy(button, job, onError) {
  if (button.getAttribute('aria-busy') === 'true') return;
  button.setAttribute('aria-busy', 'true');
  button.disabled = true;
  try {
    await job();
  } catch (error) {
    if (!error.code) console.error(error);
    const message = error.code ? error.message : '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
    if (onError) onError(error, message);
    else toast(message);
  } finally {
    button.removeAttribute('aria-busy');
    button.disabled = false;
  }
}

export function formError(form, message) {
  const el = form.querySelector('[role="alert"]');
  el.textContent = message;
}

export const empty = (title, body, action) => html`
  <div class="empty"><p class="empty-title">${title}</p><p>${body}</p>${action}</div>`;

export function errorView(root, error, retry) {
  show(root, html`
    <h1 tabindex="-1">화면을 불러오지 못했어요</h1>
    <p>${error.message}</p>
    <p class="actions"><button class="btn" id="retry" type="button">다시 시도</button></p>`);
  root.querySelector('#retry').addEventListener('click', retry);
}

export const thumb = (product) => product.image
  ? html`<img class="thumb" src="${product.image}" alt="${product.name}">`
  : html`<div class="thumb thumb-art">${cardArt(product.total)}</div>`;
