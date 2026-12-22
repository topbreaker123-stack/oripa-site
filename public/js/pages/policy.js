// 이용약관, 개인정보처리방침, 환불·취소 정책. 본문은 public/data/policies 에 있습니다.
import site from '/data/site.js';
import { fillable, html, show } from '../lib/html.js';

const TITLES = { terms: '이용약관', privacy: '개인정보처리방침', refund: '환불·취소 정책' };
export const title = ({ policy }) => TITLES[policy];

// {{business.company}} 같은 표시를 site.js 의 값으로 바꿉니다.
function withValues(line) {
  return line.split(/(\{\{[\w.]+\}\})/).map((part) => {
    const key = /^\{\{(.+)\}\}$/.exec(part)?.[1];
    return key ? fillable(String(key.split('.').reduce((o, k) => o[k], site))) : part;
  });
}

export default async function policy(root, { params }) {
  const { default: doc } = await import(`/data/policies/${params.policy}.js`);
  show(root, html`
    <article class="policy">
      <h1 tabindex="-1">${TITLES[params.policy]}</h1>
      <p class="muted">시행일: ${fillable(site.policy.effectiveDate)}</p>
      ${doc.draft ? html`<p class="alert alert-info">${doc.draft}</p>` : ''}
      ${doc.sections.map((s) => html`
        <section><h2>${s.title}</h2>${s.body.map((b) => Array.isArray(b)
          ? html`<ul>${b.map((x) => html`<li>${withValues(x)}</li>`)}</ul>`
          : html`<p>${withValues(b)}</p>`)}</section>`)}
    </article>`);
}
