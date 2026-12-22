// 주문 확인과 결제 수단 선택
import { get, post, session } from '../lib/api.js';
import { html, show } from '../lib/html.js';
import { openPayment } from '../lib/providers.js';
import { busy, formError, won } from '../lib/ui.js';

export const title = '주문 확인';
export const needsLogin = true;

const METHODS = [['CARD', '카드·간편결제'], ['TRANSFER', '계좌이체'], ['MOBILE_PHONE', '휴대폰 결제']];

export default async function checkout(root, { params, navigate }) {
  const order = await get(`/api/orders/${params.id}`);
  if (order.status !== 'pending') return void navigate(`/orders/${order.id}`, { replace: true });
  const again = `/products/${order.slug}?qty=${order.qty}&numbers=${order.numbers.join(',')}`;

  show(root, html`
    <h1 tabindex="-1">주문 확인</h1>
    <p class="hold">번호를 <strong id="clock"></strong> 동안 잡아 두었어요. 그 안에 결제를 마쳐 주세요.</p>
    <form id="pay" class="checkout" novalidate>
      <div>
        <section class="panel">
          <h2>주문 상품</h2>
          <dl class="rows">
            <div><dt>상품</dt><dd>${order.productName}</dd></div>
            <div><dt>번호</dt><dd>${order.numbers.map((n) => `${n}번`).join(', ')}</dd></div>
            <div><dt>수량</dt><dd>${order.qty}구</dd></div>
            <div><dt>1구 가격</dt><dd>${won(order.unitPrice)}</dd></div>
          </dl>
        </section>
        <fieldset class="panel">
          <legend>결제 수단</legend>
          ${METHODS.map(([v, l], i) => html`<label class="check"><input type="radio" name="method" value="${v}" ${i ? '' : html`checked`}><span>${l}</span></label>`)}
        </fieldset>
      </div>
      <section class="panel summary">
        <h2>결제 금액</h2>
        <p class="total"><span>총 결제 금액</span><strong>${won(order.amount)}</strong></p>
        <label class="check"><input type="checkbox" name="agree"><span>주문 내용과 환불·취소 정책을 확인했고 결제에 동의해요.</span></label>
        <p class="fine"><a href="/terms" target="_blank">이용약관</a> <a href="/privacy" target="_blank">개인정보처리방침</a> <a href="/refund" target="_blank">환불·취소 정책</a></p>
        ${session.mode === 'test' ? html`<p class="fine">테스트 모드라 실제 돈은 빠져나가지 않아요.</p>` : ''}
        <p class="error" role="alert"></p>
        <button class="btn btn-primary btn-wide">${won(order.amount)} 결제하기</button>
        <button type="button" class="btn btn-wide" id="cancel">주문 취소</button>
      </section>
    </form>`);

  const form = root.querySelector('#pay');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    formError(form, '');
    if (!form.elements.agree.checked) return void formError(form, '주문 내용과 환불·취소 정책에 동의해 주세요.');
    busy(form.querySelector('.btn-primary'), async () => {
      const pay = await post(`/api/orders/${order.id}/pay`, { method: form.elements.method.value, agree: true });
      await openPayment(order.id, pay, navigate);
    }, (error, message) => {
      if (['ALREADY_PAID', 'PAYMENT_IN_PROGRESS', 'ORDER_CLOSED'].includes(error.code)) return void navigate(`/orders/${order.id}`, { replace: true });
      if (error.code === 'USER_CANCEL') return void formError(form, '결제창을 닫았어요. 다시 결제할 수 있어요.');
      formError(form, message);
    });
  });
  root.querySelector('#cancel').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    await post(`/api/orders/${order.id}/cancel`);
    await navigate(again, { replace: true });
  }));

  const clock = root.querySelector('#clock');
  const tick = () => {
    const left = Math.max(0, Math.floor((Date.parse(order.expiresAt) - Date.now()) / 1000));
    clock.textContent = `${Math.floor(left / 60)}분 ${String(left % 60).padStart(2, '0')}초`;
    if (!left) navigate(`/orders/${order.id}`, { replace: true });
  };
  tick();
  const timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
}
