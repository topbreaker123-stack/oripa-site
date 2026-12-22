// 방송 송출용 현황판(/?display=1). OBS 브라우저 소스에 맞춰 화면을 꽉 채웁니다.
// 주소 옵션: &product=상품주소  &bg=transparent(배경 투명)
import products from '/data/products.js';
import { STATES, legend, watchBoard } from '../lib/board.js';
import { html, show } from '../lib/html.js';

export default function display(body) {
  const query = new URLSearchParams(location.search);
  const product = products.find((p) => p.slug === query.get('product')) || products[0];
  document.title = `${product.name} 현황판`;
  body.className = `display${query.get('bg') === 'transparent' ? ' display-clear' : ''}`;
  show(body, html`
    <main class="stage" aria-label="${product.name} 현황판">
      <header class="stage-head">
        <h1>${product.name}</h1>
        <dl class="stage-counts">
          <div><dt>남음</dt><dd id="c-left">-</dd></div>
          <div><dt>판매</dt><dd id="c-sold">-</dd></div>
          <div><dt>개봉</dt><dd id="c-opened">-</dd></div>
          <div><dt>전체</dt><dd>${product.total}</dd></div>
        </dl>
        ${legend(['-', 's', 'o'])}
      </header>
      <ol class="stage-grid">
        ${Array.from({ length: product.total }, (_, i) => html`<li class="cell"><b>${i + 1}</b><small></small></li>`)}
      </ol>
      <p class="stage-warn" id="warn" role="status" hidden></p>
    </main>`);

  const grid = body.querySelector('.stage-grid');
  const cells = [...grid.children];
  const fit = () => {
    // 칸이 정사각형에 가장 가까워지는 열 개수를 고릅니다. 1920x1080 에서는 20열 10줄입니다.
    const { width, height } = grid.getBoundingClientRect();
    const options = [5, 8, 10, 20, 25, 40];
    const shape = (c) => Math.abs(Math.log(width / c / (height / Math.ceil(product.total / c))));
    const columns = options.reduce((best, c) => (shape(c) < shape(best) ? c : best));
    const rows = Math.ceil(product.total / columns);
    grid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    grid.style.setProperty('--cell', `${Math.min(width / columns, height / rows)}px`);
  };
  window.addEventListener('resize', fit);
  fit();

  const warn = body.querySelector('#warn');
  let last = null;
  watchBoard(product.slug, {
    interval: 3000,
    always: true, // OBS 에서 장면이 바뀌어 숨겨져 있어도 계속 갱신합니다.
    onData(board) {
      last = new Date();
      warn.hidden = true;
      cells.forEach((el, i) => {
        // 결제 중인 번호는 아직 팔린 것이 아니므로 방송에서는 남음으로 보입니다.
        const state = STATES[board.cells[i] === 'r' ? '-' : board.cells[i]];
        el.className = `cell is-${state.key}`;
        el.lastElementChild.textContent = state.key === 'available' ? '' : state.label;
      });
      body.querySelector('#c-left').textContent = board.counts.available + board.counts.reserved;
      body.querySelector('#c-sold').textContent = board.counts.sold;
      body.querySelector('#c-opened').textContent = board.counts.opened;
    },
    onError() {
      warn.hidden = false;
      warn.textContent = last ? `연결을 다시 시도하고 있어요. 마지막 갱신 ${last.toLocaleTimeString('ko-KR')}` : '연결을 다시 시도하고 있어요.';
    },
  });
}
