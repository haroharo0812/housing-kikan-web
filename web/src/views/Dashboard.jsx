/**
 * ダッシュボード。
 *
 * 「今日やること」の行を押すと、その伝票を扱う画面へ移る。
 * Windows 版でダブルクリックが効かなかった所なので、
 * こちらは 1 クリックでも開けるボタンを併せて置いてある。
 */

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAsync } from '../lib/useAsync.js';
import { date, pct, yen } from '../lib/format.js';
import { pathOfFeature } from '../features.js';
import {
  Banner, Button, Card, CsvButton, DataGrid, Kpi, PageHead, Spacer, Status, Toolbar,
} from '../components/ui.jsx';

const TODO_COLUMNS = [
  { key: 'category', header: '区分', width: 130 },
  { key: 'title', header: '件名' },
  { key: 'detail', header: '内容' },
  {
    key: 'dueDate', header: '期日', width: 100, align: 'center',
    value: (r) => date(r.dueDate),
    tone: (r) => (r.isOverdue ? 'danger' : null),
  },
  {
    key: 'state', header: '状態', width: 90, align: 'center',
    value: (r) => (r.isOverdue ? '期限超過' : '対応待ち'),
    tone: (r) => (r.isOverdue ? 'danger' : 'weak'),
  },
];

export function Dashboard() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(null);

  const { data, loading, error, reload } = useAsync(() => api.get('/api/dashboard'), []);

  // 行を見分けるための鍵を先に付けておく (機能と対象 ID の組で一意になる)
  const todos = useMemo(
    () => (data?.todos ?? []).map((t) => ({ ...t, _key: todoKey(t) })), [data]);
  const selectedTodo = useMemo(
    () => todos.find((t) => t._key === selected) ?? null, [todos, selected]);

  const open = (todo) => {
    if (!todo) return;
    navigate(pathOfFeature(todo.featureCode));
  };

  return (
    <>
      <PageHead
        title="ダッシュボード"
        description="5 事業の状況と、期日が近い・過ぎている仕事をまとめて出します。"
        right={<Button onClick={reload}>再読込</Button>}
      />

      <Status loading={loading} error={error} />

      {data && (
        <>
          <div className="kpi-list">
            {data.kpis.map((k) => (
              <Kpi key={`${k.group}/${k.title}`} group={k.group} title={k.title}
                   value={k.value} note={k.note} alert={k.isAlert} />
            ))}
          </div>

          <div className="dash-columns">
            <Card title="事業別の損益 (請求ベース)">
              <DataGrid
                rowKey="segmentCode"
                columns={[
                  { key: 'segmentName', header: '事業' },
                  { key: 'salesAmount', header: '売上', align: 'right', value: (r) => yen(r.salesAmount) },
                  { key: 'costAmount', header: '原価', align: 'right', value: (r) => yen(r.costAmount) },
                  {
                    key: 'grossProfit', header: '粗利', align: 'right',
                    value: (r) => yen(r.grossProfit),
                    tone: (r) => (r.grossProfit < 0 ? 'danger' : null),
                  },
                  {
                    key: 'grossMargin', header: '粗利率', align: 'right', width: 80,
                    value: (r) => pct(r.grossMargin),
                    tone: (r) => (r.grossProfit < 0 ? 'danger' : null),
                  },
                  {
                    key: 'unpaidAmount', header: '未入金', align: 'right',
                    value: (r) => yen(r.unpaidAmount),
                    tone: (r) => (r.unpaidAmount > 0 ? 'warn' : null),
                  },
                ]}
                rows={data.segmentPl}
                maxHeight={260}
              />
              <p className="field-hint">
                原価は用地取得や開発投資も含むため、引渡し前の事業は粗利が大きく赤字に見えます。
              </p>
            </Card>

            <Card title="月別の請求金額 (税抜・直近12か月)">
              <MonthlySales rows={data.monthlySales} />
            </Card>
          </div>

          <Card title={`今日やること (${todos.length} 件)`}>
            <Toolbar>
              <Button kind="primary" disabled={!selectedTodo} onClick={() => open(selectedTodo)}>
                選択した行を開く
              </Button>
              <span className="field-hint">行をダブルクリックしても開きます。</span>
              <Spacer />
              <CsvButton fileName="今日やること" columns={TODO_COLUMNS} rows={todos} />
            </Toolbar>

            {todos.some((t) => t.isOverdue) && (
              <Banner tone="warn">
                期限を過ぎているものが {todos.filter((t) => t.isOverdue).length} 件あります。
              </Banner>
            )}

            <DataGrid
              columns={TODO_COLUMNS}
              rows={todos}
              rowKey="_key"
              selected={selected}
              onSelect={(key) => setSelected(key)}
              onOpen={open}
              emptyText="対応が必要な仕事はありません。"
            />
          </Card>
        </>
      )}
    </>
  );
}

function todoKey(t) {
  return `${t.featureCode}/${t.targetId}`;
}

/** グラフの代わりに、月ごとの棒で出す。 */
function MonthlySales({ rows }) {
  const months = useMemo(() => {
    const map = new Map();
    for (const r of rows ?? []) {
      const cur = map.get(r.billingMonth) ?? { month: r.billingMonth, total: 0, parts: [] };
      cur.total += r.amount;
      cur.parts.push(r);
      map.set(r.billingMonth, cur);
    }
    return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
  }, [rows]);

  const max = Math.max(1, ...months.map((m) => m.total));

  if (months.length === 0) return <div className="status">請求がありません。</div>;

  return (
    <div>
      {months.map((m) => (
        <div className="bar-row" key={m.month} style={{ marginBottom: 6 }}>
          <span style={{ width: 62, color: 'var(--text-weak)' }}>{m.month}</span>
          <div className="bar"><span style={{ width: `${(100 * m.total) / max}%` }} /></div>
          <span style={{ width: 110, textAlign: 'right' }}>{yen(m.total)}</span>
        </div>
      ))}
      <p className="field-hint" style={{ marginTop: 8 }}>
        内訳は「会計 → 帳票・分析」で事業別に確認できます。
      </p>
    </div>
  );
}
