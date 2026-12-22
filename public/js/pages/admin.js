// 관리자: 번호 상태(판매, 개봉), 구글 시트와 이득구간, 주문, 배송, 문의
import site from '/data/site.js';
import { get, post } from '../lib/api.js';
import { gridKeys, legend, numberGrid, paintGrid } from '../lib/board.js';
import { loadProducts } from '../lib/catalog.js';
import { html, show } from '../lib/html.js';
import { badge, busy, dateTime, empty, formError, toast, won } from '../lib/ui.js';

export const title = '관리자';

const TABS = [['numbers', '번호 관리'], ['sheet', '시트·이득구간'], ['orders', '주문'], ['shipping', '배송'], ['inquiries', '문의'], ['status', '설정 상태']];
const CHANNEL = { site: '홈페이지 주문', manual: '관리자 입력' };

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
  return { numbers, sheet, orders, shipping, inquiries, status: settings }[tab](root.querySelector('#tab'), status);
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
  const products = await loadProducts();
  let product = products[0];
  let board;
  const picked = new Set();
  show(root, html`
    <p class="muted">판매한 번호는 판매로, 방송에서 연 번호는 개봉으로 바꿔 주세요. 홈페이지에서 결제한 번호는 자동으로 판매로 바뀌어요. 상세 화면과 방송 현황판에 몇 초 안에 반영돼요.</p>
    <div class="admin-numbers">
      <form class="panel form sticky" novalidate>
        <label ${products.length < 2 ? html`hidden` : ''}>상품<select name="product">${products.map((p) => html`<option value="${p.slug}">${p.name}</option>`)}</select></label>
        <label>번호<input name="numbers" inputmode="text" autocomplete="off" placeholder="예: 3, 10-15"></label>
        <label>개봉 카드 이름(번호 하나일 때)<input name="result" maxlength="80" autocomplete="off"></label>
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
    show(root.querySelector('#board'), numberGrid(board.total, '번호판. 방향키로 이동하고 스페이스로 선택하세요.'));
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
    const list = parseNumbers(f.numbers.value, board.total);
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
    const list = parseNumbers(f.numbers.value, board.total);
    if (!list?.size) return void formError(form, `번호를 1부터 ${board.total} 사이로 적어 주세요. 예: 3, 10-15`);
    const { state } = e.submitter.dataset;
    if (state === 'available' && [...list].some((n) => board.cells[n - 1] !== '-') && !window.confirm(`${[...list].join(', ')}번을 다시 판매 가능한 상태로 되돌릴까요?`)) return;
    busy(e.submitter, async () => {
      board = await post('/api/admin/numbers', {
        slug: product.slug, numbers: [...list], state, result: state === 'opened' ? f.result.value : '',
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
    if (!stopped && next && next.slug === product.slug && next.rev >= board.rev) {
      if (next.total !== board.total) return void load().catch(() => {});
      board = next;
      draw();
    }
  }, 6000);
  return () => { stopped = true; clearInterval(timer); };
}

async function sheet(root) {
  const draw = (d) => {
    const last = d.lastAttempt;
    const state = !d.connected ? '연결 안 됨' : last?.ok ? '성공' : last ? '실패' : '아직 읽지 않음';
    show(root, html`
      <div class="panel">
        <dl class="rows">
          <div><dt>마지막 동기화 성공</dt><dd>${d.syncedAt ? dateTime(d.syncedAt) : '없음'}</dd></div>
          <div><dt>최근 시도</dt><dd>${last ? `${dateTime(last.at)} ` : ''}<strong class="${d.connected && last?.ok ? 'sync-ok' : 'sync-bad'}">${state}</strong></dd></div>
          <div><dt>상품명</dt><dd>${d.name}</dd></div>
          <div><dt>전체 구 수</dt><dd>${d.total}구</dd></div>
          <div><dt>1구 가격</dt><dd>${won(d.price)}</dd></div>
        </dl>
        ${last && !last.ok && d.connected ? html`<p class="alert">${last.message} ${d.usingDefaults ? '지금은 기본값을 쓰고 있어요.' : '지금은 마지막으로 읽은 값을 쓰고 있어요.'}</p>` : ''}
        ${d.connected
          ? html`<p class="actions"><button type="button" class="btn btn-primary" id="sync">지금 동기화</button></p><p class="fine">시트를 고치면 1분쯤 뒤 자동으로 반영돼요.</p>`
          : html`<p class="alert">구글 시트가 연결되지 않아 기본값을 쓰고 있어요. README의 구글 시트 연결 순서를 따라 주세요.</p>`}
      </div>
      <h2 class="sheet-title">이득구간</h2>
      <p class="muted">카드 내부 금액과 1구 가격을 비교한 값이에요. 이 화면은 관리자만 볼 수 있으니 방송 화면에 띄우지 마세요.</p>
      <div class="table-box"><table class="table">
        <thead><tr><th scope="col">번호</th><th scope="col">카드 이름</th><th scope="col" class="num">내부 금액</th><th scope="col" class="num">손익분기</th><th scope="col" class="num">이득 최대 횟수</th><th scope="col" class="num">그때 쓴 총액</th><th scope="col" class="num">차액</th></tr></thead>
        <tbody>${d.cards.map((c) => html`<tr>
          <td data-label="번호">${c.no}</td>
          <td data-label="카드 이름">${c.name}</td>
          ${c.amount === null ? html`<td data-label="내부 금액" class="num">금액 미입력</td><td></td><td></td><td></td><td></td>` : html`
          <td data-label="내부 금액" class="num">${won(c.amount)}</td>
          <td data-label="손익분기" class="num">${c.breakEven.toFixed(2)}회${c.evenAt ? html`<small>${c.evenAt}회째 본전</small>` : ''}</td>
          <td data-label="이득 최대 횟수" class="num"><strong>${c.maxDraws ? `${c.maxDraws}회` : '없음'}</strong></td>
          <td data-label="그때 쓴 총액" class="num">${c.maxDraws ? won(c.spent) : '-'}</td>
          <td data-label="차액" class="num">${c.maxDraws ? won(c.gap) : '-'}</td>`}
        </tr>`)}</tbody></table></div>`);
    root.querySelector('#sync')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const next = await post('/api/admin/sheet');
      draw(next);
      toast(next.lastAttempt.ok ? '시트를 새로 읽었어요.' : '시트를 읽지 못했어요.');
    }));
  };
  draw(await get('/api/admin/sheet'));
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
          <td data-label="번호">${o.numbers.join(', ')}${o.kind === 'shipping' ? html`<small>배송비</small>` : ''}</td>
          <td data-label="금액" class="num">${won(o.amount)}</td>
          <td data-label="상태">${badge(overdue ? 'expired' : o.status)}</td>
          <td data-label="처리">
            ${o.status === 'confirming' ? html`<button type="button" class="btn btn-small" data-act="check" data-uid="${o.uid}" data-id="${o.id}">결과 확인</button>` : ''}
            ${['paid', 'refunding'].includes(o.status) ? html`<button type="button" class="btn btn-small" data-act="refund" data-uid="${o.uid}" data-id="${o.id}" data-sum="${won(o.amount)}" data-kind="${o.kind || ''}">전액 환불</button>` : ''}
          </td></tr>`;
      })}</tbody></table></div>`
    : empty('아직 주문이 없어요', '홈페이지에서 결제한 주문이 여기에 보여요.'));
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { act, uid, id, sum, kind } = b.dataset;
    if (act === 'refund' && !window.confirm(`${sum}을 전액 환불할까요? ${kind === 'shipping' ? '배송 신청이 취소되고 카드는 보관함으로 돌아가요.' : '번호는 다시 판매 상태로 풀려요.'}`)) return;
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
      <p>${badge(s.status)} <span class="muted">${dateTime(s.createdAt)} · 배송비 ${won(s.fee)} 결제${s.remote ? ' (제주·도서)' : ''}</span></p>
      <p><strong>${s.address.name}</strong> ${s.address.phone}</p>
      <p>(${s.address.postcode}) ${s.address.address1} ${s.address.address2}</p>
      ${s.address.memo ? html`<p class="muted">메모: ${s.address.memo}</p>` : ''}
      <ul>${s.items.map((i) => html`<li>${i.productName} ${i.number}번 ${i.cardName || '(카드 이름 없음)'}</li>`)}</ul>
      ${s.status === 'shipped' ? html`<p>${s.carrier} ${s.tracking}</p>` : s.status === 'refunding' ? '' : html`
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

const BLANKS = {
  company: '상호명', ceo: '대표자명', businessNumber: '사업자등록번호', mailOrderNumber: '통신판매업 신고번호', address: '사업장 주소',
  phone: '고객센터 전화번호', email: '고객센터 이메일', hours: '상담 가능 시간', privacyOfficer: '개인정보 보호책임자',
};

function settings(root, status) {
  const blanks = Object.entries(BLANKS).filter(([key]) => /^\[.*\]$/.test(site.business[key]));
  show(root, html`
    <div class="panel"><dl class="rows">
      <div><dt>모드</dt><dd>${status.mode === 'test' ? '테스트' : '운영'}</dd></div>
      <div><dt>데이터 저장소</dt><dd class="code">${status.storeName}</dd></div>
    </dl></div>
    ${blanks.length ? html`<h2>채워야 할 사업자 정보</h2><p class="muted">public/data/site.js 의 business 에 적으면 푸터와 약관에 함께 반영돼요.</p><ul class="problems">${blanks.map(([, label]) => html`<li>${label}</li>`)}</ul>` : ''}
    ${status.problems.length
      ? html`<h2>확인할 설정</h2><ul class="problems">${status.problems.map((p) => html`<li>${p}</li>`)}</ul>`
      : html`<p>빠진 설정이 없어요.</p>`}`);
}
