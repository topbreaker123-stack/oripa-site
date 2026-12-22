// 한국 시간 기준 날짜 계산
const KST = 9 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

export const kstDate = (time) => new Date(new Date(time).getTime() + KST).toISOString().slice(0, 10);

// 입고일로부터 n개월 뒤 같은 날 23:59:59(한국 시간). 없는 날짜면 그 달의 마지막 날입니다.
export function addMonthsEnd(time, months) {
  const [y, m, d] = kstDate(time).split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay), 23, 59, 59) - KST).toISOString();
}

export function daysLeft(expiresAt, now = Date.now()) {
  return Math.round((Date.parse(kstDate(expiresAt)) - Date.parse(kstDate(now))) / DAY);
}

export function fullAge(birthDate, now = Date.now()) {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = kstDate(now).split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
