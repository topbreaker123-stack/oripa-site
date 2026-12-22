// 직접 그린 추상 카드 그림. 도형, 그라데이션, 별 무늬만 사용하며 외부 이미지나 캐릭터는 없습니다.
import { html } from './html.js';

let made = 0;

// 네 갈래 별. (x, y) 중심, r 크기
const star = (x, y, r) => `M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z`;

export const starIcon = html`<svg class="star" viewBox="0 0 20 20" aria-hidden="true"><path d="${star(10, 10, 10)}"/></svg>`;

export const brandMark = html`
  <svg class="mark" viewBox="0 0 34 34" aria-hidden="true">
    <rect x="12" y="5" width="17" height="24" rx="3.5" transform="rotate(12 20 17)" fill="#a9b8ff"/>
    <rect x="6" y="5" width="17" height="24" rx="3.5" transform="rotate(-6 14 17)" fill="#2f49d1"/>
    <path d="${star(14.5, 17, 6)}" transform="rotate(-6 14 17)" fill="#fff"/>
  </svg>`;

// 겹쳐진 카드 세 장. 앞장은 홀로그램 느낌의 은은한 그라데이션, 뒷장은 마름모 무늬입니다.
export function cardArt(total) {
  const id = `art${(made += 1)}`;
  const url = (name) => `url(#${id}-${name})`;
  const back = (turn, x) => html`
    <g transform="translate(${x} 0) rotate(${turn} 200 170)">
      <rect x="112" y="42" width="176" height="248" rx="16" fill="#fff"/>
      <rect x="121" y="51" width="158" height="230" rx="10" fill="${url('back')}"/>
      <rect x="121" y="51" width="158" height="230" rx="10" fill="${url('lattice')}"/>
    </g>`;
  return html`
    <svg class="art" viewBox="0 0 400 330" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-back" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f5ae0"/><stop offset="1" stop-color="#22328f"/></linearGradient>
        <linearGradient id="${id}-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffd3e4"/><stop offset=".24" stop-color="#d9d0ff"/><stop offset=".48" stop-color="#bfe3ff"/>
          <stop offset=".72" stop-color="#c9f4e6"/><stop offset="1" stop-color="#ffe6c4"/>
        </linearGradient>
        <linearGradient id="${id}-shine" x1="0" y1="0" x2="1" y2=".55">
          <stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".46" stop-color="#fff" stop-opacity=".75"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/>
        </linearGradient>
        <pattern id="${id}-lattice" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H22M0 0V22" stroke="#fff" stroke-opacity=".28" stroke-width="1.4"/><circle cx="11" cy="11" r="2" fill="#fff" fill-opacity=".4"/></pattern>
        <filter id="${id}-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#131c52" flood-opacity=".3"/></filter>
      </defs>
      <g class="art-back" filter="${url('shadow')}">${back(17, 58)}</g>
      <g class="art-back" filter="${url('shadow')}">${back(-15, -58)}</g>
      <g class="art-front" filter="${url('shadow')}">
        <rect x="106" y="30" width="188" height="264" rx="18" fill="#fff"/>
        <rect x="116" y="40" width="168" height="244" rx="11" fill="${url('foil')}"/>
        <g fill="#fff" fill-opacity=".36"><path d="M116 120L200 40H232L116 152Z"/><path d="M116 226L284 66V98L116 258Z"/><path d="M160 284L284 166V184L178 284Z"/></g>
        <circle cx="200" cy="148" r="59" fill="#fff" fill-opacity=".55"/>
        <circle cx="200" cy="148" r="59" fill="none" stroke="#2f49d1" stroke-opacity=".35" stroke-width="1.5"/>
        <path d="${star(200, 148, 46)}" fill="#2f49d1"/>
        <g fill="#2f49d1" fill-opacity=".6"><path d="${star(243, 96, 10)}"/><path d="${star(154, 202, 8)}"/><path d="${star(248, 206, 6)}"/></g>
        <rect x="152" y="235" width="96" height="31" rx="15.5" fill="#1c2a78"/>
        <text x="200" y="256" text-anchor="middle" fill="#fff" font-size="16" font-weight="700">1–${total}</text>
        <rect class="art-shine" x="116" y="40" width="168" height="244" rx="11" fill="${url('shine')}"/>
      </g>
    </svg>`;
}
