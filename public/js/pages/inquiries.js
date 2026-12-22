// 1:1 문의: 목록, 작성(/inquiries?new=1), 상세와 답변
import { get, post } from '../lib/api.js';
import { html, show } from '../lib/html.js';
import { badge, busy, dateTime, empty, formError, toast } from '../lib/ui.js';

export const title = '1:1 문의';
export const needsLogin = true;

const CATEGORIES = ['주문·결제', '취소·환불', '보관함·배송', '계정·성인인증', '회원 탈퇴', '기타'];
const state = (row) => badge(row.status === 'open' ? 'inquiry_open' : 'answered');

export default (root, ctx) => (ctx.params.id ? detail(root, ctx) : ctx.query.has('new') ? write(root, ctx) : list(root));

async function list(root) {
  const rows = await get('/api/inquiries');
  show(root, html`
    <div class="title-row"><h1 tabindex="-1">1:1 문의</h1><a class="btn btn-primary" href="/inquiries?new=1">문의 작성</a></div>
    ${rows.length ? html`
      <div class="table-box"><table class="table">
        <thead><tr><th scope="col">분류</th><th scope="col">제목</th><th scope="col">작성 일시</th><th scope="col">상태</th></tr></thead>
        <tbody>${rows.map((r) => html`<tr>
          <td data-label="분류">${r.category}</td>
          <td data-label="제목"><a href="/inquiries/${r.id}">${r.title}</a></td>
          <td data-label="작성 일시">${dateTime(r.createdAt)}</td>
          <td data-label="상태">${state(r)}</td></tr>`)}</tbody>
      </table></div>`
      : empty('아직 문의가 없어요', '궁금한 점을 남기면 답변을 여기에서 볼 수 있어요.')}`);
}

const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve({ name: file.name, data: reader.result.split(',')[1] });
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

function write(root, { navigate }) {
  show(root, html`
    <div class="narrow">
      <h1 tabindex="-1">문의 작성</h1>
      <form class="form panel" novalidate>
        <label>분류<select name="category"><option value="">선택해 주세요</option>${CATEGORIES.map((c) => html`<option>${c}</option>`)}</select></label>
        <label>제목<input name="title" maxlength="80" required></label>
        <label>내용<textarea name="content" rows="8" maxlength="3000" required></textarea></label>
        <label>이미지 첨부(선택)<input name="files" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="file-help"></label>
        <p class="fine" id="file-help">JPG, PNG, WEBP 이미지를 2장까지, 한 장에 1.5MB 이하로 올려 주세요.</p>
        <p class="error" role="alert"></p>
        <button class="btn btn-primary btn-wide">문의 보내기</button>
        <a class="btn btn-wide" href="/inquiries">목록으로</a>
      </form>
    </div>`);
  const form = root.querySelector('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    formError(form, '');
    const files = [...form.elements.files.files];
    if (files.length > 2 || files.some((f) => f.size > 1.5 * 1024 * 1024)) {
      return void formError(form, '이미지는 2장까지, 한 장에 1.5MB 이하로 올려 주세요.');
    }
    busy(form.querySelector('button'), async () => {
      const { category, title: subject, content } = form.elements;
      const { id } = await post('/api/inquiries', {
        category: category.value, title: subject.value, content: content.value, files: await Promise.all(files.map(readFile)),
      });
      toast('문의를 보냈어요.');
      await navigate(`/inquiries/${id}`, { replace: true });
    }, (_e, message) => formError(form, message));
  });
}

async function detail(root, { params }) {
  const row = await get(`/api/inquiries/${params.id}`);
  show(root, html`
    <div class="narrow">
      <p class="muted">${row.category} · ${dateTime(row.createdAt)}</p>
      <h1 tabindex="-1">${row.title}</h1>
      <p>${state(row)}</p>
      <div class="panel prose">${row.content}</div>
      ${row.files.length ? html`<ul class="files">${row.files.map((f) => html`<li><a href="/api/files/${f.id}" target="_blank">${f.name}<span class="sr"> (새 창)</span></a></li>`)}</ul>` : ''}
      <h2>답변</h2>
      ${row.answer
        ? html`<div class="panel prose">${row.answer.content}</div><p class="muted">${dateTime(row.answer.at)}</p>`
        : html`<p class="muted">아직 답변 전이에요. 답변이 등록되면 여기에 보여요.</p>`}
      <p class="actions"><a class="btn" href="/inquiries">목록으로</a></p>
    </div>`);
}
