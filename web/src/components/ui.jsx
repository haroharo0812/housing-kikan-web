/**
 * 画面の部品。
 *
 * Windows 版の ListFormBase / EditDialog にあたるもの。
 * 一覧画面はどれも「見出し → 絞り込み → ツールバー → 表」で同じ形にする。
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadCsv } from '../lib/csv.js';

/*================ 見出し・レイアウト ================*/

export function PageHead({ title, description, right }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {description && <p className="page-desc">{description}</p>}
      </div>
      {right && <div className="page-head-right">{right}</div>}
    </div>
  );
}

export function Toolbar({ children }) {
  return <div className="toolbar">{children}</div>;
}

export function Button({ children, onClick, kind = 'normal', disabled = false, title, type = 'button' }) {
  return (
    <button type={type} className={`btn btn-${kind}`} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  );
}

export function Spacer() {
  return <div className="spacer" />;
}

export function Card({ title, children, tone = 'normal' }) {
  return (
    <section className={`card card-${tone}`}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

export function Banner({ tone = 'info', children }) {
  if (!children) return null;
  return <div className={`banner banner-${tone}`}>{children}</div>;
}

/** 読み込み中・エラー・0 件を、どの画面でも同じ見た目で出す。 */
export function Status({ loading, error, empty, emptyText = '該当するデータがありません。' }) {
  if (loading) return <div className="status">読み込んでいます…</div>;
  if (error) return <Banner tone="error">{error.message}{error.detail ? ` (${error.detail})` : ''}</Banner>;
  if (empty) return <div className="status">{emptyText}</div>;
  return null;
}

/*================ 入力 ================*/

export function Field({ label, children, hint, wide = false }) {
  return (
    <label className={`field${wide ? ' field-wide' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function TextInput({ value, onChange, placeholder, type = 'text', disabled, maxLength }) {
  return (
    <input
      className="input"
      type={type}
      value={value ?? ''}
      placeholder={placeholder}
      disabled={disabled}
      maxLength={maxLength}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function NumberInput({ value, onChange, disabled, step = 1, min }) {
  return (
    <input
      className="input input-number"
      type="number"
      value={value ?? ''}
      step={step}
      min={min}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  );
}

export function DateInput({ value, onChange, disabled }) {
  return (
    <input
      className="input"
      type="date"
      value={(value ?? '').slice(0, 10)}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value || null)}
    />
  );
}

export function TextArea({ value, onChange, rows = 3, disabled }) {
  return (
    <textarea
      className="input"
      rows={rows}
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function CheckBox({ checked, onChange, label, disabled }) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={!!checked} disabled={disabled}
             onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/**
 * 選択肢。
 * items は [{value,label}]、または {value,label} を取り出すキーを指定する。
 */
export function Select({ value, onChange, items, valueKey, labelKey, empty = '(指定なし)', disabled, numeric = false }) {
  const list = useMemo(() => (items ?? []).map((x) => (
    valueKey ? { value: x[valueKey], label: x[labelKey] } : x)), [items, valueKey, labelKey]);

  return (
    <select
      className="input"
      disabled={disabled}
      value={value === null || value === undefined ? '' : String(value)}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === '') onChange(null);
        else onChange(numeric ? Number(raw) : raw);
      }}
    >
      {empty !== false && <option value="">{empty}</option>}
      {list.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
    </select>
  );
}

/** コード表 ({CODE:'名前'}) をそのまま選択肢にする。 */
export function CodeSelect({ value, onChange, table, empty = '(すべて)', disabled }) {
  const items = useMemo(
    () => Object.entries(table ?? {}).map(([value2, label]) => ({ value: value2, label })),
    [table]);
  return <Select value={value} onChange={onChange} items={items} empty={empty} disabled={disabled} />;
}

/** 絞り込みの並び。 */
export function Filters({ children, onSearch }) {
  return (
    <form
      className="filters"
      onSubmit={(e) => { e.preventDefault(); onSearch?.(); }}
    >
      {children}
      {onSearch && <Button type="submit" kind="primary">絞り込み</Button>}
    </form>
  );
}

/*================ 表 ================*/

/**
 * 一覧表。
 * columns = [{key, header, value?, align?, width?, tone?}]
 * 行をクリックすると選択、ダブルクリックで onOpen が呼ばれる。
 */
export function DataGrid({
  columns, rows, rowKey, selected, onSelect, onOpen,
  emptyText = '該当するデータがありません。', maxHeight,
}) {
  const keyOf = (row, i) => (rowKey ? row[rowKey] : i);

  return (
    <div className="grid-wrap" style={maxHeight ? { maxHeight } : undefined}>
      <table className="grid">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} style={c.width ? { width: c.width } : undefined}
                  className={c.align ? `align-${c.align}` : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(rows ?? []).length === 0 && (
            <tr><td className="grid-empty" colSpan={columns.length}>{emptyText}</td></tr>
          )}
          {(rows ?? []).map((row, i) => {
            const key = keyOf(row, i);
            return (
              <tr
                key={String(key)}
                className={selected !== undefined && key === selected ? 'selected' : undefined}
                onClick={() => onSelect?.(key, row)}
                onDoubleClick={() => onOpen?.(row)}
              >
                {columns.map((c) => {
                  const raw = c.value ? c.value(row) : row[c.key];
                  const tone = c.tone?.(row);
                  return (
                    <td key={c.key}
                        className={[c.align ? `align-${c.align}` : '', tone ? `tone-${tone}` : ''].filter(Boolean).join(' ') || undefined}>
                      {typeof raw === 'boolean' ? (raw ? '○' : '') : raw}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 一覧の右上に出す「CSV 出力」。表に出ている列のまま書き出す。 */
export function CsvButton({ fileName, columns, rows }) {
  return (
    <Button onClick={() => downloadCsv(fileName, columns, rows ?? [])}
            disabled={!rows || rows.length === 0}>
      CSV 出力
    </Button>
  );
}

/*================ ダイアログ ================*/

export function Modal({ title, children, onClose, footer, width = 720 }) {
  const ref = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="modal" style={{ width }} ref={ref} tabIndex={-1}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="modal-close" onClick={onClose} title="閉じる">×</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/**
 * 登録・編集のダイアログ。
 * 保存中は二重送信できないようにし、失敗したらサーバーの文言をそのまま出す。
 */
export function EditDialog({ title, onClose, onSave, children, width = 720, saveLabel = '保存', readOnly = false }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave();
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      width={width}
      footer={(
        <>
          {error && <span className="modal-error">{error.message}</span>}
          <Spacer />
          <Button onClick={onClose}>閉じる</Button>
          {!readOnly && (
            <Button kind="primary" onClick={save} disabled={saving}>
              {saving ? '保存しています…' : saveLabel}
            </Button>
          )}
        </>
      )}
    >
      <div className="form">{children}</div>
    </Modal>
  );
}

/** はい／いいえの確認。 */
export function ConfirmDialog({ title = '確認', message, onClose, onOk, okLabel = '実行' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  return (
    <Modal
      title={title}
      onClose={onClose}
      width={480}
      footer={(
        <>
          {error && <span className="modal-error">{error.message}</span>}
          <Spacer />
          <Button onClick={onClose}>やめる</Button>
          <Button kind="primary" disabled={busy} onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await onOk();
              onClose();
            } catch (e) {
              setError(e);
            } finally {
              setBusy(false);
            }
          }}>{okLabel}</Button>
        </>
      )}
    >
      <p className="confirm-message">{message}</p>
    </Modal>
  );
}

/*================ そのほか ================*/

/** 見出し付きの数値カード。ダッシュボードと集計画面で使う。 */
export function Kpi({ group, title, value, note, alert }) {
  return (
    <div className={`kpi${alert ? ' kpi-alert' : ''}`}>
      {group && <div className="kpi-group">{group}</div>}
      <div className="kpi-title">{title}</div>
      <div className="kpi-value">{value}</div>
      {note && <div className="kpi-note">{note}</div>}
    </div>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          className={`tab${t.key === active ? ' active' : ''}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** 明細の合計など、表の下に出す小さな要約。 */
export function Summary({ items }) {
  return (
    <div className="summary">
      {items.filter(Boolean).map((it) => (
        <span key={it.label}><b>{it.label}</b> {it.value}</span>
      ))}
    </div>
  );
}
