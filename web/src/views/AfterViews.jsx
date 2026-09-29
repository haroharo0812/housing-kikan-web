/**
 * ⑤ アフター定期メンテナンス事業の画面。
 *
 * 引渡し物件台帳 → 保証 → 定期点検 → 不具合受付 → 補修工事。
 * Windows 版の AfterForms.cs と同じ機能。
 */

import { useState } from 'react';
import { api } from '../api/client.js';
import { useSession } from '../api/session.jsx';
import { useAsync } from '../lib/useAsync.js';
import { date, num, today, yen } from '../lib/format.js';
import {
  Banner, Button, CheckBox, CodeSelect, ConfirmDialog, CsvButton, DataGrid, DateInput, EditDialog,
  Field, Filters, Modal, NumberInput, PageHead, Select, Spacer, Status, Summary, Tabs, TextArea,
  TextInput, Toolbar,
} from '../components/ui.jsx';

function useCodes() {
  const { master } = useSession();
  return master?.codes ?? {};
}

/*========================================================================
 * 引渡し物件台帳
 *======================================================================*/

const PROPERTY_COLUMNS = [
  { key: 'propertyNo', header: '物件番号', width: 130 },
  { key: 'propertyName', header: '物件名' },
  { key: 'address', header: '所在地' },
  { key: 'ownerName', header: '所有者', width: 140 },
  { key: 'ownerTel', header: '連絡先', width: 130 },
  { key: 'deliveryDate', header: '引渡日', width: 100, value: (r) => date(r.deliveryDate) },
  { key: 'elapsedDisplay', header: '経過', width: 90, align: 'center' },
  { key: 'buildingArea', header: '建物(㎡)', align: 'right', width: 85, value: (r) => num(r.buildingArea, 1) },
  { key: 'floorPlan', header: '間取', width: 70 },
  {
    key: 'openDefectCount', header: '対応中', align: 'right', width: 70,
    tone: (r) => (r.openDefectCount > 0 ? 'warn' : null),
  },
  { key: 'nextInspectionDate', header: '次回点検', width: 100, value: (r) => date(r.nextInspectionDate) },
  { key: 'chargeUserName', header: '担当', width: 100 },
];

export function PropertyView() {
  const session = useSession();
  const [keyword, setKeyword] = useState('');
  const [applied, setApplied] = useState('');
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);

  const list = useAsync(() => api.get('/api/after/properties', { keyword: applied }), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.propertyId === selected) ?? null;
  const canEdit = session.canEdit('PROPERTY');

  const open = async (row) => setDetail(await api.get(`/api/after/properties/${row.propertyId}`));

  return (
    <>
      <PageHead title="引渡し物件台帳"
                description="引渡し済みの住宅の台帳です。ここを起点に保証・点検・不具合をたどります。" />

      <Filters onSearch={() => setApplied(keyword)}>
        <Field label="キーワード">
          <TextInput value={keyword} onChange={setKeyword} placeholder="物件名・所在地・所有者" />
        </Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!current} onClick={() => open(current)}>保証・点検・不具合を見る</Button>
        <Spacer />
        <CsvButton fileName="引渡し物件台帳" columns={PROPERTY_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={PROPERTY_COLUMNS} rows={rows} rowKey="propertyId"
                selected={selected} onSelect={setSelected} onOpen={open} />

      <Summary items={[
        { label: '物件数', value: `${rows.length} 件` },
        { label: '対応中の不具合', value: `${rows.reduce((s, r) => s + r.openDefectCount, 0)} 件` },
      ]} />

      {editing && <PropertyDialog property={editing} readOnly={!canEdit}
                                  onClose={() => setEditing(null)} onSaved={list.reload} />}

      {detail && <PropertyDetailDialog detail={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

function PropertyDialog({ property, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const [f, setF] = useState({
    deliveryDate: today(), status: 'ACTIVE', maintenanceFee: 0, isUnderContract: false, ...property,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.propertyId ? `物件 ${f.propertyNo}` : '物件の新規登録'}
                onClose={onClose} readOnly={readOnly} width={780}
                onSave={async () => { await api.post('/api/after/properties', f); onSaved(); }}>
      <Field label="物件名" wide><TextInput value={f.propertyName} onChange={set('propertyName')} disabled={readOnly} /></Field>
      <Field label="所在地" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>
      <Field label="所有者">
        <Select items={master?.partners ?? []} valueKey="partnerId" labelKey="partnerName"
                value={f.ownerPartnerId} onChange={set('ownerPartnerId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="引渡日"><DateInput value={f.deliveryDate} onChange={set('deliveryDate')} disabled={readOnly} /></Field>
      <Field label="建物面積 (㎡)"><NumberInput value={f.buildingArea} onChange={set('buildingArea')} step={0.01} disabled={readOnly} /></Field>
      <Field label="間取"><TextInput value={f.floorPlan} onChange={set('floorPlan')} disabled={readOnly} /></Field>
      <Field label="担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.chargeUserId}
                onChange={set('chargeUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="メンテ契約">
        <CheckBox checked={f.isUnderContract} onChange={set('isUnderContract')} label="有償メンテ契約あり" disabled={readOnly} />
      </Field>
      <Field label="年間メンテ料"><NumberInput value={f.maintenanceFee} onChange={set('maintenanceFee')} disabled={readOnly} /></Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function PropertyDetailDialog({ detail, onClose }) {
  const [tab, setTab] = useState('warranties');
  const { property, warranties, inspections, defects } = detail;

  return (
    <Modal title={`${property.propertyNo} ${property.propertyName}`} onClose={onClose} width={960}
           footer={<><Spacer /><Button onClick={onClose}>閉じる</Button></>}>
      <p style={{ marginTop: 0, color: 'var(--text-weak)' }}>
        {property.address}／所有者 {property.ownerName}（{property.ownerTel}）／
        引渡し {date(property.deliveryDate)}（経過 {property.elapsedDisplay}）
      </p>

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'warranties', label: `保証 (${warranties.length})` },
        { key: 'inspections', label: `定期点検 (${inspections.length})` },
        { key: 'defects', label: `不具合 (${defects.length})` },
      ]} />

      {tab === 'warranties' && (
        <DataGrid rowKey="warrantyId" rows={warranties} maxHeight={340}
                  columns={[
                    { key: 'warrantyName', header: '保証対象' },
                    { key: 'isStatutory', header: '法定', width: 60, align: 'center', value: (r) => (r.isStatutory ? '○' : '') },
                    { key: 'startDate', header: '開始', width: 100, value: (r) => date(r.startDate) },
                    { key: 'endDate', header: '満了', width: 100, value: (r) => date(r.endDate) },
                    {
                      key: 'remainingDays', header: '残日数', align: 'right', width: 90,
                      tone: (r) => (r.isValid ? null : 'weak'),
                    },
                    {
                      key: 'validityName', header: '状態', width: 90, align: 'center',
                      tone: (r) => (r.isValid ? 'ok' : 'weak'),
                    },
                    { key: 'certificateNo', header: '保証書番号', width: 200 },
                    { key: 'insurerName', header: '保険法人', width: 180 },
                  ]} />
      )}

      {tab === 'inspections' && (
        <DataGrid rowKey="inspectionId" rows={inspections} maxHeight={340}
                  columns={[
                    { key: 'planName', header: '点検', width: 120 },
                    {
                      key: 'scheduledDate', header: '予定日', width: 100, value: (r) => date(r.scheduledDate),
                      tone: (r) => (r.isOverdue ? 'danger' : null),
                    },
                    { key: 'actualDate', header: '実施日', width: 100, value: (r) => date(r.actualDate) },
                    { key: 'statusName', header: '状態', width: 90, align: 'center' },
                    { key: 'defectFound', header: '是正', align: 'right', width: 60 },
                    { key: 'feeAmount', header: '費用', align: 'right', width: 100, value: (r) => yen(r.feeAmount) },
                    { key: 'staffName', header: '担当', width: 100 },
                    { key: 'resultSummary', header: '所見' },
                  ]} />
      )}

      {tab === 'defects' && (
        <DataGrid rowKey="defectId" rows={defects} maxHeight={340}
                  columns={[
                    { key: 'receivedDate', header: '受付日', width: 100, value: (r) => date(r.receivedDate) },
                    { key: 'partName', header: '部位', width: 120 },
                    { key: 'description', header: '内容' },
                    { key: 'severityName', header: '緊急度', width: 70, align: 'center' },
                    { key: 'chargeName', header: '費用', width: 110 },
                    {
                      key: 'statusName', header: '状態', width: 80, align: 'center',
                      tone: (r) => (r.isOverdue ? 'danger' : r.isOpen ? 'warn' : 'ok'),
                    },
                    { key: 'dueDate', header: '期限', width: 100, value: (r) => date(r.dueDate) },
                  ]} />
      )}
    </Modal>
  );
}

/*========================================================================
 * 保証
 *======================================================================*/

const WARRANTY_COLUMNS = [
  { key: 'warrantyName', header: '保証対象' },
  { key: 'isStatutory', header: '法定', width: 60, align: 'center', value: (r) => (r.isStatutory ? '○' : '') },
  { key: 'startDate', header: '開始', width: 100, value: (r) => date(r.startDate) },
  { key: 'endDate', header: '満了', width: 100, value: (r) => date(r.endDate) },
  {
    key: 'remainingDays', header: '残日数', align: 'right', width: 90,
    tone: (r) => (r.isValid ? null : 'weak'),
  },
  {
    key: 'validityName', header: '状態', width: 90, align: 'center',
    tone: (r) => (r.isValid ? 'ok' : 'weak'),
  },
  { key: 'certificateNo', header: '保証書番号', width: 220 },
  { key: 'insurerName', header: '保険法人', width: 200 },
  { key: 'note', header: '備考' },
];

export function WarrantyView() {
  const session = useSession();
  const [propertyId, setPropertyId] = useState(null);
  const [message, setMessage] = useState(null);

  const properties = useAsync(() => api.get('/api/after/properties'), []);
  const list = useAsync(
    () => (propertyId ? api.get('/api/after/warranties', { propertyId }) : Promise.resolve([])),
    [propertyId]);

  const rows = list.data ?? [];
  const canEdit = session.canEdit('WARRANTY');

  return (
    <>
      <PageHead title="保証"
                description="構造と雨水の 10 年保証は品確法に基づく法定保証です。不具合受付のときに有効性を見ます。" />

      <Filters onSearch={list.reload}>
        <Field label="物件" wide>
          <Select items={(properties.data ?? []).map((p) => ({
            value: p.propertyId, label: `${p.propertyNo} ${p.propertyName}`,
          }))} value={propertyId} onChange={setPropertyId} numeric empty="(選んでください)" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit || !propertyId}
                onClick={async () => {
                  const r = await api.post('/api/after/warranties', { propertyId });
                  setMessage(r.created > 0
                    ? `${r.created} 件の保証を登録しました。`
                    : '標準の保証はすべて登録済みです。');
                  list.reload();
                }}>標準の保証を付ける</Button>
        <Spacer />
        <CsvButton fileName="保証" columns={WARRANTY_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={WARRANTY_COLUMNS} rows={rows} rowKey="warrantyId"
                emptyText={propertyId ? 'この物件には保証が登録されていません。' : '物件を選んでください。'} />
    </>
  );
}

/*========================================================================
 * 定期点検
 *======================================================================*/

const INSPECTION_COLUMNS = [
  { key: 'inspectionNo', header: '点検番号', width: 210 },
  { key: 'propertyName', header: '物件', width: 220 },
  { key: 'ownerName', header: '所有者', width: 130 },
  { key: 'ownerTel', header: '連絡先', width: 130 },
  { key: 'planName', header: '点検', width: 110 },
  {
    key: 'scheduledDate', header: '予定日', width: 100, value: (r) => date(r.scheduledDate),
    tone: (r) => (r.isOverdue ? 'danger' : null),
  },
  { key: 'actualDate', header: '実施日', width: 100, value: (r) => date(r.actualDate) },
  {
    key: 'statusName', header: '状態', width: 90, align: 'center',
    tone: (r) => (r.isOverdue ? 'danger' : r.status === 'DONE' ? 'ok' : null),
  },
  { key: 'defectFound', header: '是正', align: 'right', width: 60, tone: (r) => (r.defectFound > 0 ? 'warn' : null) },
  { key: 'feeAmount', header: '費用', align: 'right', width: 100, value: (r) => yen(r.feeAmount) },
  { key: 'staffName', header: '担当', width: 100 },
];

export function InspectionView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ status: null, from: null, to: null, overdueOnly: false });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [contacting, setContacting] = useState(null);
  const [completing, setCompleting] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/after/inspections', applied), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.inspectionId === selected) ?? null;
  const canEdit = session.canEdit('INSPECTION');

  return (
    <>
      <PageHead title="定期点検"
                description="引渡し日を起点に 3か月・1年・2年・5年・10年の点検予定を作ります。期日を過ぎたものは赤く出ます。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="状態">
          <CodeSelect table={codes.inspectionStatuses} value={filter.status}
                      onChange={(v) => setFilter({ ...filter, status: v })} />
        </Field>
        <Field label="予定日 (から)"><DateInput value={filter.from} onChange={(v) => setFilter({ ...filter, from: v })} /></Field>
        <Field label="予定日 (まで)"><DateInput value={filter.to} onChange={(v) => setFilter({ ...filter, to: v })} /></Field>
        <Field label="絞り込み">
          <Select items={[{ value: '0', label: 'すべて' }, { value: '1', label: '期日超過のみ' }]}
                  value={filter.overdueOnly ? '1' : '0'}
                  onChange={(v) => setFilter({ ...filter, overdueOnly: v === '1' })} empty={false} />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button disabled={!canEdit} onClick={() => setGenerating(true)}>点検予定をまとめて作る</Button>
        <Button disabled={!canEdit || !current || current.status === 'DONE'}
                onClick={() => setContacting(current)}>訪問日程を決める</Button>
        <Button kind="primary" disabled={!canEdit || !current || current.status === 'DONE'}
                onClick={() => setCompleting(current)}>点検を実施する</Button>
        <Spacer />
        <CsvButton fileName="定期点検" columns={INSPECTION_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={INSPECTION_COLUMNS} rows={rows} rowKey="inspectionId"
                selected={selected} onSelect={setSelected}
                onOpen={(r) => canEdit && r.status !== 'DONE' && setCompleting(r)} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '期日超過', value: `${rows.filter((r) => r.isOverdue).length} 件` },
        { label: '実施済', value: `${rows.filter((r) => r.status === 'DONE').length} 件` },
      ]} />

      {generating && (
        <ConfirmDialog
          title="点検予定の作成"
          message={'すべての物件について、引渡し日を起点に点検予定を作ります。\n既に予定がある物件は飛ばすので、何度実行しても重複しません。'}
          okLabel="作成する"
          onClose={() => setGenerating(false)}
          onOk={async () => {
            const r = await api.post('/api/after/inspections/schedule', {});
            setMessage(`${r.created} 件の点検予定を作成しました。`);
            list.reload();
          }}
        />
      )}

      {contacting && <ContactDialog inspection={contacting} onClose={() => setContacting(null)}
                                    onDone={() => { setMessage('訪問日程を登録しました。'); list.reload(); }} />}

      {completing && <CompleteInspectionDialog inspection={completing} onClose={() => setCompleting(null)}
                                               onDone={(r) => {
                                                 setMessage(r.invoiceId
                                                   ? `点検を記録しました。有償点検のため請求を作成しています (要是正 ${r.ngCount} 件)。`
                                                   : `点検を記録しました (要是正 ${r.ngCount} 件)。`);
                                                 list.reload();
                                               }} />}
    </>
  );
}

function ContactDialog({ inspection, onClose, onDone }) {
  const { master, user } = useSession();
  const [scheduledDate, setScheduledDate] = useState(inspection.scheduledDate ?? today());
  const [staffUserId, setStaffUserId] = useState(inspection.staffUserId ?? user.userId);

  return (
    <EditDialog title={`訪問日程 — ${inspection.propertyName}`} onClose={onClose} width={520}
                saveLabel="登録する"
                onSave={async () => {
                  await api.post(`/api/after/inspections/${inspection.inspectionId}/contact`,
                    { scheduledDate, staffUserId });
                  onDone();
                }}>
      <Field label="点検" wide>
        <div className="input" style={{ background: '#f7f9fc' }}>{inspection.planName}</div>
      </Field>
      <Field label="連絡先" wide>
        <div className="input" style={{ background: '#f7f9fc' }}>
          {inspection.ownerName}（{inspection.ownerTel}）
        </div>
      </Field>
      <Field label="訪問予定日" wide><DateInput value={scheduledDate} onChange={setScheduledDate} /></Field>
      <Field label="訪問担当" wide>
        <Select items={master?.users} valueKey="userId" labelKey="userName"
                value={staffUserId} onChange={setStaffUserId} numeric />
      </Field>
    </EditDialog>
  );
}

function CompleteInspectionDialog({ inspection, onClose, onDone }) {
  const { master, user } = useSession();
  const parts = master?.standardCheckParts ?? [];

  const [actualDate, setActualDate] = useState(today());
  const [staffUserId, setStaffUserId] = useState(inspection.staffUserId ?? user.userId);
  const [summary, setSummary] = useState('');
  const [items, setItems] = useState(
    parts.map((partName) => ({ partName, checkResult: 'OK', note: '' })));

  const setItem = (i, key, value) => setItems((p) => p.map((x, j) => (j === i ? { ...x, [key]: value } : x)));
  const ngCount = items.filter((i) => i.checkResult === 'NG').length;

  return (
    <EditDialog title={`点検の実施 — ${inspection.propertyName} ${inspection.planName}`}
                onClose={onClose} width={860} saveLabel="記録する"
                onSave={async () => {
                  const r = await api.post(`/api/after/inspections/${inspection.inspectionId}/complete`,
                    { actualDate, staffUserId, items, summary });
                  onDone(r);
                }}>
      <Field label="実施日"><DateInput value={actualDate} onChange={setActualDate} /></Field>
      <Field label="点検担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName"
                value={staffUserId} onChange={setStaffUserId} numeric />
      </Field>
      <Field label="点検費用">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>
          {inspection.feeAmount > 0 ? `${yen(inspection.feeAmount)} 円 (有償)` : '無償'}
        </div>
      </Field>

      <div className="form-section">点検票 (要是正 {ngCount} 件)</div>
      <div style={{ flex: '1 1 100%' }}>
        <table className="grid">
          <thead>
            <tr>
              <th style={{ width: 220 }}>部位</th>
              <th style={{ width: 140 }}>結果</th>
              <th>所見</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={item.partName}>
                <td>{item.partName}</td>
                <td>
                  <Select
                    items={[
                      { value: 'OK', label: '異常なし' },
                      { value: 'WATCH', label: '経過観察' },
                      { value: 'NG', label: '要是正' },
                      { value: 'NA', label: '対象外' },
                    ]}
                    value={item.checkResult} onChange={(v) => setItem(i, 'checkResult', v)} empty={false} />
                </td>
                <td><TextInput value={item.note} onChange={(v) => setItem(i, 'note', v)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Field label="所見・お客様への説明" wide>
        <TextArea value={summary} onChange={setSummary} rows={3} />
      </Field>

      {inspection.feeAmount > 0 && (
        <Banner tone="info">有償点検のため、記録すると同時に所有者あての請求を作成します。</Banner>
      )}
      {ngCount > 0 && (
        <Banner tone="warn">
          要是正が {ngCount} 件あります。記録したあと「不具合受付」から登録すると、補修工事へつなげられます。
        </Banner>
      )}
    </EditDialog>
  );
}

/*========================================================================
 * 不具合受付
 *======================================================================*/

const DEFECT_COLUMNS = [
  { key: 'defectNo', header: '受付番号', width: 130 },
  { key: 'receivedDate', header: '受付日', width: 100, value: (r) => date(r.receivedDate) },
  { key: 'propertyName', header: '物件', width: 200 },
  { key: 'ownerName', header: '所有者', width: 130 },
  { key: 'receiveTypeName', header: '受付', width: 80 },
  { key: 'partName', header: '部位', width: 120 },
  { key: 'description', header: '内容' },
  {
    key: 'severityName', header: '緊急度', width: 70, align: 'center',
    tone: (r) => (r.severity === 'HIGH' ? 'danger' : null),
  },
  { key: 'chargeName', header: '費用', width: 110, tone: (r) => (r.isWarranty ? 'ok' : null) },
  { key: 'warrantyName', header: '保証区分', width: 160 },
  {
    key: 'statusName', header: '状態', width: 80, align: 'center',
    tone: (r) => (r.isOverdue ? 'danger' : r.isOpen ? 'warn' : 'ok'),
  },
  {
    key: 'dueDate', header: '対応期限', width: 100, value: (r) => date(r.dueDate),
    tone: (r) => (r.isOverdue ? 'danger' : null),
  },
  { key: 'chargeUserName', header: '担当', width: 100 },
];

export function DefectView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ status: null, keyword: '', openOnly: false });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [repairing, setRepairing] = useState(null);
  const [closing, setClosing] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/after/defects', applied), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.defectId === selected) ?? null;
  const canEdit = session.canEdit('DEFECT');

  return (
    <>
      <PageHead title="不具合受付"
                description="部位の保証が生きていれば無償対応になります。緊急度から対応期限を決めます (高=3日/中=14日/低=30日)。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="状態">
          <CodeSelect table={codes.defectStatuses} value={filter.status}
                      onChange={(v) => setFilter({ ...filter, status: v })} />
        </Field>
        <Field label="絞り込み">
          <Select items={[{ value: '0', label: 'すべて' }, { value: '1', label: '対応中のみ' }]}
                  value={filter.openOnly ? '1' : '0'}
                  onChange={(v) => setFilter({ ...filter, openOnly: v === '1' })} empty={false} />
        </Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="内容・物件" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>不具合を受け付ける</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current || !current.isOpen}
                onClick={() => setRepairing(current)}>補修工事を起こす</Button>
        <Button disabled={!canEdit || !current || !current.isOpen}
                onClick={() => setClosing(true)}>完了にする</Button>
        <Spacer />
        <CsvButton fileName="不具合受付" columns={DEFECT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={DEFECT_COLUMNS} rows={rows} rowKey="defectId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '対応中', value: `${rows.filter((r) => r.isOpen).length} 件` },
        { label: '期限超過', value: `${rows.filter((r) => r.isOverdue).length} 件` },
        { label: '無償 (保証内)', value: `${rows.filter((r) => r.isWarranty).length} 件` },
      ]} />

      {editing && <DefectDialog defect={editing} readOnly={!canEdit}
                                onClose={() => setEditing(null)} onSaved={list.reload} />}

      {repairing && <RepairDialog repair={{
        defectId: repairing.defectId,
        propertyId: repairing.propertyId,
        description: repairing.description,
        isChargeable: !repairing.isWarranty,
      }} onClose={() => setRepairing(null)}
                                  onSaved={() => { setMessage('補修工事を作成しました。補修工事の画面で申請してください。'); list.reload(); }} />}

      {closing && current && (
        <ConfirmDialog
          title="不具合の完了"
          message={`「${current.description}」を完了にします。`}
          okLabel="完了にする"
          onClose={() => setClosing(false)}
          onOk={async () => {
            await api.post(`/api/after/defects/${current.defectId}/close`, { closedDate: today() });
            setMessage(`${current.defectNo} を完了にしました。`);
            list.reload();
          }}
        />
      )}
    </>
  );
}

function DefectDialog({ defect, onClose, onSaved, readOnly }) {
  const { master, user } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    receivedDate: today(), receiveType: 'CALL', severity: 'MIDDLE', status: 'RECEIVED',
    receivedBy: user.userId, chargeUserId: user.userId, ...defect,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const properties = useAsync(() => api.get('/api/after/properties'), []);
  const warrantyTypes = master?.warrantyTypes ?? [];

  // 選んだ部位の保証が生きているかを、その場で確かめる
  const warranties = useAsync(
    () => (f.propertyId ? api.get('/api/after/warranties', { propertyId: f.propertyId }) : Promise.resolve([])),
    [f.propertyId]);

  const matched = (warranties.data ?? []).find((w) => w.warrantyTypeId === f.warrantyTypeId);
  const isWarranty = !!matched?.isValid;

  return (
    <EditDialog title={f.defectId ? `不具合 ${f.defectNo}` : '不具合の受付'}
                onClose={onClose} readOnly={readOnly} width={800}
                onSave={async () => { await api.post('/api/after/defects', f); onSaved(); }}>
      <Field label="物件" wide>
        <Select items={(properties.data ?? []).map((p) => ({
          value: p.propertyId, label: `${p.propertyNo} ${p.propertyName} (${p.ownerName})`,
        }))} value={f.propertyId} onChange={set('propertyId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="受付日"><DateInput value={f.receivedDate} onChange={set('receivedDate')} disabled={readOnly} /></Field>
      <Field label="受付方法"><CodeSelect table={codes.receiveTypes} value={f.receiveType} onChange={set('receiveType')} empty={false} disabled={readOnly} /></Field>
      <Field label="緊急度" hint="高=3日以内 / 中=14日以内 / 低=30日以内">
        <CodeSelect table={codes.severities} value={f.severity} onChange={set('severity')} empty={false} disabled={readOnly} />
      </Field>

      <Field label="部位"><TextInput value={f.partName} onChange={set('partName')} disabled={readOnly} /></Field>
      <Field label="保証区分" hint="該当する保証を選ぶと、有効かどうかを判定します。">
        <Select items={warrantyTypes} valueKey="warrantyTypeId" labelKey="warrantyName"
                value={f.warrantyTypeId} onChange={set('warrantyTypeId')} numeric disabled={readOnly} />
      </Field>
      <Field label="費用負担">
        <div className="input" style={{ background: '#f7f9fc', color: isWarranty ? 'var(--ok)' : undefined }}>
          {f.warrantyTypeId
            ? (isWarranty ? `無償 (保証内・${date(matched.endDate)} まで)` : '有償 (保証期間外)')
            : '(保証区分を選んでください)'}
        </div>
      </Field>

      <Field label="内容" wide><TextArea value={f.description} onChange={set('description')} rows={3} disabled={readOnly} /></Field>

      <Field label="状態"><CodeSelect table={codes.defectStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
      <Field label="対応期限" hint="空欄なら緊急度から自動で決まります。">
        <DateInput value={f.dueDate} onChange={set('dueDate')} disabled={readOnly} />
      </Field>
      <Field label="対応担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.chargeUserId}
                onChange={set('chargeUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 補修工事
 *======================================================================*/

const REPAIR_COLUMNS = [
  { key: 'repairNo', header: '工事番号', width: 110 },
  { key: 'orderDate', header: '発注日', width: 100, value: (r) => date(r.orderDate) },
  { key: 'propertyName', header: '物件', width: 200 },
  { key: 'ownerName', header: '所有者', width: 130 },
  { key: 'defectNo', header: '不具合', width: 120 },
  { key: 'description', header: '工事内容' },
  { key: 'subconName', header: '施工業者', width: 200 },
  { key: 'plannedDate', header: '施工予定', width: 100, value: (r) => date(r.plannedDate) },
  { key: 'completedDate', header: '完了日', width: 100, value: (r) => date(r.completedDate) },
  { key: 'chargeName', header: '費用', width: 110, tone: (r) => (r.isChargeable ? null : 'ok') },
  { key: 'costAmount', header: '原価', align: 'right', width: 110, value: (r) => yen(r.costAmount) },
  { key: 'billingAmount', header: '請求額', align: 'right', width: 110, value: (r) => yen(r.billingAmount) },
  {
    key: 'grossProfit', header: '粗利', align: 'right', width: 110,
    value: (r) => yen(r.grossProfit), tone: (r) => (r.grossProfit < 0 ? 'danger' : null),
  },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function RepairView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ status: null, openOnly: false });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [completing, setCompleting] = useState(null);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/after/repairs', applied), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.repairOrderId === selected) ?? null;
  const canEdit = session.canEdit('REPAIR');

  return (
    <>
      <PageHead title="補修工事"
                description="保証内なら無償、保証外なら有償です。完了すると不具合も完了になり、有償なら請求が起きます。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="状態">
          <CodeSelect table={codes.repairStatuses} value={filter.status}
                      onChange={(v) => setFilter({ ...filter, status: v })} />
        </Field>
        <Field label="絞り込み">
          <Select items={[{ value: '0', label: 'すべて' }, { value: '1', label: '未完了のみ' }]}
                  value={filter.openOnly ? '1' : '0'}
                  onChange={(v) => setFilter({ ...filter, openOnly: v === '1' })} empty={false} />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current || (current.status !== 'DRAFT' && current.status !== 'PENDING')}
                onClick={async () => {
                  const r = await api.post(`/api/after/repairs/${current.repairOrderId}/submit`);
                  setMessage(r.routed ? `${current.repairNo} を申請しました。` : `${current.repairNo} は承認済になりました。`);
                  list.reload();
                }}>申請する</Button>
        <Button disabled={!canEdit || !current || current.status === 'COMPLETED'}
                onClick={() => setCompleting(current)}>完了を記録する</Button>
        <Spacer />
        <CsvButton fileName="補修工事" columns={REPAIR_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={REPAIR_COLUMNS} rows={rows} rowKey="repairOrderId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '原価計', value: `${yen(rows.reduce((s, r) => s + r.costAmount, 0))} 円` },
        { label: '請求額計', value: `${yen(rows.reduce((s, r) => s + r.billingAmount, 0))} 円` },
        { label: '無償 (保証内)', value: `${rows.filter((r) => !r.isChargeable).length} 件` },
      ]} />

      {editing && <RepairDialog repair={editing} readOnly={!canEdit}
                                onClose={() => setEditing(null)} onSaved={list.reload} />}

      {completing && <CompleteRepairDialog repair={completing} onClose={() => setCompleting(null)}
                                           onDone={(invoiceId) => {
                                             setMessage(invoiceId
                                               ? '完了を記録しました。有償工事のため請求を作成しています。'
                                               : '完了を記録しました。');
                                             list.reload();
                                           }} />}
    </>
  );
}

function RepairDialog({ repair, onClose, onSaved, readOnly }) {
  const { master, user } = useSession();
  const [f, setF] = useState({
    orderDate: today(), status: 'DRAFT', estimateAmount: 0, costAmount: 0, billingAmount: 0,
    isChargeable: false, chargeUserId: user.userId, ...repair,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const properties = useAsync(() => api.get('/api/after/properties'), []);
  const subcons = (master?.partners ?? []).filter((p) => p.partnerType === 'SUBCON' || p.partnerType === 'SUPPLIER');

  return (
    <EditDialog title={f.repairOrderId ? `補修工事 ${f.repairNo}` : '補修工事の新規登録'}
                onClose={onClose} readOnly={readOnly} width={800}
                onSave={async () => { await api.post('/api/after/repairs', f); onSaved(); }}>
      <Field label="物件" wide>
        <Select items={(properties.data ?? []).map((p) => ({
          value: p.propertyId, label: `${p.propertyNo} ${p.propertyName} (${p.ownerName})`,
        }))} value={f.propertyId} onChange={set('propertyId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="工事内容" wide><TextArea value={f.description} onChange={set('description')} rows={2} disabled={readOnly} /></Field>
      <Field label="発注日"><DateInput value={f.orderDate} onChange={set('orderDate')} disabled={readOnly} /></Field>
      <Field label="施工業者">
        <Select items={subcons} valueKey="partnerId" labelKey="partnerName" value={f.subconId}
                onChange={set('subconId')} numeric disabled={readOnly} />
      </Field>
      <Field label="施工予定日"><DateInput value={f.plannedDate} onChange={set('plannedDate')} disabled={readOnly} /></Field>

      <div className="form-section">費用</div>
      <Field label="費用負担">
        <CheckBox checked={f.isChargeable} onChange={set('isChargeable')}
                  label="有償 (保証期間外)" disabled={readOnly} />
      </Field>
      <Field label="見積額"><NumberInput value={f.estimateAmount} onChange={set('estimateAmount')} disabled={readOnly} /></Field>
      <Field label="原価 (業者への支払)"><NumberInput value={f.costAmount} onChange={set('costAmount')} disabled={readOnly} /></Field>
      <Field label="請求額 (お客様へ)" hint="無償の場合は 0 円のままにします。">
        <NumberInput value={f.billingAmount} onChange={set('billingAmount')}
                     disabled={readOnly || !f.isChargeable} />
      </Field>
      <Field label="担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.chargeUserId}
                onChange={set('chargeUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function CompleteRepairDialog({ repair, onClose, onDone }) {
  const [completedDate, setCompletedDate] = useState(today());
  const [costAmount, setCostAmount] = useState(repair.costAmount ?? 0);

  return (
    <EditDialog title={`完了の記録 — ${repair.repairNo}`} onClose={onClose} width={560}
                saveLabel="記録する"
                onSave={async () => {
                  const r = await api.post(`/api/after/repairs/${repair.repairOrderId}/complete`,
                    { completedDate, costAmount });
                  onDone(r.invoiceId);
                }}>
      <Field label="工事内容" wide>
        <div className="input" style={{ background: '#f7f9fc' }}>{repair.description}</div>
      </Field>
      <Field label="完了日"><DateInput value={completedDate} onChange={setCompletedDate} /></Field>
      <Field label="確定原価"><NumberInput value={costAmount} onChange={setCostAmount} /></Field>
      {repair.isChargeable && repair.billingAmount > 0 ? (
        <Banner tone="info">
          有償工事のため、記録すると同時に {yen(repair.billingAmount)} 円の請求を作成します。
        </Banner>
      ) : (
        <Banner tone="info">無償 (保証内) の工事のため、請求は作成しません。</Banner>
      )}
    </EditDialog>
  );
}
