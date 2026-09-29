/** 表示のための変換。Windows 版の書式と合わせてある。 */

export function yen(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('ja-JP', { maximumFractionDigits: 0 });
}

export function num(v, digits = 2) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('ja-JP', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function pct(v, digits = 1) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return `${n.toFixed(digits)}%`;
}

/** yyyy-MM-dd → yyyy/MM/dd。 */
export function date(v) {
  if (!v) return '';
  return String(v).slice(0, 10).replace(/-/g, '/');
}

export function dateTime(v) {
  if (!v) return '';
  return String(v).slice(0, 16).replace(/-/g, '/');
}

/** YYYYMM → yyyy年M月。 */
export function ym(v) {
  const s = String(v ?? '');
  if (!/^\d{6}$/.test(s)) return s;
  return `${s.slice(0, 4)}年${Number(s.slice(4))}月`;
}

export function bool(v) {
  return v ? '○' : '';
}

/** きょうの日付 (yyyy-MM-dd)。<input type="date"> の初期値に使う。 */
export function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** きょうの年月 (YYYYMM)。 */
export function thisYm() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 月初 (yyyy-MM-01)。 */
export function firstOfMonth(ymValue = thisYm()) {
  const s = String(ymValue);
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-01`;
}
