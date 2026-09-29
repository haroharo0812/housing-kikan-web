/**
 * 一覧の CSV 出力。
 * Excel で開けるように BOM 付き UTF-8 にする (無いと日本語が化ける)。
 */

function escape(v) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * 画面に出ている列のまま書き出す。
 * columns は DataGrid に渡しているものと同じ ({key, header, value?})。
 */
export function downloadCsv(fileName, columns, rows) {
  const header = columns.map((c) => escape(c.header)).join(',');
  const body = rows.map((row) => columns.map((c) => {
    const raw = c.csv ? c.csv(row) : (c.value ? c.value(row) : row[c.key]);
    return escape(typeof raw === 'boolean' ? (raw ? '○' : '') : raw);
  }).join(','));

  const csv = `﻿${[header, ...body].join('\r\n')}\r\n`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
