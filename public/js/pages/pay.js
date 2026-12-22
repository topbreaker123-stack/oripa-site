// 결제 진행: 테스트 결제창, 결제창에서 돌아온 성공·실패 처리
import { get, post } from '../lib/api.js';
import { html, show } from '../lib/html.js';
import { backLink, busy, won } from '../lib/ui.js';

export const title = '결제';
export const needsLogin = true;

export default function pay(root, ctx) {
  return { test: testWindow, success: confirm, fail: failed }[ctx.params.step](root, ctx);
}

function testWindow(root, { query, navigate }) {
  const [order, pg, amount] = ['order', 'pg', 'amount'].map((k) => query.get(k) || '');
  show(root, html`
    <div class="narrow">
      <h1 tabindex="-1">테스트 결제창</h1>
      <p class="muted">실제 결제사 화면 대신 나오는 연습용 화면이에요. 결과를 골라 보세요.</p>
      <div class="panel">
        <dl class="rows"><div><dt>상품</dt><dd>${query.get('name')}</dd></div><div><dt>금액</dt><dd>${won(Number(amount) || 0)}</dd></div></dl>
        <div class="stack">
          <button type="button" class="btn btn-primary btn-wide" data-result="paid">결제 승인</button>
          <button type="button" class="btn btn-wide" data-result="declined">결제 거절</button>
          <button type="button" class="btn btn-wide" data-result="slow">승인 응답 지연</button>
          <button type="button" class="btn btn-wide" data-result="close">결제창 닫기</button>
        </div>
      </div>
    </div>`);
  root.addEventListener('click', (e) => {
    const result = e.target.closest('[data-result]')?.dataset.result;
    if (!result) return;
    if (result === 'close') return void navigate(`/pay/fail/${order}?code=PAY_PROCESS_CANCELED`, { replace: true });
    const search = new URLSearchParams({ paymentKey: `test_${result}_${crypto.randomUUID()}`, orderId: pg, amount });
    navigate(`/pay/success?${search}`, { replace: true });
  });
}

// 결제창을 통과했다고 결제가 끝난 것이 아닙니다. 서버가 금액과 번호를 확인하고 승인해야 완료됩니다.
function confirm(root, { query, navigate }) {
  const pgOrderId = query.get('orderId') || '';
  const id = pgOrderId.split('-')[0];
  show(root, html`
    <div class="narrow" role="status"><h1 tabindex="-1">결제를 확인하고 있어요</h1><p>잠시만 기다려 주세요. 이 화면을 닫아도 주문 내역에서 결과를 볼 수 있어요.</p></div>`);
  let stopped = false;
  (async () => {
    try {
      await post('/api/payments/confirm', { paymentKey: query.get('paymentKey') || '', pgOrderId, amount: Number(query.get('amount')) });
      if (!stopped) navigate(`/orders/${id}`, { replace: true });
    } catch (error) {
      if (stopped) return;
      show(root, html`
        <div class="narrow">
          <h1 tabindex="-1">결제 결과를 확인하지 못했어요</h1>
          <p class="alert" role="alert">${error.message}</p>
          <p>다시 결제하기 전에 주문 내역에서 결과를 먼저 확인해 주세요.</p>
          <p class="actions">
            ${error.status === 0 || error.status >= 500 ? html`<button type="button" class="btn btn-primary" id="again">결과 다시 확인</button>` : ''}
            <a class="btn" href="/orders${/^\w+$/.test(id) ? `/${id}` : ''}">주문 내역 보기</a>
          </p>
        </div>`);
      root.querySelector('#again')?.addEventListener('click', () => { if (!stopped) confirm(root, { query, navigate }); });
    }
  })();
  return () => { stopped = true; };
}

const CODES = {
  PAY_PROCESS_CANCELED: '결제창을 닫아서 결제가 취소됐어요.',
  PAY_PROCESS_ABORTED: '결제가 중간에 멈췄어요.',
  REJECT_CARD_COMPANY: '카드사에서 결제를 거절했어요. 카드 정보를 확인하거나 다른 결제 수단을 써 주세요.',
};

async function failed(root, { params, query, navigate }) {
  const order = await get(`/api/orders/${params.id}`);
  if (['paid', 'confirming'].includes(order.status)) return void navigate(`/orders/${order.id}`, { replace: true });
  const open = order.status === 'pending';
  const again = backLink(order);
  const shipping = order.kind === 'shipping';
  show(root, html`
    <div class="narrow">
      <h1 tabindex="-1">결제가 완료되지 않았어요</h1>
      <p class="alert" role="alert">${CODES[query.get('code')] || '결제를 진행하지 못했어요. 다른 결제 수단으로 다시 시도해 주세요.'} 돈은 빠져나가지 않았어요.</p>
      <p>${shipping ? (open ? '바로 다시 결제할 수 있어요.' : '결제 시간이 지났어요. 보관함에서 다시 신청해 주세요.') : open ? '고른 번호는 아직 잡아 두고 있어요. 바로 다시 결제할 수 있어요.' : '번호를 잡아 둔 시간이 지났어요. 번호를 다시 골라 주세요.'}</p>
      <p class="actions">
        ${open
          ? html`<a class="btn btn-primary" href="/checkout/${order.id}">다시 결제하기</a><button type="button" class="btn" id="cancel">주문 취소</button>`
          : html`<a class="btn btn-primary" href="${again}">${shipping ? '보관함으로' : '번호 다시 고르기'}</a>`}
      </p>
    </div>`);
  root.querySelector('#cancel')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
    await post(`/api/orders/${order.id}/cancel`);
    await navigate(`/orders/${order.id}`, { replace: true });
  }));
}
