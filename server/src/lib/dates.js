/**
 * 日付の計算。
 *
 * 画面とデータベースの間では `yyyy-MM-dd` の文字列で持ち回る。
 * Date に変換して計算すると時差で 1 日ずれることがあるため、
 * 日付だけの計算はこの関数を通す。
 */

const pad = (n) => String(n).padStart(2, '0');

/** Date から `yyyy-MM-dd`。 */
export function iso(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 今日。 */
export function today() {
  return iso(new Date());
}

/** `yyyy-MM-dd` を Date に (時差の影響を受けないよう正午で作る)。 */
export function parse(value) {
  if (!value) return null;
  const s = String(value).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

/** 日を足す。 */
export function addDays(value, days) {
  const d = parse(value);
  if (!d) return null;
  d.setDate(d.getDate() + days);
  return iso(d);
}

/** 月を足す。月末を超える場合はその月の末日に寄せる。 */
export function addMonths(value, months) {
  const d = parse(value);
  if (!d) return null;

  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  d.setDate(Math.min(day, daysInMonth(d.getFullYear(), d.getMonth() + 1)));
  return iso(d);
}

/** 年を足す。 */
export function addYears(value, years) {
  return addMonths(value, years * 12);
}

/** その月の日数。 */
export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/** 日数の差 (a - b)。 */
export function diffDays(a, b) {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return 0;
  return Math.round((x.getTime() - y.getTime()) / 86_400_000);
}

/** 経過月数 (b から a まで)。日をまたぐまで繰り上がらない。 */
export function diffMonths(a, b) {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return 0;

  let months = (x.getFullYear() - y.getFullYear()) * 12 + (x.getMonth() - y.getMonth());
  if (x.getDate() < y.getDate()) months--;
  return months;
}

/** その年月の末日。 */
export function endOfMonth(value) {
  const d = parse(value);
  if (!d) return null;
  return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/** 翌月末。請求の支払期日の既定値。 */
export function endOfNextMonth(value) {
  return endOfMonth(addMonths(value, 1));
}

/** その月の指定日。日数が足りない月は末日に寄せる (31 → 2月は28/29)。 */
export function dayInMonth(year, month, day) {
  const last = daysInMonth(year, month);
  const d = day <= 0 ? last : Math.min(day, last);
  return `${year}-${pad(month)}-${pad(d)}`;
}

/** `yyyyMM` を `yyyy年M月` の形に。 */
export function ymLabel(ym) {
  const s = String(ym ?? '');
  if (s.length !== 6) return s;
  return `${s.slice(0, 4)}年${Number(s.slice(4))}月`;
}

/** 日付から `yyyyMM`。 */
export function toYm(value) {
  const d = parse(value);
  if (!d) return '';
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}`;
}

/** `yyyyMM` の 1 日。 */
export function ymFirstDay(ym) {
  const s = String(ym ?? '');
  if (s.length !== 6) return today();
  return `${s.slice(0, 4)}-${s.slice(4)}-01`;
}
