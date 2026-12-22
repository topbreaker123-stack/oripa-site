// 메인: 진행 중인 오리파 목록
import products from '/data/products.js';
import site from '/data/site.js';
import { watchBoard } from '../lib/board.js';
import { html, show } from '../lib/html.js';
import { badge, thumb, won } from '../lib/ui.js';

export const title = '';

export default function home(root) {
  const youtube = site.youtube.url || `https://www.youtube.com/results?search_query=${encodeURIComponent(site.youtube.name)}`;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const cast = site.nextBroadcast;
  const listed = products.filter((p) => p.status !== 'closed');
  show(root, html`
    <section class="intro">
      <h1 tabindex="-1">진행 중인 오리파</h1>
      <p class="intro-cast">
        ${cast?.date >= today ? html`<span>${cast.text}</span>` : ''}
        <a href="${youtube}" target="_blank" rel="noopener">유튜브 채널 ${site.youtube.name}<span class="sr"> (새 창)</span></a>
      </p>
    </section>
    <ul class="products ${listed.length === 1 ? 'products-one' : ''}">
      ${listed.map((p) => html`
        <li class="product" data-slug="${p.slug}">
          ${thumb(p)}
          <div class="product-body">
            <div class="product-state">${badge(p.status)}</div>
            <h2><a href="/products/${p.slug}">${p.name}</a></h2>
            <p class="muted">${p.summary}</p>
            <p class="price">${won(p.price)} <small>1구</small></p>
            <div class="stock">
              <p><span>남은 수량</span> <strong><span class="left">확인 중</span> / ${p.total}구</strong></p>
              <div class="bar" aria-hidden="true"><i></i></div>
            </div>
            <span class="btn btn-primary" aria-hidden="true">상세 보기</span>
          </div>
        </li>`)}
    </ul>
    ${listed.length ? '' : html`<p class="empty">지금 진행 중인 오리파가 없어요.</p>`}`);

  const stops = listed.map((p) => {
    const card = root.querySelector(`[data-slug="${p.slug}"]`);
    return watchBoard(p.slug, {
      interval: 15000,
      onData({ counts }) {
        const left = counts.available + counts.reserved;
        card.querySelector('.left').textContent = left;
        card.querySelector('.bar i').style.width = `${(left / p.total) * 100}%`;
        show(card.querySelector('.product-state'), badge(p.status === 'open' && !left ? 'soldout' : p.status));
      },
      onError() {
        if (card.querySelector('.left').textContent === '확인 중') card.querySelector('.left').textContent = '-';
      },
    });
  });
  return () => stops.forEach((stop) => stop());
}
