// 오리파 상세: 수량과 번호 선택, 힛 카드 이름
import site from '/data/site.js';
import { post, session } from '../lib/api.js';
import { starIcon } from '../lib/art.js';
import { gridKeys, legend, numberGrid, paintGrid, watchBoard } from '../lib/board.js';
import { cachedProduct, loadProducts, outdated } from '../lib/catalog.js';
import { fillable, html, show } from '../lib/html.js';
import { badge, busy, thumb, toast, won } from '../lib/ui.js';

export const title = ({ slug }) => cachedProduct(slug)?.name || '상품';

export default async function product(root, { params, query, navigate }) {
  const p = (await loadProducts()).find((x) => x.slug === params.slug);
  if (!p) {
    show(root, html`<h1 tabindex="-1">상품을 찾을 수 없어요</h1><p class="actions"><a class="btn" href="/">오리파 목록으로</a></p>`);
    return undefined;
  }
  const clamp = (n) => Math.min(Math.max(Math.trunc(n) || 1, 1), p.maxPerOrder);
  const picked = new Set((query.get('numbers') || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= p.total).slice(0, p.maxPerOrder));
  let qty = clamp(Math.max(Number(query.get('qty')), picked.size));
  let board = null;
  let requestKey = crypto.randomUUID();
  const payable = session.features.payment;

  show(root, html`
    <div class="detail">
      ${thumb(p)}
      <section class="buy">
        <div id="state">${badge(p.status)}</div>
        <h1 tabindex="-1">${p.name}</h1>
        <p class="muted">${p.total}구 구성, ${p.summary}</p>
        <p class="price">${won(p.price)} <small>1구</small></p>
        <dl class="rows">
          <div><dt>남은 수량</dt><dd><span id="left">확인 중</span> / ${p.total}구</dd></div>
          <div><dt>보관함 보관</dt><dd>개봉일부터 ${site.storageMonths}개월</dd></div>
          <div><dt>배송비</dt><dd>${site.policy.shippingFee}</dd></div>
        </dl>
        <div class="qty">
          <label for="qty">구매 수량</label>
          <div class="stepper">
            <button type="button" id="minus" aria-label="수량 줄이기">−</button>
            <input id="qty" type="number" inputmode="numeric" min="1" max="${p.maxPerOrder}" value="${qty}">
            <button type="button" id="plus" aria-label="수량 늘리기">+</button>
          </div>
        </div>
        <p class="picked" id="picked" aria-live="polite"></p>
        <p class="total"><span>총 결제 금액</span><strong id="total"></strong></p>
        <button type="button" class="btn btn-primary btn-wide" id="buy" ${payable && p.status === 'open' ? '' : html`disabled`}>
          ${p.status !== 'open' ? '지금은 판매하지 않아요' : payable ? '구매하기' : '홈페이지 결제 준비 중'}
        </button>
        <p class="fine">배송비는 개봉한 뒤 보관함에서 배송을 신청할 때 결제해요.</p>
        <p class="fine">만 ${site.adultAge}세 이상 성인인증을 마친 회원만 구매할 수 있어요. <a href="/refund">환불·취소 정책</a></p>
      </section>
    </div>

    <section class="block" aria-labelledby="set-title">
      <h2 class="sec" id="set-title">${starIcon}구성 안내</h2>
      <dl class="sets">
        <div><dt>힛 카드</dt><dd><strong>${p.hits.length}구</strong><span>아래 힛 카드 ${p.hits.length}장</span></dd></div>
        ${p.rest ? html`<div><dt>나머지</dt><dd><strong>${p.total - p.hits.length}구</strong><span>${p.rest}</span></dd></div>` : ''}
        ${p.lastOne ? html`<div class="last-one"><dt>라스트원</dt><dd><strong>${p.lastOne}</strong><span>마지막 구를 구매한 분께 드려요.</span></dd></div>` : ''}
      </dl>
    </section>

    <section class="block" aria-labelledby="hits-title">
      <h2 class="sec" id="hits-title">${starIcon}힛 카드 ${p.hits.length}장</h2>
      <ol class="hits">${p.hits.map((name) => html`<li><span>${fillable(name)}</span></li>`)}</ol>
    </section>

    <section class="block" aria-labelledby="numbers-title">
      <div class="block-head">
        <div>
          <h2 class="sec" id="numbers-title">${starIcon}번호 선택</h2>
          <p class="muted">원하는 번호를 고르세요. 고르지 않은 수량은 남은 번호 중에서 자동으로 정해져요.</p>
        </div>
        ${legend(['-', 'r', 's', 'o'])}
      </div>
      ${numberGrid(p.total, `${p.name} 번호판. 방향키로 이동하고 스페이스로 선택하세요.`)}
    </section>

    <section class="block" aria-labelledby="guide-title">
      <h2 class="sec" id="guide-title">${starIcon}개봉과 배송 안내</h2>
      <ul class="notes">
        <li>구매한 번호는 유튜브 방송에서 개봉하고, 결과는 보관함에 들어와요.</li>
        <li>개봉하기 전에는 취소할 수 있어요. 개봉하면 결과가 확정되어 단순 변심으로는 취소·환불할 수 없어요.</li>
        <li>개봉한 카드는 ${site.storageMonths}개월 동안 보관해요. 배송비는 ${site.policy.shippingFee}이에요.</li>
        <li>방송 중 사고가 생기면 사실 확인을 위해 CCTV 영상을 공개할 수 있어요.</li>
      </ul>
      <p class="fine"><a href="/terms">이용약관</a> <a href="/refund">환불·취소 정책</a></p>
    </section>`);

  const $ = (id) => root.querySelector(`#${id}`);
  const grid = root.querySelector('.grid');
  gridKeys(grid);

  function draw() {
    if (board) {
      const lost = [...picked].filter((n) => board.cells[n - 1] !== '-');
      if (lost.length) {
        lost.forEach((n) => picked.delete(n));
        toast(`${lost.join(', ')}번은 다른 분이 먼저 선택해서 뺐어요.`);
      }
      paintGrid(grid, board.cells, picked, { lockTaken: true });
      const left = board.counts.available + board.counts.reserved;
      $('left').textContent = left;
      if (!left && p.status === 'open') {
        show($('state'), badge('soldout'));
        $('buy').textContent = '품절';
      }
    }
    $('qty').value = qty;
    $('minus').disabled = qty <= 1;
    $('plus').disabled = qty >= p.maxPerOrder;
    $('total').textContent = won(p.price * qty);
    const list = [...picked].sort((a, b) => a - b).map((n) => `${n}번`).join(', ');
    const rest = qty - picked.size;
    $('picked').textContent = !list ? `번호 ${qty}개 자동 배정` : rest ? `${list} 선택, 나머지 ${rest}개 자동 배정` : `${list} 선택`;
  }

  function setQty(value) {
    qty = clamp(value);
    while (picked.size > qty) picked.delete([...picked].pop());
    draw();
  }
  $('minus').addEventListener('click', () => setQty(qty - 1));
  $('plus').addEventListener('click', () => setQty(qty + 1));
  $('qty').addEventListener('change', (e) => setQty(Number(e.target.value)));

  grid.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || !board) return;
    const n = Number(cell.dataset.n);
    if (picked.has(n)) {
      picked.delete(n);
    } else if (board.cells[n - 1] !== '-') {
      toast(`${n}번은 지금 선택할 수 없어요.`);
      return;
    } else if (picked.size >= p.maxPerOrder) {
      toast(`한 번에 ${p.maxPerOrder}구까지 살 수 있어요.`);
      return;
    } else {
      picked.add(n);
      qty = Math.max(qty, picked.size);
    }
    draw();
  });

  const here = () => `/products/${p.slug}?qty=${qty}${picked.size ? `&numbers=${[...picked].join(',')}` : ''}`;
  // 보고 있는 동안 가격이나 구 수가 바뀌면, 고른 번호를 유지한 채 새 정보로 다시 엽니다.
  let reloading = false;
  let stopped = false;
  async function refresh() {
    if (reloading) return;
    reloading = true;
    const fresh = (await loadProducts({ force: true })).find((x) => x.slug === p.slug);
    reloading = false;
    if (stopped || !fresh || !outdated(p, fresh)) return;
    toast('상품 정보가 바뀌어 새로 불러왔어요.');
    await navigate(here(), { replace: true });
  }

  $('buy').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const back = here();
    if (!session.user) return navigate(`/login?next=${encodeURIComponent(back)}`);
    if (!session.user.consent || session.user.adult.status !== 'verified') return navigate(`/verify?next=${encodeURIComponent(back)}`);
    try {
      history.replaceState(null, '', back);
      const order = await post('/api/orders', { slug: p.slug, unitPrice: p.price, qty, numbers: [...picked], requestKey });
      return await navigate(`/checkout/${order.id}`);
    } catch (error) {
      requestKey = crypto.randomUUID();
      if (error.code === 'PRICE_CHANGED') return void await refresh();
      (error.taken || []).forEach((n) => picked.delete(n));
      draw();
      throw error;
    }
  }));

  draw();
  const stop = watchBoard(p.slug, {
    interval: 6000,
    onData(next) {
      if (outdated(p, next)) return void refresh();
      board = next;
      draw();
    },
  });
  return () => { stopped = true; stop(); };
}
