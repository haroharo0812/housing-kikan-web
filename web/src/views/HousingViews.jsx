/**
 * ① 戸建住宅販売事業の画面。
 *
 * 用地仕入 → 分譲地 → 区画 → 見込客 → 売買契約 → 工事 → 実行予算 → 発注 → 引渡し
 * の順に並べてある。Windows 版の HousingForms.cs と同じ機能。
 */

import { useState } from 'react';
import { api } from '../api/client.js';
import { useSession } from '../api/session.jsx';
import { useAsync } from '../lib/useAsync.js';
import { date, num, pct, today, yen } from '../lib/format.js';
import {
  Banner, Button, Card, CheckBox, CodeSelect, ConfirmDialog, CsvButton, DataGrid, DateInput,
  EditDialog, Field, Filters, Modal, NumberInput, PageHead, Select, Spacer, Status, Summary,
  Tabs, TextArea, TextInput, Toolbar,
} from '../components/ui.jsx';

/** コード表を使うための小さな入口。マスタ読み込み前でも落ちないようにする。 */
function useCodes() {
  const { master } = useSession();
  return master?.codes ?? {};
}

/*========================================================================
 * 用地仕入
 *======================================================================*/

const LAND_COLUMNS = [
  { key: 'landNo', header: '用地番号', width: 130 },
  { key: 'landName', header: '用地名' },
  { key: 'subdivisionName', header: '分譲地', width: 160 },
  { key: 'address', header: '所在地' },
  { key: 'landArea', header: '面積(㎡)', align: 'right', width: 90, value: (r) => num(r.landArea, 1) },
  { key: 'totalCost', header: '取得原価', align: 'right', width: 130, value: (r) => yen(r.totalCost) },
  { key: 'pricePerTsubo', header: '坪単価', align: 'right', width: 110, value: (r) => yen(r.pricePerTsubo) },
  { key: 'sellerName', header: '売主', width: 180 },
  { key: 'contractDate', header: '契約日', width: 100, value: (r) => date(r.contractDate) },
  { key: 'settlementDate', header: '決済日', width: 100, value: (r) => date(r.settlementDate) },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function LandView() {
  const session = useSession();
  const codes = useCodes();
  const [status, setStatus] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [allocating, setAllocating] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/housing/lands', { status }), [status]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.landId === selected) ?? null;
  const canEdit = session.canEdit('LAND');

  return (
    <>
      <PageHead title="用地仕入"
                description="仕入れた用地と取得原価を管理します。原価は区画へ面積按分で配賦できます。" />

      <Filters onSearch={list.reload}>
        <Field label="状態"><CodeSelect table={codes.landStatuses} value={status} onChange={setStatus} /></Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current} onClick={() => setAllocating(true)}>
          取得原価を区画へ配賦
        </Button>
        <Spacer />
        <CsvButton fileName="用地仕入" columns={LAND_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={LAND_COLUMNS} rows={rows} rowKey="landId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '取得原価計', value: `${yen(rows.reduce((s, r) => s + r.totalCost, 0))} 円` },
      ]} />

      {editing && (
        <LandDialog land={editing} readOnly={!canEdit}
                    onClose={() => setEditing(null)} onSaved={list.reload} />
      )}

      {allocating && current && (
        <ConfirmDialog
          title="取得原価の配賦"
          message={`「${current.landName}」の取得原価 ${yen(current.totalCost)} 円を、\n紐づく区画へ土地面積の割合で配賦します。\n\n各区画の土地原価は上書きされます。よろしいですか。`}
          okLabel="配賦する"
          onClose={() => setAllocating(false)}
          onOk={async () => {
            const r = await api.post(`/api/housing/lands/${current.landId}/allocate`);
            setMessage(`${r.allocated} 区画へ配賦しました。`);
            list.reload();
          }}
        />
      )}
    </>
  );
}

function LandDialog({ land, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    contractDate: today(), status: 'NEGOTIATE', landPrice: 0, brokerFee: 0, otherCost: 0, ...land,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const total = Number(f.landPrice ?? 0) + Number(f.brokerFee ?? 0) + Number(f.otherCost ?? 0);

  return (
    <EditDialog title={f.landId ? `用地 ${f.landNo}` : '用地の新規登録'}
                onClose={onClose} readOnly={readOnly} width={780}
                onSave={async () => { await api.post('/api/housing/lands', f); onSaved(); }}>
      <Field label="用地名" wide><TextInput value={f.landName} onChange={set('landName')} disabled={readOnly} /></Field>
      <Field label="所在地" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>

      <Field label="分譲地">
        <Select items={master?.subdivisions} value={f.subdivisionId} onChange={set('subdivisionId')}
                numeric empty="(未定)" disabled={readOnly} />
      </Field>
      <Field label="売主">
        <Select items={master?.partners ?? []} valueKey="partnerId" labelKey="partnerName"
                value={f.sellerPartnerId} onChange={set('sellerPartnerId')} numeric disabled={readOnly} />
      </Field>
      <Field label="面積 (㎡)"><NumberInput value={f.landArea} onChange={set('landArea')} step={0.01} disabled={readOnly} /></Field>

      <Field label="契約日"><DateInput value={f.contractDate} onChange={set('contractDate')} disabled={readOnly} /></Field>
      <Field label="決済日"><DateInput value={f.settlementDate} onChange={set('settlementDate')} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.landStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>

      <div className="form-section">取得原価</div>
      <Field label="土地代金"><NumberInput value={f.landPrice} onChange={set('landPrice')} disabled={readOnly} /></Field>
      <Field label="仲介手数料"><NumberInput value={f.brokerFee} onChange={set('brokerFee')} disabled={readOnly} /></Field>
      <Field label="その他費用" hint="造成・登記・測量など">
        <NumberInput value={f.otherCost} onChange={set('otherCost')} disabled={readOnly} />
      </Field>
      <Field label="取得原価 合計">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(total)}</div>
      </Field>

      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 分譲地
 *======================================================================*/

const SUBDIVISION_COLUMNS = [
  { key: 'subdivisionCode', header: 'コード', width: 90 },
  { key: 'subdivisionName', header: '分譲地名' },
  { key: 'prefecture', header: '都道府県', width: 90 },
  { key: 'address', header: '所在地' },
  { key: 'totalLots', header: '総区画', align: 'right', width: 70 },
  { key: 'lotCount', header: '登録区画', align: 'right', width: 80 },
  { key: 'soldCount', header: '成約', align: 'right', width: 70 },
  { key: 'totalListPrice', header: '販売価格計', align: 'right', width: 130, value: (r) => yen(r.totalListPrice) },
  { key: 'salesStartDate', header: '販売開始', width: 100, value: (r) => date(r.salesStartDate) },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function SubdivisionView() {
  const session = useSession();
  const codes = useCodes();
  const [status, setStatus] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);

  const list = useAsync(() => api.get('/api/housing/subdivisions', { status }), [status]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.subdivisionId === selected) ?? null;
  const canEdit = session.canEdit('SUBDIVISION');

  return (
    <>
      <PageHead title="分譲地" description="分譲地ごとの区画数と販売状況を見ます。" />

      <Filters onSearch={list.reload}>
        <Field label="状態"><CodeSelect table={codes.subdivisionStatuses} value={status} onChange={setStatus} /></Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Spacer />
        <CsvButton fileName="分譲地" columns={SUBDIVISION_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={SUBDIVISION_COLUMNS} rows={rows} rowKey="subdivisionId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      {editing && (
        <SubdivisionDialog subdivision={editing} readOnly={!canEdit}
                           onClose={() => setEditing(null)} onSaved={list.reload} />
      )}
    </>
  );
}

function SubdivisionDialog({ subdivision, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({ status: 'PLAN', totalLots: 0, ...subdivision });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.subdivisionId ? `分譲地 ${f.subdivisionCode}` : '分譲地の新規登録'}
                onClose={onClose} readOnly={readOnly}
                onSave={async () => { await api.post('/api/housing/subdivisions', f); onSaved(); }}>
      <Field label="コード"><TextInput value={f.subdivisionCode} onChange={set('subdivisionCode')} disabled={readOnly} maxLength={20} /></Field>
      <Field label="分譲地名" wide><TextInput value={f.subdivisionName} onChange={set('subdivisionName')} disabled={readOnly} /></Field>
      <Field label="都道府県"><TextInput value={f.prefecture} onChange={set('prefecture')} disabled={readOnly} /></Field>
      <Field label="所在地" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>
      <Field label="総区画数"><NumberInput value={f.totalLots} onChange={set('totalLots')} disabled={readOnly} /></Field>
      <Field label="販売開始日"><DateInput value={f.salesStartDate} onChange={set('salesStartDate')} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.subdivisionStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
      <Field label="担当部門">
        <Select items={master?.departments} valueKey="departmentId" labelKey="departmentName"
                value={f.departmentId} onChange={set('departmentId')} numeric disabled={readOnly} />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 区画 (住宅物件)
 *======================================================================*/

const LOT_COLUMNS = [
  { key: 'lotNo', header: '区画番号', width: 130 },
  { key: 'lotName', header: '物件名' },
  { key: 'subdivisionName', header: '分譲地', width: 160 },
  { key: 'saleTypeName', header: '種別', width: 70, align: 'center' },
  { key: 'address', header: '所在地' },
  { key: 'landArea', header: '土地(㎡)', align: 'right', width: 85, value: (r) => num(r.landArea, 1) },
  { key: 'buildingArea', header: '建物(㎡)', align: 'right', width: 85, value: (r) => num(r.buildingArea, 1) },
  { key: 'floorPlan', header: '間取', width: 70 },
  { key: 'listPrice', header: '販売価格', align: 'right', width: 120, value: (r) => yen(r.listPrice) },
  { key: 'landCost', header: '土地原価', align: 'right', width: 120, value: (r) => yen(r.landCost) },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'salesUserName', header: '営業担当', width: 100 },
];

const PROFIT_COLUMNS = [
  { key: 'lotNo', header: '区画番号', width: 130 },
  { key: 'lotName', header: '物件名' },
  { key: 'subdivisionName', header: '分譲地', width: 160 },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'contractNo', header: '契約番号', width: 130 },
  { key: 'listPrice', header: '販売価格', align: 'right', width: 120, value: (r) => yen(r.listPrice) },
  { key: 'contractAmount', header: '契約金額', align: 'right', width: 120, value: (r) => yen(r.contractAmount) },
  { key: 'landCost', header: '土地原価', align: 'right', width: 120, value: (r) => yen(r.landCost) },
  { key: 'actualCost', header: '工事原価', align: 'right', width: 120, value: (r) => yen(r.actualCost) },
  { key: 'totalCost', header: '原価計', align: 'right', width: 120, value: (r) => yen(r.totalCost) },
  {
    key: 'grossProfit', header: '粗利', align: 'right', width: 120,
    value: (r) => yen(r.grossProfit), tone: (r) => (r.grossProfit < 0 ? 'danger' : null),
  },
  {
    key: 'profitRate', header: '粗利率', align: 'right', width: 80,
    value: (r) => pct(r.profitRate), tone: (r) => (r.grossProfit < 0 ? 'danger' : null),
  },
];

export function LotView() {
  const session = useSession();
  const { master } = useSession();
  const codes = useCodes();
  const [tab, setTab] = useState('list');
  const [filter, setFilter] = useState({ subdivisionId: null, status: null, saleType: null, keyword: '' });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);

  const list = useAsync(() => api.get('/api/housing/lots', applied), [applied]);
  const profits = useAsync(() => api.get('/api/housing/lots/profit', { subdivisionId: applied.subdivisionId }),
    [applied.subdivisionId]);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.lotId === selected) ?? null;
  const canEdit = session.canEdit('LOT');

  const subdivisions = master?.subdivisions ?? [];

  return (
    <>
      <PageHead title="住宅物件 (区画)"
                description="分譲区画と注文住宅を 1 つの台帳で管理します。採算は「区画別採算」で見ます。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'list', label: '区画一覧' },
        { key: 'profit', label: '区画別採算' },
      ]} />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="分譲地">
          <Select items={subdivisions} valueKey="subdivisionId" labelKey="subdivisionName"
                  value={filter.subdivisionId} onChange={(v) => setFilter({ ...filter, subdivisionId: v })} numeric />
        </Field>
        {tab === 'list' && (
          <>
            <Field label="状態">
              <CodeSelect table={codes.lotStatuses} value={filter.status}
                          onChange={(v) => setFilter({ ...filter, status: v })} />
            </Field>
            <Field label="販売種別">
              <CodeSelect table={codes.saleTypes} value={filter.saleType}
                          onChange={(v) => setFilter({ ...filter, saleType: v })} />
            </Field>
            <Field label="キーワード">
              <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })}
                         placeholder="物件名・所在地" />
            </Field>
          </>
        )}
      </Filters>

      {tab === 'list' ? (
        <>
          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
            <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
            <Spacer />
            <CsvButton fileName="住宅物件" columns={LOT_COLUMNS} rows={rows} />
          </Toolbar>

          <Status loading={list.loading} error={list.error} />

          <DataGrid columns={LOT_COLUMNS} rows={rows} rowKey="lotId"
                    selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

          <Summary items={[
            { label: '区画数', value: `${rows.length} 件` },
            { label: '販売価格計', value: `${yen(rows.reduce((s, r) => s + r.listPrice, 0))} 円` },
            { label: '販売中', value: `${rows.filter((r) => r.status === 'SELLING').length} 件` },
          ]} />
        </>
      ) : (
        <>
          <Toolbar>
            <Spacer />
            <CsvButton fileName="区画別採算" columns={PROFIT_COLUMNS} rows={profits.data ?? []} />
          </Toolbar>
          <Status loading={profits.loading} error={profits.error} />
          <DataGrid columns={PROFIT_COLUMNS} rows={profits.data ?? []} rowKey="lotId" />
          <Summary items={[
            { label: '粗利計', value: `${yen((profits.data ?? []).reduce((s, r) => s + r.grossProfit, 0))} 円` },
          ]} />
        </>
      )}

      {editing && (
        <LotDialog lot={editing} readOnly={!canEdit}
                   onClose={() => setEditing(null)} onSaved={list.reload} />
      )}
    </>
  );
}

function LotDialog({ lot, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({ saleType: 'BUILT', status: 'PLAN', listPrice: 0, buildingBudget: 0, ...lot });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const plans = (master?.items ?? []).filter((i) => i.itemCategory === 'HOUSE');
  const salesUsers = master?.users ?? [];

  return (
    <EditDialog title={f.lotId ? `区画 ${f.lotNo}` : '区画の新規登録'}
                onClose={onClose} readOnly={readOnly} width={800}
                onSave={async () => { await api.post('/api/housing/lots', f); onSaved(); }}>
      <Field label="物件名" wide><TextInput value={f.lotName} onChange={set('lotName')} disabled={readOnly} /></Field>
      <Field label="分譲地">
        <Select items={master?.subdivisions} valueKey="subdivisionId" labelKey="subdivisionName"
                value={f.subdivisionId} onChange={set('subdivisionId')} numeric empty="(注文住宅など)" disabled={readOnly} />
      </Field>
      <Field label="販売種別"><CodeSelect table={codes.saleTypes} value={f.saleType} onChange={set('saleType')} empty={false} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.lotStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
      <Field label="所在地" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>

      <div className="form-section">面積・仕様</div>
      <Field label="土地面積 (㎡)"><NumberInput value={f.landArea} onChange={set('landArea')} step={0.01} disabled={readOnly} /></Field>
      <Field label="建物面積 (㎡)"><NumberInput value={f.buildingArea} onChange={set('buildingArea')} step={0.01} disabled={readOnly} /></Field>
      <Field label="間取"><TextInput value={f.floorPlan} onChange={set('floorPlan')} disabled={readOnly} /></Field>
      <Field label="住宅プラン">
        <Select items={plans} valueKey="itemId" labelKey="itemName" value={f.planItemId}
                onChange={set('planItemId')} numeric disabled={readOnly} />
      </Field>

      <div className="form-section">価格・原価</div>
      <Field label="販売価格"><NumberInput value={f.listPrice} onChange={set('listPrice')} disabled={readOnly} /></Field>
      <Field label="土地原価" hint="用地仕入からの配賦で上書きされます。">
        <NumberInput value={f.landCost} onChange={set('landCost')} disabled={readOnly} />
      </Field>
      <Field label="建物予算"><NumberInput value={f.buildingBudget} onChange={set('buildingBudget')} disabled={readOnly} /></Field>
      <Field label="完成予定日"><DateInput value={f.completionDate} onChange={set('completionDate')} disabled={readOnly} /></Field>
      <Field label="営業担当">
        <Select items={salesUsers} valueKey="userId" labelKey="userName" value={f.salesUserId}
                onChange={set('salesUserId')} numeric disabled={readOnly} />
      </Field>

      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 見込客・商談
 *======================================================================*/

const LEAD_COLUMNS = [
  { key: 'leadNo', header: '見込客番号', width: 120 },
  { key: 'leadName', header: '氏名', width: 140 },
  { key: 'tel', header: '電話', width: 130 },
  { key: 'sourceTypeName', header: '反響元', width: 120 },
  { key: 'inquiryDate', header: '初回問合せ', width: 100, value: (r) => date(r.inquiryDate) },
  { key: 'desiredArea', header: '希望エリア', width: 130 },
  { key: 'budgetAmount', header: '予算', align: 'right', width: 110, value: (r) => yen(r.budgetAmount) },
  { key: 'rank', header: 'ランク', width: 60, align: 'center' },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'visitCount', header: '接触', align: 'right', width: 60 },
  { key: 'lastVisitDate', header: '最終接触', width: 100, value: (r) => date(r.lastVisitDate) },
  { key: 'salesUserName', header: '営業担当', width: 100 },
];

const VISIT_COLUMNS = [
  { key: 'visitDate', header: '日付', width: 100, value: (r) => date(r.visitDate) },
  { key: 'leadName', header: '見込客', width: 140 },
  { key: 'visitTypeName', header: '種別', width: 90 },
  { key: 'lotName', header: '対象物件', width: 200 },
  { key: 'content', header: '内容' },
  { key: 'nextAction', header: '次アクション', width: 140 },
  { key: 'nextActionDate', header: '予定日', width: 100, value: (r) => date(r.nextActionDate) },
  { key: 'staffUserName', header: '担当', width: 100 },
];

const CONVERSION_COLUMNS = [
  { key: 'sourceTypeName', header: '反響元' },
  { key: 'total', header: '件数', align: 'right', width: 90 },
  { key: 'contracted', header: '成約', align: 'right', width: 90 },
  { key: 'rate', header: '成約率', align: 'right', width: 90, value: (r) => pct(r.rate) },
];

export function LeadView() {
  const session = useSession();
  const { master } = useSession();
  const codes = useCodes();
  const [tab, setTab] = useState('leads');
  const [filter, setFilter] = useState({ status: null, salesUserId: null, keyword: '' });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [visiting, setVisiting] = useState(null);

  const leads = useAsync(() => api.get('/api/housing/leads', applied), [applied]);
  const visits = useAsync(() => api.get('/api/housing/visits'), []);
  const conversion = useAsync(() => api.get('/api/housing/leads/conversion'), []);

  const rows = leads.data ?? [];
  const current = rows.find((r) => r.leadId === selected) ?? null;
  const canEdit = session.canEdit('LEAD');

  return (
    <>
      <PageHead title="見込客・商談"
                description="反響から成約までを追います。接触記録を残すと、反響元ごとの成約率が出ます。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'leads', label: '見込客' },
        { key: 'visits', label: '接触記録' },
        { key: 'conversion', label: '反響元別 成約率' },
      ]} />

      {tab === 'leads' && (
        <>
          <Filters onSearch={() => setApplied({ ...filter })}>
            <Field label="状態"><CodeSelect table={codes.leadStatuses} value={filter.status}
                                            onChange={(v) => setFilter({ ...filter, status: v })} /></Field>
            <Field label="営業担当">
              <Select items={master?.users} valueKey="userId" labelKey="userName" value={filter.salesUserId}
                      onChange={(v) => setFilter({ ...filter, salesUserId: v })} numeric />
            </Field>
            <Field label="キーワード">
              <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })}
                         placeholder="氏名・電話" />
            </Field>
          </Filters>

          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
            <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
            <Button disabled={!canEdit || !current} onClick={() => setVisiting({ leadId: current.leadId })}>
              接触記録を追加
            </Button>
            <Spacer />
            <CsvButton fileName="見込客" columns={LEAD_COLUMNS} rows={rows} />
          </Toolbar>

          <Status loading={leads.loading} error={leads.error} />

          <DataGrid columns={LEAD_COLUMNS} rows={rows} rowKey="leadId"
                    selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />
        </>
      )}

      {tab === 'visits' && (
        <>
          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setVisiting({})}>接触記録を追加</Button>
            <Spacer />
            <CsvButton fileName="接触記録" columns={VISIT_COLUMNS} rows={visits.data ?? []} />
          </Toolbar>
          <Status loading={visits.loading} error={visits.error} />
          <DataGrid columns={VISIT_COLUMNS} rows={visits.data ?? []} rowKey="visitId"
                    onOpen={(r) => setVisiting(r)} />
        </>
      )}

      {tab === 'conversion' && (
        <>
          <Status loading={conversion.loading} error={conversion.error} />
          <DataGrid columns={CONVERSION_COLUMNS} rows={conversion.data ?? []} rowKey="sourceType" />
          <p className="field-hint">成約率 = 成約した見込客 ÷ その反響元の見込客。反響元ごとの費用対効果の目安に使います。</p>
        </>
      )}

      {editing && <LeadDialog lead={editing} readOnly={!canEdit}
                              onClose={() => setEditing(null)} onSaved={() => { leads.reload(); conversion.reload(); }} />}

      {visiting && <VisitDialog visit={visiting} leads={rows} readOnly={!canEdit}
                                onClose={() => setVisiting(null)}
                                onSaved={() => { visits.reload(); leads.reload(); }} />}
    </>
  );
}

function LeadDialog({ lead, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    inquiryDate: today(), status: 'OPEN', sourceType: 'WEB', rank: 'B', ...lead,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.leadId ? `見込客 ${f.leadNo}` : '見込客の新規登録'}
                onClose={onClose} readOnly={readOnly} width={780}
                onSave={async () => { await api.post('/api/housing/leads', f); onSaved(); }}>
      <Field label="氏名"><TextInput value={f.leadName} onChange={set('leadName')} disabled={readOnly} /></Field>
      <Field label="フリガナ"><TextInput value={f.leadKana} onChange={set('leadKana')} disabled={readOnly} /></Field>
      <Field label="電話"><TextInput value={f.tel} onChange={set('tel')} disabled={readOnly} /></Field>
      <Field label="メール"><TextInput value={f.email} onChange={set('email')} disabled={readOnly} /></Field>
      <Field label="住所" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>

      <div className="form-section">商談</div>
      <Field label="反響元"><CodeSelect table={codes.leadSources} value={f.sourceType} onChange={set('sourceType')} empty={false} disabled={readOnly} /></Field>
      <Field label="初回問合せ日"><DateInput value={f.inquiryDate} onChange={set('inquiryDate')} disabled={readOnly} /></Field>
      <Field label="希望エリア"><TextInput value={f.desiredArea} onChange={set('desiredArea')} disabled={readOnly} /></Field>
      <Field label="予算"><NumberInput value={f.budgetAmount} onChange={set('budgetAmount')} disabled={readOnly} /></Field>
      <Field label="家族人数"><NumberInput value={f.familySize} onChange={set('familySize')} disabled={readOnly} /></Field>
      <Field label="ランク" hint="A=今期成約見込 / B=検討中 / C=情報収集">
        <Select items={[{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }, { value: 'C', label: 'C' }]}
                value={f.rank} onChange={set('rank')} empty={false} disabled={readOnly} />
      </Field>
      <Field label="状態"><CodeSelect table={codes.leadStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
      <Field label="営業担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.salesUserId}
                onChange={set('salesUserId')} numeric disabled={readOnly} />
      </Field>
      {f.status === 'LOST' && (
        <Field label="失注理由" wide><TextInput value={f.lostReason} onChange={set('lostReason')} disabled={readOnly} /></Field>
      )}
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function VisitDialog({ visit, leads, onClose, onSaved, readOnly }) {
  const { master, user } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    visitDate: today(), visitType: 'VISIT', staffUserId: user.userId, ...visit,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.visitId ? '接触記録' : '接触記録の追加'} onClose={onClose} readOnly={readOnly}
                onSave={async () => { await api.post('/api/housing/visits', f); onSaved(); }}>
      <Field label="見込客">
        <Select items={leads} valueKey="leadId" labelKey="leadName" value={f.leadId}
                onChange={set('leadId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="日付"><DateInput value={f.visitDate} onChange={set('visitDate')} disabled={readOnly} /></Field>
      <Field label="種別"><CodeSelect table={codes.visitTypes} value={f.visitType} onChange={set('visitType')} empty={false} disabled={readOnly} /></Field>
      <Field label="担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.staffUserId}
                onChange={set('staffUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="内容" wide><TextArea value={f.content} onChange={set('content')} disabled={readOnly} /></Field>
      <Field label="次アクション"><TextInput value={f.nextAction} onChange={set('nextAction')} disabled={readOnly} /></Field>
      <Field label="次アクション予定日"><DateInput value={f.nextActionDate} onChange={set('nextActionDate')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 売買契約
 *======================================================================*/

const CONTRACT_COLUMNS = [
  { key: 'contractNo', header: '契約番号', width: 130 },
  { key: 'contractDate', header: '契約日', width: 100, value: (r) => date(r.contractDate) },
  { key: 'partnerName', header: '契約者', width: 140 },
  { key: 'lotName', header: '物件' },
  { key: 'contractTypeName', header: '種類', width: 90 },
  { key: 'landPrice', header: '土地', align: 'right', width: 110, value: (r) => yen(r.landPrice) },
  { key: 'buildingPrice', header: '建物', align: 'right', width: 110, value: (r) => yen(r.buildingPrice) },
  { key: 'taxAmount', header: '消費税', align: 'right', width: 100, value: (r) => yen(r.taxAmount) },
  { key: 'totalAmount', header: '契約金額', align: 'right', width: 130, value: (r) => yen(r.totalAmount) },
  { key: 'plannedHandover', header: '引渡予定', width: 100, value: (r) => date(r.plannedHandover) },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'salesUserName', header: '営業担当', width: 100 },
];

export function SalesContractView() {
  const session = useSession();
  const { master } = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ status: null, salesUserId: null, keyword: '', from: null, to: null });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [canceling, setCanceling] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/housing/contracts', applied), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.contractId === selected) ?? null;
  const canEdit = session.canEdit('SALES_CONTRACT');

  const open = async (row) => setDetail(await api.get(`/api/housing/contracts/${row.contractId}`));

  const submit = async () => {
    const r = await api.post(`/api/housing/contracts/${current.contractId}/submit`);
    setMessage(r.routed
      ? `${current.contractNo} を申請しました。承認者の処理をお待ちください。`
      : `${current.contractNo} は承認ルートが無いため、そのまま承認済になりました。`);
    list.reload();
  };

  return (
    <>
      <PageHead title="売買契約"
                description="土地は非課税、建物とオプションに消費税がかかります。承認されると入金予定を作れます。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="状態"><CodeSelect table={codes.contractStatuses} value={filter.status}
                                        onChange={(v) => setFilter({ ...filter, status: v })} /></Field>
        <Field label="営業担当">
          <Select items={master?.users} valueKey="userId" labelKey="userName" value={filter.salesUserId}
                  onChange={(v) => setFilter({ ...filter, salesUserId: v })} numeric />
        </Field>
        <Field label="契約日 (から)"><DateInput value={filter.from} onChange={(v) => setFilter({ ...filter, from: v })} /></Field>
        <Field label="契約日 (まで)"><DateInput value={filter.to} onChange={(v) => setFilter({ ...filter, to: v })} /></Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="契約者・物件" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!current} onClick={() => open(current)}>入金予定を見る</Button>
        <Button disabled={!canEdit || !current || (current.status !== 'DRAFT' && current.status !== 'PENDING')}
                onClick={submit}>申請する</Button>
        <Button kind="danger" disabled={!canEdit || !current || current.status === 'CANCELED'}
                onClick={() => setCanceling(true)}>解約する</Button>
        <Spacer />
        <CsvButton fileName="売買契約" columns={CONTRACT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={CONTRACT_COLUMNS} rows={rows} rowKey="contractId"
                selected={selected} onSelect={setSelected} onOpen={open} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '契約金額計', value: `${yen(rows.reduce((s, r) => s + r.totalAmount, 0))} 円` },
      ]} />

      {editing && <ContractDialog contract={editing} readOnly={!canEdit}
                                  onClose={() => setEditing(null)} onSaved={list.reload} />}

      {detail && <ScheduleDialog contract={detail} canEdit={canEdit}
                                 onClose={() => setDetail(null)}
                                 onChanged={async () => {
                                   setDetail(await api.get(`/api/housing/contracts/${detail.contractId}`));
                                   list.reload();
                                 }} />}

      {canceling && current && (
        <CancelDialog contract={current} onClose={() => setCanceling(false)}
                      onDone={() => { setMessage(`${current.contractNo} を解約しました。`); list.reload(); }} />
      )}
    </>
  );
}

function ContractDialog({ contract, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    contractDate: today(), contractType: 'SALE', status: 'DRAFT',
    landPrice: 0, buildingPrice: 0, optionPrice: 0, depositAmount: 0, loanAmount: 0, ...contract,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const lots = useAsync(() => api.get('/api/housing/lots'), []);
  const partners = (master?.partners ?? []).filter((p) => p.partnerType === 'CUSTOMER');
  const banks = (master?.partners ?? []).filter((p) => p.partnerType === 'BANK');

  // 土地は非課税、建物とオプションにだけ 10% がかかる
  const taxable = Number(f.buildingPrice ?? 0) + Number(f.optionPrice ?? 0);
  const taxAmount = Math.floor(taxable * 0.1);
  const totalAmount = Number(f.landPrice ?? 0) + taxable + taxAmount;
  const ownFunds = totalAmount - Number(f.loanAmount ?? 0);

  return (
    <EditDialog title={f.contractId ? `売買契約 ${f.contractNo}` : '売買契約の新規登録'}
                onClose={onClose} readOnly={readOnly} width={860}
                onSave={async () => { await api.post('/api/housing/contracts', f); onSaved(); }}>
      <Field label="契約日"><DateInput value={f.contractDate} onChange={set('contractDate')} disabled={readOnly} /></Field>
      <Field label="契約種類"><CodeSelect table={codes.contractTypes} value={f.contractType} onChange={set('contractType')} empty={false} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.contractStatuses} value={f.status} onChange={set('status')} empty={false} disabled /></Field>

      <Field label="物件 (区画)" wide>
        <Select items={lots.data ?? []} valueKey="lotId" labelKey="lotName" value={f.lotId}
                onChange={set('lotId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="契約者">
        <Select items={partners} valueKey="partnerId" labelKey="partnerName" value={f.partnerId}
                onChange={set('partnerId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="営業担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.salesUserId}
                onChange={set('salesUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="引渡予定日"><DateInput value={f.plannedHandover} onChange={set('plannedHandover')} disabled={readOnly} /></Field>

      <div className="form-section">契約金額 (土地は非課税、建物・オプションに 10%)</div>
      <Field label="土地価格"><NumberInput value={f.landPrice} onChange={set('landPrice')} disabled={readOnly} /></Field>
      <Field label="建物価格"><NumberInput value={f.buildingPrice} onChange={set('buildingPrice')} disabled={readOnly} /></Field>
      <Field label="オプション"><NumberInput value={f.optionPrice} onChange={set('optionPrice')} disabled={readOnly} /></Field>
      <Field label="消費税">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(taxAmount)}</div>
      </Field>
      <Field label="契約金額 合計">
        <div className="input input-number" style={{ background: '#f7f9fc', fontWeight: 600 }}>{yen(totalAmount)}</div>
      </Field>

      <div className="form-section">資金計画</div>
      <Field label="手付金"><NumberInput value={f.depositAmount} onChange={set('depositAmount')} disabled={readOnly} /></Field>
      <Field label="借入金額"><NumberInput value={f.loanAmount} onChange={set('loanAmount')} disabled={readOnly} /></Field>
      <Field label="自己資金">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(ownFunds)}</div>
      </Field>
      <Field label="融資銀行">
        <Select items={banks} valueKey="partnerId" labelKey="partnerName" value={f.loanBankId}
                onChange={set('loanBankId')} numeric disabled={readOnly} />
      </Field>
      <Field label="融資の承認">
        <CheckBox checked={f.loanApproved} onChange={set('loanApproved')} label="本審査 承認済" disabled={readOnly} />
      </Field>

      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

const SCHEDULE_COLUMNS = [
  { key: 'seqNo', header: '#', width: 40, align: 'center' },
  { key: 'paymentTypeName', header: '区分', width: 90 },
  { key: 'plannedDate', header: '予定日', width: 100, value: (r) => date(r.plannedDate) },
  { key: 'plannedAmount', header: '予定金額', align: 'right', width: 130, value: (r) => yen(r.plannedAmount) },
  { key: 'receivedAmount', header: '入金済', align: 'right', width: 130, value: (r) => yen(r.receivedAmount) },
  { key: 'receivedDate', header: '入金日', width: 100, value: (r) => date(r.receivedDate) },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'note', header: '摘要' },
];

function ScheduleDialog({ contract, onClose, onChanged, canEdit }) {
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const schedules = contract.schedules ?? [];
  const current = schedules.find((s) => s.scheduleId === selected) ?? null;

  const act = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`入金予定 — ${contract.contractNo} ${contract.partnerName}`} onClose={onClose} width={900}
           footer={<><Spacer /><Button onClick={onClose}>閉じる</Button></>}>
      {error && <Banner tone="error">{error.message}</Banner>}

      <Toolbar>
        <Button disabled={!canEdit || busy || schedules.length > 0}
                onClick={() => act(() => api.post(`/api/housing/contracts/${contract.contractId}/schedule`))}
                title={schedules.length > 0 ? '既に入金予定があります。' : undefined}>
          標準の入金予定を作る
        </Button>
        <Button kind="primary" disabled={!canEdit || busy || !current || current.status !== 'PLAN'}
                onClick={() => act(() => api.post(`/api/housing/schedules/${current.scheduleId}/bill`))}>
          選択した予定を請求する
        </Button>
        <Spacer />
        <span className="field-hint">契約金額 {yen(contract.totalAmount)} 円</span>
      </Toolbar>

      <DataGrid columns={SCHEDULE_COLUMNS} rows={schedules} rowKey="scheduleId"
                selected={selected} onSelect={setSelected}
                emptyText="入金予定がありません。「標準の入金予定を作る」で手付金・中間金・最終金を作れます。" />

      <Summary items={[
        { label: '予定計', value: `${yen(schedules.reduce((s, r) => s + r.plannedAmount, 0))} 円` },
        { label: '入金済', value: `${yen(schedules.reduce((s, r) => s + r.receivedAmount, 0))} 円` },
      ]} />
    </Modal>
  );
}

function CancelDialog({ contract, onClose, onDone }) {
  const [reason, setReason] = useState('');

  return (
    <EditDialog title={`解約 — ${contract.contractNo}`} onClose={onClose} saveLabel="解約する"
                width={520}
                onSave={async () => {
                  await api.post(`/api/housing/contracts/${contract.contractId}/cancel`, { reason });
                  onDone();
                }}>
      <Banner tone="warn">
        解約すると、未請求の入金予定は取り消され、区画は販売中に戻ります。
      </Banner>
      <Field label="解約理由" wide><TextArea value={reason} onChange={setReason} rows={4} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 工事進捗
 *======================================================================*/

const CONSTRUCTION_COLUMNS = [
  { key: 'constructionNo', header: '工事番号', width: 130 },
  { key: 'constructionName', header: '工事名' },
  { key: 'lotName', header: '対象物件', width: 200 },
  { key: 'contractorName', header: '施工会社', width: 180 },
  { key: 'plannedStart', header: '着工予定', width: 100, value: (r) => date(r.plannedStart) },
  { key: 'plannedEnd', header: '完成予定', width: 100, value: (r) => date(r.plannedEnd) },
  { key: 'progressRate', header: '進捗', align: 'right', width: 70, value: (r) => pct(r.progressRate, 0) },
  { key: 'budgetAmount', header: '予算', align: 'right', width: 120, value: (r) => yen(r.budgetAmount) },
  { key: 'actualCost', header: '実績原価', align: 'right', width: 120, value: (r) => yen(r.actualCost) },
  {
    key: 'costVariance', header: '差異', align: 'right', width: 110,
    value: (r) => yen(r.costVariance), tone: (r) => (r.isOverBudget ? 'danger' : null),
  },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function ConstructionView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ status: null, keyword: '' });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);

  const list = useAsync(() => api.get('/api/housing/constructions', applied), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.constructionId === selected) ?? null;
  const canEdit = session.canEdit('CONSTRUCTION');

  const open = async (row) => setDetail(await api.get(`/api/housing/constructions/${row.constructionId}`));

  return (
    <>
      <PageHead title="工事進捗"
                description="工程を消し込むと進捗率が上がり、着工すると区画が「建築中」になります。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="状態"><CodeSelect table={codes.constructionStatuses} value={filter.status}
                                        onChange={(v) => setFilter({ ...filter, status: v })} /></Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="工事名・物件" />
        </Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!current} onClick={() => open(current)}>工程を見る</Button>
        <Spacer />
        <CsvButton fileName="工事進捗" columns={CONSTRUCTION_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={CONSTRUCTION_COLUMNS} rows={rows} rowKey="constructionId"
                selected={selected} onSelect={setSelected} onOpen={open} />

      {editing && <ConstructionDialog construction={editing} readOnly={!canEdit}
                                      onClose={() => setEditing(null)} onSaved={list.reload} />}

      {detail && <ProgressDialog construction={detail} canEdit={canEdit}
                                 onClose={() => setDetail(null)}
                                 onChanged={async () => {
                                   setDetail(await api.get(`/api/housing/constructions/${detail.constructionId}`));
                                   list.reload();
                                 }} />}
    </>
  );
}

function ConstructionDialog({ construction, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    segmentCode: '01', status: 'PLAN', budgetAmount: 0, progressRate: 0, ...construction,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const lots = useAsync(() => api.get('/api/housing/lots'), []);
  const contractors = (master?.partners ?? []).filter((p) => p.partnerType === 'SUBCON' || p.partnerType === 'SUPPLIER');

  return (
    <EditDialog title={f.constructionId ? `工事 ${f.constructionNo}` : '工事の新規登録'}
                onClose={onClose} readOnly={readOnly} width={800}
                onSave={async () => { await api.post('/api/housing/constructions', f); onSaved(); }}>
      <Field label="工事名" wide><TextInput value={f.constructionName} onChange={set('constructionName')} disabled={readOnly} /></Field>
      <Field label="事業">
        <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                value={f.segmentCode} onChange={set('segmentCode')} empty={false} disabled={readOnly} />
      </Field>
      <Field label="対象区画">
        <Select items={lots.data ?? []} valueKey="lotId" labelKey="lotName" value={f.lotId}
                onChange={set('lotId')} numeric disabled={readOnly} />
      </Field>
      <Field label="施工会社">
        <Select items={contractors} valueKey="partnerId" labelKey="partnerName" value={f.contractorId}
                onChange={set('contractorId')} numeric disabled={readOnly} />
      </Field>

      <Field label="着工予定"><DateInput value={f.plannedStart} onChange={set('plannedStart')} disabled={readOnly} /></Field>
      <Field label="完成予定"><DateInput value={f.plannedEnd} onChange={set('plannedEnd')} disabled={readOnly} /></Field>
      <Field label="実着工"><DateInput value={f.actualStart} onChange={set('actualStart')} disabled={readOnly} /></Field>
      <Field label="実完成"><DateInput value={f.actualEnd} onChange={set('actualEnd')} disabled={readOnly} /></Field>

      <Field label="予算額"><NumberInput value={f.budgetAmount} onChange={set('budgetAmount')} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.constructionStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
      <Field label="現場監督">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.siteManagerId}
                onChange={set('siteManagerId')} numeric disabled={readOnly} />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function ProgressDialog({ construction, onClose, onChanged, canEdit }) {
  const [selected, setSelected] = useState(null);
  const [completing, setCompleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const steps = construction.steps ?? [];
  const current = steps.find((s) => s.progressId === selected) ?? null;

  const columns = [
    { key: 'stepNo', header: '#', width: 40, align: 'center' },
    { key: 'stepName', header: '工程' },
    { key: 'plannedDate', header: '予定日', width: 100, value: (r) => date(r.plannedDate) },
    {
      key: 'actualDate', header: '実施日', width: 100, value: (r) => date(r.actualDate),
      tone: (r) => (r.isDelayed ? 'danger' : null),
    },
    { key: 'progressRate', header: '到達進捗', align: 'right', width: 80, value: (r) => pct(r.progressRate, 0) },
    {
      key: 'state', header: '状態', width: 90, align: 'center',
      value: (r) => (r.isDone ? '完了' : r.isDelayed ? '遅延' : '未実施'),
      tone: (r) => (r.isDelayed ? 'danger' : r.isDone ? 'ok' : 'weak'),
    },
    { key: 'checkedByName', header: '確認者', width: 100 },
    { key: 'note', header: '備考' },
  ];

  return (
    <Modal title={`工程 — ${construction.constructionNo} ${construction.constructionName}`}
           onClose={onClose} width={940}
           footer={<><Spacer /><Button onClick={onClose}>閉じる</Button></>}>
      {error && <Banner tone="error">{error.message}</Banner>}

      <Toolbar>
        <Button disabled={!canEdit || busy || steps.length > 0}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await api.post(`/api/housing/constructions/${construction.constructionId}/standard-progress`);
                    await onChanged();
                  } catch (e) { setError(e); } finally { setBusy(false); }
                }}>
          標準工程を作る
        </Button>
        <Button kind="primary" disabled={!canEdit || !current || current.isDone}
                onClick={() => setCompleting(current)}>実施を記録する</Button>
        <Spacer />
        <span className="field-hint">進捗 {pct(construction.progressRate, 0)} / 状態 {construction.statusName}</span>
      </Toolbar>

      <DataGrid columns={columns} rows={steps} rowKey="progressId"
                selected={selected} onSelect={setSelected}
                emptyText="工程がありません。「標準工程を作る」で 8 工程を作れます。" />

      {completing && (
        <CompleteStepDialog step={completing} onClose={() => setCompleting(null)}
                            onDone={onChanged} />
      )}
    </Modal>
  );
}

function CompleteStepDialog({ step, onClose, onDone }) {
  const [actualDate, setActualDate] = useState(today());
  const [note, setNote] = useState(step.note ?? '');

  return (
    <EditDialog title={`工程の実施 — ${step.stepName}`} onClose={onClose} width={520} saveLabel="記録する"
                onSave={async () => {
                  await api.post(`/api/housing/progress/${step.progressId}/complete`, { actualDate, note });
                  await onDone();
                }}>
      <Field label="実施日"><DateInput value={actualDate} onChange={setActualDate} /></Field>
      <Field label="備考" wide><TextArea value={note} onChange={setNote} /></Field>
      <Banner tone="info">
        記録すると工事の進捗率が更新されます。最初の工程を記録した時点で、対象の区画は「建築中」になります。
      </Banner>
    </EditDialog>
  );
}

/*========================================================================
 * 実行予算
 *======================================================================*/

const BUDGET_COLUMNS = [
  { key: 'budgetNo', header: '予算番号', width: 130 },
  { key: 'budgetName', header: '予算名' },
  { key: 'constructionName', header: '対象工事', width: 220 },
  { key: 'totalAmount', header: '予算額', align: 'right', width: 130, value: (r) => yen(r.totalAmount) },
  { key: 'version', header: '版', align: 'center', width: 50 },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function BudgetView() {
  const session = useSession();
  const codes = useCodes();
  const [status, setStatus] = useState(null);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/housing/budgets', { status }), [status]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.budgetId === selected) ?? null;
  const canEdit = session.canEdit('BUDGET');

  const open = async (row) => setDetail(await api.get(`/api/housing/budgets/${row.budgetId}`));

  return (
    <>
      <PageHead title="実行予算"
                description="工事ごとの原価内訳です。承認されると発注の元になります。" />

      <Filters onSearch={list.reload}>
        <Field label="状態"><CodeSelect table={codes.budgetStatuses} value={status} onChange={setStatus} /></Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => open(current)}>内訳を見る</Button>
        <Button disabled={!canEdit || !current || (current.status !== 'DRAFT' && current.status !== 'PENDING')}
                onClick={async () => {
                  const r = await api.post(`/api/housing/budgets/${current.budgetId}/submit`);
                  setMessage(r.routed ? `${current.budgetNo} を申請しました。` : `${current.budgetNo} は承認済になりました。`);
                  list.reload();
                }}>申請する</Button>
        <Spacer />
        <CsvButton fileName="実行予算" columns={BUDGET_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={BUDGET_COLUMNS} rows={rows} rowKey="budgetId"
                selected={selected} onSelect={setSelected} onOpen={open} />

      {editing && <BudgetDialog budget={editing} onClose={() => setEditing(null)} onSaved={list.reload} />}
      {detail && <BudgetLineDialog budget={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

function BudgetDialog({ budget, onClose, onSaved }) {
  const { master } = useSession();
  const [f, setF] = useState({ segmentCode: '01', status: 'DRAFT', version: 1, ...budget });
  const [lines, setLines] = useState(budget.lines ?? []);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const constructions = useAsync(() => api.get('/api/housing/constructions'), []);
  const total = lines.reduce((s, l) => s + Number(l.amount ?? 0), 0);

  /** 予算額を入れると、標準の内訳 (材料・外注・経費) を割り付ける。 */
  const fillStandard = async () => {
    const base = Number(f.totalAmount ?? 0);
    if (base <= 0) return;
    setLines(await api.get('/api/housing/budgets/standard-lines', { baseAmount: base }));
  };

  return (
    <EditDialog title={f.budgetId ? `実行予算 ${f.budgetNo}` : '実行予算の新規登録'}
                onClose={onClose} width={860}
                onSave={async () => { await api.post('/api/housing/budgets', { ...f, lines }); onSaved(); }}>
      <Field label="予算名" wide><TextInput value={f.budgetName} onChange={set('budgetName')} /></Field>
      <Field label="事業">
        <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                value={f.segmentCode} onChange={set('segmentCode')} empty={false} />
      </Field>
      <Field label="対象工事">
        <Select items={constructions.data ?? []} valueKey="constructionId" labelKey="constructionName"
                value={f.constructionId} onChange={set('constructionId')} numeric />
      </Field>
      <Field label="予算額"><NumberInput value={f.totalAmount} onChange={set('totalAmount')} /></Field>
      <Field label="内訳の割付">
        <Button onClick={fillStandard}>標準内訳を作る</Button>
      </Field>

      <div className="form-section">内訳 (合計 {yen(total)} 円)</div>
      <div style={{ flex: '1 1 100%' }}>
        <DataGrid
          rowKey="lineNumber"
          columns={[
            { key: 'lineNumber', header: '#', width: 40, align: 'center' },
            { key: 'costTypeName', header: '費目', width: 90, value: (r) => r.costTypeName ?? r.costType },
            { key: 'description', header: '内容' },
            { key: 'amount', header: '金額', align: 'right', width: 130, value: (r) => yen(r.amount) },
            { key: 'supplierName', header: '発注先', width: 180 },
          ]}
          rows={lines}
          emptyText="内訳がありません。予算額を入れて「標準内訳を作る」を押してください。"
          maxHeight={240}
        />
      </div>
    </EditDialog>
  );
}

function BudgetLineDialog({ budget, onClose }) {
  const lines = budget.lines ?? [];
  return (
    <Modal title={`実行予算の内訳 — ${budget.budgetNo}`} onClose={onClose} width={860}
           footer={<><Spacer /><Button onClick={onClose}>閉じる</Button></>}>
      <DataGrid
        rowKey="lineId"
        columns={[
          { key: 'lineNumber', header: '#', width: 40, align: 'center' },
          { key: 'costTypeName', header: '費目', width: 90 },
          { key: 'description', header: '内容' },
          { key: 'quantity', header: '数量', align: 'right', width: 70, value: (r) => num(r.quantity, 0) },
          { key: 'unitName', header: '単位', width: 50, align: 'center' },
          { key: 'unitPrice', header: '単価', align: 'right', width: 120, value: (r) => yen(r.unitPrice) },
          { key: 'amount', header: '金額', align: 'right', width: 130, value: (r) => yen(r.amount) },
          { key: 'supplierName', header: '発注先', width: 180 },
        ]}
        rows={lines}
      />
      <Summary items={[{ label: '予算合計', value: `${yen(budget.totalAmount)} 円` }]} />
    </Modal>
  );
}

/*========================================================================
 * 発注
 *======================================================================*/

const ORDER_COLUMNS = [
  { key: 'orderNo', header: '発注番号', width: 150 },
  { key: 'orderDate', header: '発注日', width: 100, value: (r) => date(r.orderDate) },
  { key: 'supplierName', header: '発注先', width: 200 },
  { key: 'subject', header: '件名' },
  { key: 'constructionName', header: '対象工事', width: 200 },
  { key: 'amount', header: '金額', align: 'right', width: 120, value: (r) => yen(r.amount) },
  { key: 'taxAmount', header: '消費税', align: 'right', width: 100, value: (r) => yen(r.taxAmount) },
  { key: 'totalAmount', header: '税込', align: 'right', width: 120, value: (r) => yen(r.totalAmount) },
  { key: 'deliveryDate', header: '納期', width: 100, value: (r) => date(r.deliveryDate) },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function PurchaseView() {
  const session = useSession();
  const codes = useCodes();
  const [status, setStatus] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [costing, setCosting] = useState(null);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/housing/orders', { status }), [status]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.orderId === selected) ?? null;
  const canEdit = session.canEdit('PURCHASE');

  return (
    <>
      <PageHead title="発注"
                description="協力会社への発注です。金額に応じて承認が回り、原価を計上すると買掛が立ちます。" />

      <Filters onSearch={list.reload}>
        <Field label="状態"><CodeSelect table={codes.purchaseStatuses} value={status} onChange={setStatus} /></Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current || (current.status !== 'DRAFT' && current.status !== 'PENDING')}
                onClick={async () => {
                  const r = await api.post(`/api/housing/orders/${current.orderId}/submit`);
                  setMessage(r.routed ? `${current.orderNo} を申請しました。` : `${current.orderNo} は承認済になりました。`);
                  list.reload();
                }}>申請する</Button>
        <Button disabled={!canEdit || !current} onClick={() => setCosting(current)}>原価を計上する</Button>
        <Spacer />
        <CsvButton fileName="発注" columns={ORDER_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={ORDER_COLUMNS} rows={rows} rowKey="orderId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '発注額計 (税込)', value: `${yen(rows.reduce((s, r) => s + r.totalAmount, 0))} 円` },
      ]} />

      {editing && <OrderDialog order={editing} readOnly={!canEdit}
                               onClose={() => setEditing(null)} onSaved={list.reload} />}

      {costing && <CostDialog order={costing} onClose={() => setCosting(null)}
                              onDone={() => { setMessage('原価を計上しました。買掛が立っています。'); list.reload(); }} />}
    </>
  );
}

function OrderDialog({ order, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const [f, setF] = useState({
    orderDate: today(), segmentCode: '01', status: 'DRAFT', amount: 0, taxAmount: 0, ...order,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const constructions = useAsync(() => api.get('/api/housing/constructions'), []);
  const suppliers = (master?.partners ?? []).filter((p) => p.partnerType === 'SUPPLIER' || p.partnerType === 'SUBCON');

  const amount = Number(f.amount ?? 0);
  const taxAmount = Math.floor(amount * 0.1);

  return (
    <EditDialog title={f.orderId ? `発注 ${f.orderNo}` : '発注の新規登録'}
                onClose={onClose} readOnly={readOnly} width={820}
                onSave={async () => { await api.post('/api/housing/orders', { ...f, taxAmount }); onSaved(); }}>
      <Field label="件名" wide><TextInput value={f.subject} onChange={set('subject')} disabled={readOnly} /></Field>
      <Field label="発注日"><DateInput value={f.orderDate} onChange={set('orderDate')} disabled={readOnly} /></Field>
      <Field label="事業">
        <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                value={f.segmentCode} onChange={set('segmentCode')} empty={false} disabled={readOnly} />
      </Field>
      <Field label="発注先">
        <Select items={suppliers} valueKey="partnerId" labelKey="partnerName" value={f.supplierId}
                onChange={set('supplierId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="対象工事">
        <Select items={constructions.data ?? []} valueKey="constructionId" labelKey="constructionName"
                value={f.constructionId} onChange={set('constructionId')} numeric disabled={readOnly} />
      </Field>
      <Field label="金額 (税抜)"><NumberInput value={f.amount} onChange={set('amount')} disabled={readOnly} /></Field>
      <Field label="消費税 (10%)">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(taxAmount)}</div>
      </Field>
      <Field label="税込金額">
        <div className="input input-number" style={{ background: '#f7f9fc', fontWeight: 600 }}>{yen(amount + taxAmount)}</div>
      </Field>
      <Field label="納期"><DateInput value={f.deliveryDate} onChange={set('deliveryDate')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function CostDialog({ order, onClose, onDone }) {
  const codes = useCodes();
  const [f, setF] = useState({
    costDate: today(),
    segmentCode: order.segmentCode,
    constructionId: order.constructionId,
    orderId: order.orderId,
    supplierId: order.supplierId,
    costType: 'OUTSOURCE',
    description: order.subject,
    amount: order.amount,
    createPayable: true,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={`原価計上 — ${order.orderNo}`} onClose={onClose} width={620} saveLabel="計上する"
                onSave={async () => { await api.post('/api/housing/costs', f); onDone(); }}>
      <Field label="計上日"><DateInput value={f.costDate} onChange={set('costDate')} /></Field>
      <Field label="費目"><CodeSelect table={codes.costTypes} value={f.costType} onChange={set('costType')} empty={false} /></Field>
      <Field label="摘要" wide><TextInput value={f.description} onChange={set('description')} /></Field>
      <Field label="金額 (税抜)"><NumberInput value={f.amount} onChange={set('amount')} /></Field>
      <Field label="買掛">
        <CheckBox checked={f.createPayable} onChange={set('createPayable')} label="買掛金を同時に計上する" />
      </Field>
      <Banner tone="info">
        原価を計上すると、工事の実績原価が更新されます。買掛を立てると支払管理から支払えます。
      </Banner>
    </EditDialog>
  );
}

/*========================================================================
 * 引渡し
 *======================================================================*/

const HANDOVER_COLUMNS = [
  { key: 'handoverNo', header: '引渡番号', width: 130 },
  { key: 'handoverDate', header: '引渡日', width: 100, value: (r) => date(r.handoverDate) },
  { key: 'contractNo', header: '契約番号', width: 130 },
  { key: 'partnerName', header: '引渡先', width: 140 },
  { key: 'lotName', header: '物件' },
  { key: 'inspectionDate', header: '内覧日', width: 100, value: (r) => date(r.inspectionDate) },
  {
    key: 'defectCount', header: '指摘', align: 'right', width: 60,
    tone: (r) => (r.defectCount > 0 ? 'warn' : null),
  },
  { key: 'keyCount', header: '鍵本数', align: 'right', width: 70 },
  { key: 'staffUserName', header: '担当', width: 100 },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  {
    key: 'propertyId', header: 'アフター', width: 90, align: 'center',
    value: (r) => (r.propertyId ? '登録済' : '未登録'),
    tone: (r) => (r.propertyId ? 'ok' : 'weak'),
  },
];

export function HandoverView() {
  const session = useSession();
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/housing/handovers'), []);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.handoverId === selected) ?? null;
  const canEdit = session.canEdit('HANDOVER');

  const toAfter = async () => {
    const r = await api.post(`/api/housing/handovers/${current.handoverId}/to-after`);
    setMessage(r.created
      ? `物件台帳に登録しました。保証 ${r.warranties} 件、定期点検 ${r.inspections} 件を作成しています。`
      : 'この引渡しは既に物件台帳へ登録済みです。');
    list.reload();
  };

  return (
    <>
      <PageHead title="引渡し"
                description="引渡しを登録すると契約は引渡済になります。アフターへ引き継ぐと、保証と点検予定が作られます。" />

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>引渡しを登録</Button>
        <Button disabled={!canEdit || !current || !!current.propertyId} onClick={toAfter}>
          アフター管理へ引き継ぐ
        </Button>
        <Spacer />
        <CsvButton fileName="引渡し" columns={HANDOVER_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={HANDOVER_COLUMNS} rows={rows} rowKey="handoverId"
                selected={selected} onSelect={setSelected} />

      {editing && <HandoverDialog onClose={() => setEditing(null)} onSaved={list.reload} />}
    </>
  );
}

function HandoverDialog({ onClose, onSaved }) {
  const { master, user } = useSession();
  const [f, setF] = useState({
    handoverDate: today(), status: 'DONE', defectCount: 0, keyCount: 3, staffUserId: user.userId,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const contracts = useAsync(() => api.get('/api/housing/contracts', { status: 'APPROVED' }), []);
  const selected = (contracts.data ?? []).find((c) => c.contractId === f.contractId) ?? null;

  return (
    <EditDialog title="引渡しの登録" onClose={onClose} width={700} saveLabel="登録する"
                onSave={async () => {
                  await api.post('/api/housing/handovers', { ...f, lotId: selected?.lotId ?? null });
                  onSaved();
                }}>
      <Field label="対象契約" wide hint="承認済の契約だけが選べます。">
        <Select items={(contracts.data ?? []).map((c) => ({
          value: c.contractId, label: `${c.contractNo} ${c.partnerName} / ${c.lotName}`,
        }))} value={f.contractId} onChange={set('contractId')} numeric empty={false} />
      </Field>
      <Field label="引渡日"><DateInput value={f.handoverDate} onChange={set('handoverDate')} /></Field>
      <Field label="内覧日"><DateInput value={f.inspectionDate} onChange={set('inspectionDate')} /></Field>
      <Field label="内覧の指摘件数"><NumberInput value={f.defectCount} onChange={set('defectCount')} /></Field>
      <Field label="鍵の本数"><NumberInput value={f.keyCount} onChange={set('keyCount')} /></Field>
      <Field label="担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.staffUserId}
                onChange={set('staffUserId')} numeric />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} /></Field>
    </EditDialog>
  );
}
