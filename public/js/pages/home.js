// 메인: 배너, 진행 중인 오리파 목록, 이용 방법
import site from '/data/site.js';
import { cardArt, starIcon } from '../lib/art.js';
import { watchBoard } from '../lib/board.js';
import { loadProducts } from '../lib/catalog.js';
import { html, show } from '../lib/html.js';
import { badge, thumb, won } from '../lib/ui.js';

export const title = '';

const stock = (p) => html`
  <div class="stock">
    <p><span>남은 수량</span> <strong><span class="left">확인 중</span> / <span class="all">${p.total}</span>구</strong></p>
    <div class="bar" aria-hidden="true"><i></i></div>
  </div>`;

export default async function home(root) {
  const products = await loadProducts();
  const youtube = site.youtube.url || `https://www.youtube.com/results?search_query=${encodeURIComponent(site.youtube.name)}`;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const cast = site.nextBroadcast;
  const listed = products.filter((p) => p.status !== 'closed');
  const main = listed[0];
  show(root, html`
    ${main ? html`
      <section class="hero" data-slug="${main.slug}">
        <div class="hero-text">
          <div class="product-state">${badge(main.status)}</div>
          <h1 tabindex="-1">${main.name}</h1>
          <p class="hero-facts"><span class="chip">${main.total}구</span><strong>${won(main.price)}</strong><small>1구</small></p>
          ${stock(main)}
          <a class="btn btn-light" href="/products/${main.slug}">상세 보기</a>
        </div>
        ${cardArt(main.total)}
      </section>` : html`<h1 tabindex="-1">${site.serviceName}</h1>`}
    <p class="cast">
      ${cast?.date >= today ? html`<span>${cast.text}</span>` : html`<span>개봉은 유튜브 방송에서 진행해요.</span>`}
      <a href="${youtube}" target="_blank" rel="noopener">유튜브 채널 ${site.youtube.name}<span class="sr"> (새 창)</span></a>
    </p>
    <section class="block" aria-labelledby="list-title">
      <h2 class="sec" id="list-title">${starIcon}진행 중인 오리파</h2>
      <ul class="products ${listed.length === 1 ? 'products-one' : ''}">
        ${listed.map((p) => html`
          <li class="product" data-slug="${p.slug}">
            ${thumb(p)}
            <div class="product-body">
              <div class="product-state">${badge(p.status)}</div>
              <h3><a href="/products/${p.slug}">${p.name}</a></h3>
              <p class="muted">${p.total}구 구성, ${p.summary}</p>
              <p class="price">${won(p.price)} <small>1구</small></p>
              ${stock(p)}
            </div>
          </li>`)}
      </ul>
      ${listed.length ? '' : html`<p class="empty">지금 진행 중인 오리파가 없어요.</p>`}
    </section>
    <section class="block" aria-labelledby="how-title">
      <h2 class="sec" id="how-title">${starIcon}이용 방법</h2>
      <ol class="how">
        <li><span class="chip">1</span><div><h3>번호 고르기</h3><p>원하는 번호를 고르거나 자동 배정으로 구매해요. 구매할 때 성인인증을 한 번 해요.</p></div></li>
        <li><span class="chip">2</span><div><h3>방송에서 개봉</h3><p>구매한 번호를 유튜브 방송에서 열어요.</p></div></li>
        <li><span class="chip">3</span><div><h3>보관함에서 받기</h3><p>개봉한 카드는 ${site.storageMonths}개월 동안 보관하고, 원할 때 배송을 신청해요.</p></div></li>
      </ol>
    </section>`);

  const stops = listed.map((p) => {
    const spots = [...root.querySelectorAll(`[data-slug="${p.slug}"]`)];
    return watchBoard(p.slug, {
      interval: 15000,
      onData({ counts, total }) {
        const left = counts.available + counts.reserved;
        for (const el of spots) {
          el.querySelector('.left').textContent = left;
          el.querySelector('.all').textContent = total;
          el.querySelector('.bar i').style.width = `${(left / total) * 100}%`;
          show(el.querySelector('.product-state'), badge(p.status === 'open' && !left ? 'soldout' : p.status));
        }
      },
      onError() {
        for (const el of spots) if (el.querySelector('.left').textContent === '확인 중') el.querySelector('.left').textContent = '-';
      },
    });
  });
  return () => stops.forEach((stop) => stop());
}
