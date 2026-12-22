// 보관함: 개봉 결과 보관, 남은 기간, 배송 신청
import site from '/data/site.js';
import { shipping as rule, shippingFee } from '/data/shipping.js';
import { get, post } from '../lib/api.js';
import { html, show } from '../lib/html.js';
import { badge, busy, date, dateTime, empty, formError, won } from '../lib/ui.js';

export const title = '보관함';
export const needsLogin = true;

const leftText = (i) => {
  if (!i.expiresAt) return '-';
  if (['requested', 'shipped'].includes(i.status)) return '-';
  if (i.status === 'expired') return '기간 지남';
  return i.daysLeft === 0 ? '오늘까지' : `${i.daysLeft}일`;
};

export default async function vault(root, { navigate }) {
  const { items, shipping } = await get('/api/vault');
  const canShip = (i) => ['stored', 'soon'].includes(i.status);
  const soon = items.filter((i) => i.status === 'soon').length;
  show(root, html`
    <h1 tabindex="-1">보관함</h1>
    <p class="muted">개봉한 카드는 입고일부터 ${site.storageMonths}개월 동안 보관해요. 기간 안에 배송을 신청해 주세요.</p>
    ${soon ? html`<p class="alert alert-info">보관 기간이 ${site.storageSoonDays}일 이하로 남은 카드가 ${soon}장 있어요.</p>` : ''}
    ${items.length ? html`
      <form id="ship" novalidate>
        <div class="table-box"><table class="table">
          <thead><tr><th scope="col"><span class="sr">선택</span></th><th scope="col">번호</th><th scope="col">카드</th><th scope="col">입고일</th><th scope="col">만료일</th><th scope="col">남은 기간</th><th scope="col">상태</th></tr></thead>
          <tbody>${items.map((i) => html`
            <tr>
              <td class="pick" data-label="배송 선택">${canShip(i) ? html`<input type="checkbox" name="item" value="${i.id}" aria-label="${i.number}번 ${i.cardName || '카드'} 배송 선택">` : ''}</td>
              <td data-label="번호">${i.number}번</td>
              <td data-label="카드">${i.cardName || (i.status === 'waiting' ? html`<span class="muted">개봉 전</span>` : html`<span class="muted">카드 이름 등록 중</span>`)}<small>${i.productName}</small></td>
              <td data-label="입고일">${date(i.storedAt)}</td>
              <td data-label="만료일">${date(i.expiresAt)}</td>
              <td data-label="남은 기간">${leftText(i)}</td>
              <td data-label="상태">${badge(i.status === 'expired' ? 'over' : i.status)}</td>
            </tr>`)}</tbody>
        </table></div>
        ${items.some((i) => i.status === 'expired') ? html`<p class="fine">보관 기간이 지난 카드는 1:1 문의로 수령을 요청해 주세요. <a href="/inquiries?new=1">문의하기</a></p>` : ''}
        ${items.some(canShip) ? html`
          <section class="panel form ship" aria-labelledby="ship-title">
            <h2 id="ship-title">배송 신청</h2>
            <p class="muted" id="count" aria-live="polite">위 목록에서 받을 카드를 골라 주세요.</p>
            <div class="two">
              <label>받는 분<input name="name" autocomplete="name" maxlength="40" required></label>
              <label>휴대폰 번호<input name="phone" type="tel" autocomplete="tel" placeholder="010-0000-0000" maxlength="13" required></label>
              <label>우편번호<input name="postcode" inputmode="numeric" autocomplete="postal-code" maxlength="5" required></label>
            </div>
            <label>주소<input name="address1" autocomplete="address-line1" maxlength="120" required></label>
            <label>상세 주소<input name="address2" autocomplete="address-line2" maxlength="120"></label>
            <label>배송 메모(선택)<input name="memo" maxlength="100"></label>
            <p class="total"><span>배송비</span><strong id="fee"></strong></p>
            <p class="fine" id="fee-note" aria-live="polite"></p>
            <p class="error" role="alert"></p>
            <button class="btn btn-primary">배송비 결제하고 신청하기</button>
          </section>` : ''}
      </form>`
      : empty('보관함이 비어 있어요', '구매한 번호와 개봉 결과가 여기에 들어와요.', html`<a class="btn" href="/">오리파 보러 가기</a>`)}
    ${shipping.length ? html`
      <section class="block"><h2>배송 신청 내역</h2>
        <div class="table-box"><table class="table">
          <thead><tr><th scope="col">신청 일시</th><th scope="col">카드</th><th scope="col" class="num">배송비</th><th scope="col">운송장</th><th scope="col">상태</th></tr></thead>
          <tbody>${shipping.map((s) => html`<tr>
            <td data-label="신청 일시">${dateTime(s.createdAt)}</td>
            <td data-label="카드">${s.items.map((i) => `${i.number}번 ${i.cardName || ''}`.trim()).join(', ')}</td>
            <td data-label="배송비" class="num">${won(s.fee)}</td>
            <td data-label="운송장">${s.tracking ? `${s.carrier} ${s.tracking}` : '-'}</td>
            <td data-label="상태">${badge(s.status)}</td></tr>`)}</tbody>
        </table></div></section>` : ''}`);

  const form = root.querySelector('#ship');
  if (!form?.querySelector('.ship')) return;
  const chosen = () => [...form.querySelectorAll('[name=item]:checked')].map((el) => el.value);
  form.addEventListener('change', () => {
    const n = chosen().length;
    form.querySelector('#count').textContent = n ? `${n}장을 골랐어요.` : '위 목록에서 받을 카드를 골라 주세요.';
  });
  const f = form.elements;
  // 우편번호와 주소를 적는 대로 배송비를 다시 계산합니다. 실제 금액은 서버가 같은 규칙으로 한 번 더 계산합니다.
  function drawFee() {
    const fee = shippingFee(f.postcode.value, f.address1.value);
    form.querySelector('#fee').textContent = won(fee.amount);
    form.querySelector('#fee-note').textContent = fee.remote
      ? `제주·도서 지역이라 ${won(rule.remoteExtra)}이 추가됐어요. 여러 장을 함께 신청해도 배송비는 한 번만 받아요.`
      : `제주·도서 지역은 ${won(rule.remoteExtra)}이 추가돼요. 여러 장을 함께 신청해도 배송비는 한 번만 받아요.`;
  }
  drawFee();
  form.addEventListener('input', drawFee);
  let requestKey = crypto.randomUUID();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    formError(form, '');
    busy(form.querySelector('.btn-primary'), async () => {
      const key = requestKey;
      requestKey = crypto.randomUUID();
      const order = await post('/api/shipping', {
        items: chosen(),
        requestKey: key,
        ...Object.fromEntries(['name', 'phone', 'postcode', 'address1', 'address2', 'memo'].map((k) => [k, f[k].value])),
      });
      await navigate(`/checkout/${order.id}`);
    }, (_e, message) => formError(form, message));
  });
}
