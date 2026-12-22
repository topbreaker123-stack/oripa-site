// 화면 조각을 만드는 도구. ${ } 안의 값은 자동으로 이스케이프되어 스크립트가 끼어들 수 없습니다.
class Safe {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function fill(value) {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (Array.isArray(value)) return value.map(fill).join('');
  if (value instanceof Safe) return value.value;
  return String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

export function html(parts, ...values) {
  return new Safe(parts.reduce((out, part, i) => out + fill(values[i - 1]) + part));
}

export function show(element, content) {
  element.innerHTML = fill(content);
}

// [대괄호]로 남아 있는 미입력 값을 눈에 띄게 표시합니다.
export function fillable(value) {
  return /^\[.*\]$/.test(value) ? html`<span class="todo">${value}</span>` : value;
}
