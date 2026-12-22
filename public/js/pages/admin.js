// 관리자: 번호 상태(스마트스토어 판매분, 방송 개봉), 주문, 배송, 문의
import products from '/data/products.js';
import { get, post } from '../lib/api.js';
import { gridKeys, legend, numberGrid, paintGrid } from '../lib/board.js';
import { html, show } from '../lib/html.js';
import { badge, busy, dateTime, empty, formError, toast, won } from '../lib/ui.js';

export const title = '관리자';

const TABS = [['numbers', '번호 관리'], ['orders', '주문'], ['shipping', '배송'], ['inquiries', '문의'], ['status', '설정 상태']];
const CHANNEL = { site: '홈페이지', smartstore: '스마트스토어', offline: '기타' };

export default async function admin(root, { query, navigate }) {
  let status;
  try {
    status = await get('/api/admin/status');
  } catch (error) {
    if (error.status !== 401) throw error;
    return login(root, navigate);
  }
  const tab = TABS.some(([k]) => k === query.get('tab')) ? query.get('tab') : 'numbers';
  show(root, html`
    <div class="title-row"><h1 tabindex="-1">관리자</h1><button type="button" class="btn" id="out">관리자 로그아웃</button></div>
    <nav class="tabs" aria-label="관리자 메뉴">${TABS.map(([k, l]) => html`<a href="/admin?tab=${k}" ${k === tab ? html`aria-current="page"` : ''}>${l}</a>`)}</nav>
    <div id="tab"></div>`);
  root.querySelector('#out').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    await post('/api/admin/logout');
    await navigate('/admin');
  }));
  return { numbers, orders, shipping, inquiries, status: settings }[tab](root.querySelector('#tab'), status);
}

function login(root, navigate) {
  show(root, html`
    <div class="narrow"><h1 tabindex="-1">관리자 로그인</h1>
      <form class="form panel" novalidate>
        <label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
        <p class="error" role="alert"></p>
        <button class="btn btn-primary btn-wide">로그인</button>
      </form></div>`);
  const form = root.querySelector('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    busy(form.querySelector('button'), async () => {
      await post('/api/admin/login', { password: form.elements.password.value });
      await navigate('/admin');
    }, (_e, message) => formError(form, message));
  });
}

// "3, 10-15" 처럼 적은 번호를 목록으로 바꿉니다.
export function parseNumbers(value, total) {
  const out = new Set();
  for (const part of value.split(/[\s,]+/).filter(Boolean)) {
    const m = /^(\d+)(?:[-~](\d+))?$/.exec(part);
    const from = Number(m?.[1]);
    const to = Number(m?.[2] || m?.[1]);
    if (!m || from < 1 || to > total || from > to) return null;
    for (let n = from; n <= to; n += 1) out.add(n);
  }
  return out;
}

async function numbers(root) {
  let product = products[0];
  let board;
  const picked = new Set();
  show(root, html`
    <p class="muted">스마트스토어에서 팔린 번호는 판매로, 방송에서 연 번호는 개봉으로 바꿔 주세요. 상세 화면과 방송 현황판에 몇 초 안에 반영돼요.</p>
    <div class="admin-numbers">
      <form class="panel form sticky" novalidate>
        <label ${products.length < 2 ? html`hidden` : ''}>상품<select name="product">${products.map((p) => html`<option value="${p.slug}">${p.name}</option>`)}</select></label>
        <label>번호<input name="numbers" inputmode="text" autocomplete="off" placeholder="예: 3, 10-15"></label>
        <label>개봉 카드 이름(번호 하나일 때)<input name="result" maxlength="80" autocomplete="off"></label>
        <label>새로 판매 처리할 때 판매 경로<select name="channel"><option value="smartstore">스마트스토어</option><option value="offline">기타</option></select></label>
        <p class="error" role="alert"></p>
        <div class="stack">
          <button class="btn btn-sold" data-state="sold">판매로 바꾸기</button>
          <button class="btn btn-opened" data-state="opened">개봉으로 바꾸기</button>
          <button class="btn" data-state="available">남음으로 되돌리기</button>
        </div>
        <p id="info" class="fine" aria-live="polite"></p>
        <p class="fine"><a href="/?display=1" target="_blank">방송 현황판 열기</a></p>
      </form>
      <div>
        <div class="block-head"><p id="counts"></p>${legend(['-', 'r', 's', 'o'])}</div>
        <div id="board"></div>
      </div>
    </div>`);
  const form = root.querySelector('form');
  const f = form.elements;

  function draw() {
    const grid = root.querySelector('.grid');
    paintGrid(grid, board.cells, picked, { lockTaken: false });
    const c = board.counts;
    root.querySelector('#counts').textContent = `남음 ${c.available} · 결제 중 ${c.reserved} · 판매 ${c.sold} · 개봉 ${c.opened}`;
    const one = picked.size === 1 ? [...picked][0] : null;
    const info = one && board.numbers[one];
    root.querySelector('#info').textContent = !one ? (picked.size ? `${picked.size}개 선택` : '')
      : info ? `${one}번: ${CHANNEL[info.ch] || '홈페이지 결제 중'}${info.result ? `, ${info.result}` : ''}` : `${one}번: 남음`;
  }
  async function load() {
    board = await get(`/api/admin/board?slug=${product.slug}`);
    show(root.querySelector('#board'), numberGrid(product.total, '번호판. 방향키로 이동하고 스페이스로 선택하세요.'));
    const grid = root.querySelector('.grid');
    gridKeys(grid);
    grid.addEventListener('click', (e) => {
      const cell = e.target.closest('.cell');
      if (!cell) return;
      const n = Number(cell.dataset.n);
      if (!picked.delete(n)) picked.add(n);
      f.numbers.value = [...picked].sort((a, b) => a - b).join(', ');
      fillResult();
      draw();
    });
    draw();
  }
  const fillResult = () => { f.result.value = picked.size === 1 ? board.numbers[[...picked][0]]?.result || '' : ''; };

  f.numbers.addEventListener('input', () => {
    const list = parseNumbers(f.numbers.value, product.total);
    picked.clear();
    list?.forEach((n) => picked.add(n));
    fillResult();
    draw();
  });
  f.product.addEventListener('change', () => {
    product = products.find((p) => p.slug === f.product.value);
    picked.clear();
    f.numbers.value = '';
    load().catch((error) => toast(error.message));
  });
  // 번호 칸에서 엔터를 치면 실수로 바뀌지 않게 하고, 버튼을 눌렀을 때만 적용합니다.
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    formError(form, '');
    const list = parseNumbers(f.numbers.value, product.total);
    if (!list?.size) return void formError(form, `번호를 1부터 ${product.total} 사이로 적어 주세요. 예: 3, 10-15`);
    const { state } = e.submitter.dataset;
    if (state === 'available' && [...list].some((n) => board.cells[n - 1] !== '-') && !window.confirm(`${[...list].join(', ')}번을 다시 판매 가능한 상태로 되돌릴까요?`)) return;
    busy(e.submitter, async () => {
      board = await post('/api/admin/numbers', {
        slug: product.slug, numbers: [...list], state, channel: f.channel.value, result: state === 'opened' ? f.result.value : '',
      });
      toast(`${list.size}개 번호를 바꿨어요.`);
      picked.clear();
      f.numbers.value = '';
      f.result.value = '';
      draw();
      f.numbers.focus();
    }, (_e, message) => formError(form, message));
  });
  await load();
  let stopped = false;
  const timer = setInterval(async () => {
    if (document.hidden || form.querySelector('[aria-busy]')) return;
    const next = await get(`/api/admin/board?slug=${product.slug}`).catch(() => null);
    if (!stopped && next && next.slug === product.slug && next.rev >= board.rev) { board = next; draw(); }
  }, 6000);
  return () => { stopped = true; clearInterval(timer); };
}

const who = (r) => html`${r.user?.name || '탈퇴 회원'}<small>${r.user?.email || ''}</small>`;

async function orders(root) {
  const rows = await get('/api/admin/orders');
  show(root, rows.length ? html`
    <div class="table-box"><table class="table">
      <thead><tr><th scope="col">주문 일시</th><th scope="col">구매자</th><th scope="col">번호</th><th scope="col" class="num">금액</th><th scope="col">상태</th><th scope="col">처리</th></tr></thead>
      <tbody>${rows.map((o) => {
        const overdue = o.status === 'pending' && Date.parse(o.expiresAt) < Date.now();
        return html`<tr>
          <td data-label="주문 일시">${dateTime(o.createdAt)}<small class="code">${o.pgOrderId || o.id}</small></td>
          <td data-label="구매자">${who(o)}</td>
          <td data-label="번호">${o.numbers.join(', ')}</td>
          <td data-label="금액" class="num">${won(o.amount)}</td>
          <td data-label="상태">${badge(overdue ? 'expired' : o.status)}</td>
          <td data-label="처리">
            ${o.status === 'confirming' ? html`<button type="button" class="btn btn-small" data-act="check" data-uid="${o.uid}" data-id="${o.id}">결과 확인</button>` : ''}
            ${['paid', 'refunding'].includes(o.status) ? html`<button type="button" class="btn btn-small" data-act="refund" data-uid="${o.uid}" data-id="${o.id}" data-sum="${won(o.amount)}">전액 환불</button>` : ''}
          </td></tr>`;
      })}</tbody></table></div>`
    : empty('아직 주문이 없어요', '홈페이지에서 결제한 주문이 여기에 보여요.'));
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { act, uid, id, sum } = b.dataset;
    if (act === 'refund' && !window.confirm(`${sum}을 전액 환불할까요? 번호는 다시 판매 상태로 풀려요.`)) return;
    busy(b, async () => {
      await post(`/api/admin/orders/${act}`, { uid, id });
      toast(act === 'refund' ? '환불했어요.' : '결과를 다시 확인했어요.');
      await orders(root);
    });
  };
}

async function shipping(root) {
  const rows = await get('/api/admin/shipping');
  show(root, rows.length ? html`<ul class="cards">${rows.map((s) => html`
    <li class="panel">
      <p>${badge(s.status)} <span class="muted">${dateTime(s.createdAt)}</span></p>
      <p><strong>${s.address.name}</strong> ${s.address.phone}</p>
      <p>(${s.address.postcode}) ${s.address.address1} ${s.address.address2}</p>
      ${s.address.memo ? html`<p class="muted">메모: ${s.address.memo}</p>` : ''}
      <ul>${s.items.map((i) => html`<li>${i.productName} ${i.number}번 ${i.cardName || '(카드 이름 없음)'}</li>`)}</ul>
      ${s.status === 'shipped' ? html`<p>${s.carrier} ${s.tracking}</p>` : html`
        <form class="form inline" data-uid="${s.uid}" data-id="${s.id}" novalidate>
          <label>택배사<input name="carrier" maxlength="30"></label><label>운송장 번호<input name="tracking" maxlength="40"></label>
          <button class="btn btn-primary">발송 처리</button><p class="error" role="alert"></p>
        </form>`}
    </li>`)}</ul>` : empty('배송 신청이 없어요', '회원이 보관함에서 신청하면 여기에 보여요.'));
  root.onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    busy(form.querySelector('button'), async () => {
      await post('/api/admin/shipping', { ...form.dataset, carrier: form.elements.carrier.value, tracking: form.elements.tracking.value });
      toast('발송 처리했어요.');
      await shipping(root);
    }, (_e, message) => formError(form, message));
  };
}

async function inquiries(root) {
  const rows = await get('/api/admin/inquiries');
  show(root, rows.length ? html`<ul class="cards">${rows.map((r) => html`
    <li class="panel">
      <p>${badge(r.status === 'open' ? 'inquiry_open' : 'answered')} <span class="muted">${r.category} · ${dateTime(r.createdAt)} · ${r.user?.name || ''}</span></p>
      <h2>${r.title}</h2><p class="prose">${r.content}</p>
      ${r.files.length ? html`<ul class="files">${r.files.map((f) => html`<li><a href="/api/admin/files/${f.id}?uid=${r.uid}" target="_blank">${f.name}</a></li>`)}</ul>` : ''}
      <form class="form" data-uid="${r.uid}" data-id="${r.id}" novalidate>
        <label>답변<textarea name="content" rows="4" maxlength="3000">${r.answer?.content || ''}</textarea></label>
        <p class="error" role="alert"></p>
        <button class="btn btn-primary">${r.answer ? '답변 수정' : '답변 등록'}</button>
      </form>
    </li>`)}</ul>` : empty('문의가 없어요', '회원이 남긴 문의가 여기에 보여요.'));
  root.onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    busy(form.querySelector('button'), async () => {
      await post('/api/admin/inquiries', { ...form.dataset, content: form.elements.content.value });
      toast('답변을 저장했어요.');
      await inquiries(root);
    }, (_e, message) => formError(form, message));
  };
}

function settings(root, status) {
  show(root, html`
    <div class="panel"><dl class="rows">
      <div><dt>모드</dt><dd>${status.mode === 'test' ? '테스트' : '운영'}</dd></div>
      <div><dt>데이터 저장소</dt><dd class="code">${status.storeName}</dd></div>
    </dl></div>
    ${status.problems.length
      ? html`<h2>확인할 설정</h2><ul class="problems">${status.problems.map((p) => html`<li>${p}</li>`)}</ul>`
      : html`<p>빠진 설정이 없어요.</p>`}`);
}
