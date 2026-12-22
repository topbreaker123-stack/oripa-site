// 주문 내역과 결제 결과
import { get } from '../lib/api.js';
import { html, show } from '../lib/html.js';
import { backLink, badge, dateTime, empty, won } from '../lib/ui.js';

export const title = ({ id }) => (id ? '주문 결과' : '주문 내역');
export const needsLogin = true;

export default (root, ctx) => (ctx.params.id ? detail(root, ctx) : list(root));

async function list(root) {
  const orders = await get('/api/orders');
  show(root, html`
    <h1 tabindex="-1">주문 내역</h1>
    ${orders.length ? html`
      <div class="table-box"><table class="table">
        <thead><tr><th scope="col">주문 일시</th><th scope="col">상품</th><th scope="col">번호</th><th scope="col" class="num">금액</th><th scope="col">상태</th></tr></thead>
        <tbody>${orders.map((o) => html`
          <tr>
            <td data-label="주문 일시">${dateTime(o.createdAt)}</td>
            <td data-label="상품"><a href="/orders/${o.id}">${o.productName}${o.kind === 'shipping' ? '' : ` ${o.qty}구`}</a></td>
            <td data-label="번호">${o.numbers.join(', ')}</td>
            <td data-label="금액" class="num">${won(o.amount)}</td>
            <td data-label="상태">${badge(o.status)}</td>
          </tr>`)}</tbody>
      </table></div>`
      : empty('아직 주문이 없어요', '오리파를 구매하면 결제 결과가 여기에 남아요.', html`<a class="btn" href="/">오리파 보러 가기</a>`)}`);
}

const HEAD = {
  pending: ['결제를 기다리고 있어요', '아직 결제하지 않은 주문이에요.'],
  confirming: ['결제 결과를 확인하고 있어요', '결제사 응답을 기다리는 중이에요. 다시 결제하지 마세요. 결과가 나오면 화면이 바뀌어요.'],
  paid: ['결제가 완료됐어요', '방송에서 개봉하면 결과가 보관함에 들어와요.'],
  failed: ['결제가 승인되지 않았어요', '잡아 두었던 번호는 다시 풀렸어요.'],
  cancelled: ['주문을 취소했어요', '결제되지 않았고, 번호는 다시 풀렸어요.'],
  expired: ['주문 시간이 지났어요', '결제되지 않았고, 번호는 다시 풀렸어요.'],
  refunding: ['환불을 처리하고 있어요', '결제사 확인이 끝나면 환불 완료로 바뀌어요.'],
  refunded: ['환불이 완료됐어요', '카드사에 따라 실제 입금까지 며칠 걸릴 수 있어요.'],
};

// 배송비 주문은 번호 예약과 상관이 없어 안내가 다릅니다.
const SHIPPING_HEAD = {
  paid: ['배송 신청이 완료됐어요', '발송하면 보관함에서 운송장 번호를 볼 수 있어요.'],
  failed: ['결제가 승인되지 않았어요', '카드는 보관함에 그대로 있어요.'],
  cancelled: ['배송 신청을 취소했어요', '결제되지 않았고, 카드는 보관함에 그대로 있어요.'],
  expired: ['결제 시간이 지났어요', '결제되지 않았고, 카드는 보관함에 그대로 있어요.'],
  refunded: ['배송비를 환불했어요', '배송 신청이 취소되어 카드는 보관함으로 돌아갔어요.'],
};

async function detail(root, { params }) {
  let stopped = false;
  let timer;
  async function draw(focus) {
    const o = await get(`/api/orders/${params.id}`);
    if (stopped) return;
    const shipping = o.kind === 'shipping';
    const [head, body] = (shipping && SHIPPING_HEAD[o.status]) || HEAD[o.status];
    const again = backLink(o);
    show(root, html`
      <div class="narrow">
        <h1 tabindex="-1">${head}</h1>
        <p>${body}</p>
        ${o.failure ? html`<p class="alert">${o.failure.message}</p>` : ''}
        <div class="panel"><dl class="rows">
          <div><dt>상태</dt><dd>${badge(o.status)}</dd></div>
          <div><dt>주문번호</dt><dd class="code">${o.id}</dd></div>
          <div><dt>상품</dt><dd>${o.productName}${shipping ? '' : ` ${o.qty}구`}</dd></div>
          <div><dt>번호</dt><dd>${o.numbers.map((n) => `${n}번`).join(', ')}</dd></div>
          <div><dt>금액</dt><dd>${won(o.amount)}</dd></div>
          ${shipping ? html`<div><dt>받는 곳</dt><dd>(${o.address.postcode}) ${o.address.address1} ${o.address.address2}</dd></div>` : html`<div><dt>배송비</dt><dd>배송 신청할 때 결제</dd></div>`}
          <div><dt>${o.paidAt ? '결제 일시' : '주문 일시'}</dt><dd>${dateTime(o.paidAt || o.createdAt)}</dd></div>
        </dl></div>
        <p class="actions">
          ${o.status === 'paid' ? html`<a class="btn btn-primary" href="/vault">보관함 보기</a>` : ''}
          ${o.status === 'pending' ? html`<a class="btn btn-primary" href="/checkout/${o.id}">결제 계속하기</a>` : ''}
          ${['failed', 'cancelled', 'expired'].includes(o.status) ? html`<a class="btn btn-primary" href="${again}">${shipping ? '보관함으로' : '다시 주문하기'}</a>` : ''}
          <a class="btn" href="/orders">주문 내역</a>
          <a class="btn" href="/inquiries?new=1">문의하기</a>
        </p>
      </div>`);
    if (focus) root.querySelector('h1').focus({ preventScroll: true });
    if (o.status === 'confirming') timer = setTimeout(() => draw(true).catch(() => { timer = setTimeout(() => draw(true).catch(() => {}), 8000); }), 4000);
  }
  await draw(false);
  return () => { stopped = true; clearTimeout(timer); };
}
