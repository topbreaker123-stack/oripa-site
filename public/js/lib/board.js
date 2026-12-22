// 번호판: 상세, 관리자, 방송 현황판이 같은 데이터를 씁니다.
import { get } from './api.js';
import { html } from './html.js';

export const STATES = {
  '-': { key: 'available', label: '남음' },
  r: { key: 'reserved', label: '결제 중' },
  s: { key: 'sold', label: '판매' },
  o: { key: 'opened', label: '개봉' },
};

// 일정 간격으로 최신 상태를 가져옵니다. 화면이 가려져 있으면 쉬고, 실패하면 마지막 상태를 유지한 채 다시 시도합니다.
// 나중에 실시간 푸시(SSE, WebSocket)로 바꾸려면 이 함수만 고치면 됩니다.
export function watchBoard(slug, { interval, onData, onError, always = false }) {
  let stopped = false;
  let timer;
  let fails = 0;
  async function tick() {
    clearTimeout(timer);
    if (stopped) return;
    if (always || !document.hidden) {
      try {
        const board = await get(`/api/board?slug=${encodeURIComponent(slug)}`);
        if (stopped) return;
        fails = 0;
        onData(board);
      } catch (error) {
        if (stopped) return;
        fails += 1;
        onError?.(error);
      }
    }
    timer = setTimeout(tick, interval * Math.min(fails + 1, 5));
  }
  const wake = () => { if (!document.hidden) tick(); };
  document.addEventListener('visibilitychange', wake);
  tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', wake);
  };
}

// 번호 버튼 격자. Tab 은 격자에 한 번만 멈추고, 안에서는 방향키로 움직입니다.
export function numberGrid(total, label) {
  const cells = Array.from({ length: total }, (_, i) => html`
    <button type="button" class="cell" data-n="${i + 1}" tabindex="${i ? -1 : 0}"><b>${i + 1}</b><small></small></button>`);
  return html`<div class="grid" role="group" aria-label="${label}">${cells}</div>`;
}

export function paintGrid(grid, cells, picked, { lockTaken }) {
  grid.querySelectorAll('.cell').forEach((el, i) => {
    const state = STATES[cells[i]];
    const on = picked.has(i + 1);
    el.className = `cell is-${state.key}${on ? ' is-picked' : ''}`;
    el.setAttribute('aria-pressed', String(on));
    el.setAttribute('aria-label', `${i + 1}번 ${state.label}`);
    if (lockTaken) el.setAttribute('aria-disabled', String(cells[i] !== '-'));
    el.querySelector('small').textContent = on ? '선택' : cells[i] === '-' ? '' : state.label;
  });
}

export function gridKeys(grid) {
  const move = (el) => {
    if (!el) return;
    grid.querySelector('[tabindex="0"]').tabIndex = -1;
    el.tabIndex = 0;
    el.focus();
  };
  grid.addEventListener('keydown', (e) => {
    const now = e.target.closest('.cell');
    if (!now) return;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
    if (!step) return;
    e.preventDefault();
    move(grid.querySelector(`[data-n="${Number(now.dataset.n) + step}"]`));
  });
  grid.addEventListener('focusin', (e) => {
    if (e.target.tabIndex !== 0) move(e.target.closest('.cell'));
  });
}

export const legend = (keys) => html`
  <ul class="legend">${keys.map((k) => html`<li><i class="swatch is-${STATES[k].key}"></i>${STATES[k].label}</li>`)}</ul>`;
