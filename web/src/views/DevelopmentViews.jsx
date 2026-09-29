/**
 * ② 大型モール開発事業の画面。
 *
 * 開発プロジェクト → 資金調達 → モール・区画 → テナント契約 → 売上報告・歩合賃料。
 * Windows 版の DevelopmentForms.cs と同じ機能。
 */

import { useState } from 'react';
import { api } from '../api/client.js';
import { useSession } from '../api/session.jsx';
import { useAsync } from '../lib/useAsync.js';
import { date, num, pct, thisYm, today, yen, ym } from '../lib/format.js';
import {
  Banner, Button, CheckBox, CodeSelect, CsvButton, DataGrid, DateInput, EditDialog, Field,
  Filters, Modal, NumberInput, PageHead, Select, Spacer, Status, Summary, Tabs, TextArea,
  TextInput, Toolbar,
} from '../components/ui.jsx';

function useCodes() {
  const { master } = useSession();
  return master?.codes ?? {};
}

/*========================================================================
 * 開発プロジェクト
 *======================================================================*/

const PROJECT_COLUMNS = [
  { key: 'projectNo', header: 'PJ番号', width: 130 },
  { key: 'projectName', header: 'プロジェクト名' },
  { key: 'prefecture', header: '都道府県', width: 90 },
  { key: 'siteArea', header: '敷地(㎡)', align: 'right', width: 100, value: (r) => num(r.siteArea, 0) },
  { key: 'leasableArea', header: '賃貸可能(㎡)', align: 'right', width: 110, value: (r) => num(r.leasableArea, 0) },
  { key: 'totalInvestment', header: '総投資額', align: 'right', width: 150, value: (r) => yen(r.totalInvestment) },
  { key: 'actualCost', header: '投資実績', align: 'right', width: 150, value: (r) => yen(r.actualCost) },
  {
    key: 'costRate', header: '消化率', align: 'right', width: 80,
    value: (r) => pct(r.costRate), tone: (r) => (r.costRate > 100 ? 'danger' : null),
  },
  { key: 'targetYield', header: '目標利回', align: 'right', width: 90, value: (r) => pct(r.targetYield, 2) },
  { key: 'plannedOpenDate', header: '開業予定', width: 100, value: (r) => date(r.plannedOpenDate) },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'managerUserName', header: '責任者', width: 100 },
];

const PROJECT_COST_COLUMNS = [
  { key: 'projectNo', header: 'PJ番号', width: 130 },
  { key: 'projectName', header: 'プロジェクト名' },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'totalInvestment', header: '総投資額', align: 'right', width: 150, value: (r) => yen(r.totalInvestment) },
  { key: 'actualCost', header: '投資実績', align: 'right', width: 150, value: (r) => yen(r.actualCost) },
  {
    key: 'remainingBudget', header: '残予算', align: 'right', width: 140,
    value: (r) => yen(r.remainingBudget), tone: (r) => (r.remainingBudget < 0 ? 'danger' : null),
  },
  { key: 'costRate', header: '消化率', align: 'right', width: 80, value: (r) => pct(r.costRate) },
  { key: 'fundingAmount', header: '調達額', align: 'right', width: 150, value: (r) => yen(r.fundingAmount) },
  { key: 'tenantCount', header: 'テナント', align: 'right', width: 80 },
  { key: 'monthlyRent', header: '月額賃料', align: 'right', width: 130, value: (r) => yen(r.monthlyRent) },
  { key: 'annualRent', header: '年間賃料', align: 'right', width: 140, value: (r) => yen(r.annualRent) },
];

export function DevProjectView() {
  const session = useSession();
  const codes = useCodes();
  const [tab, setTab] = useState('list');
  const [status, setStatus] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/development/projects', { status }), [status]);
  const costs = useAsync(() => api.get('/api/development/projects/costs'), []);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.devProjectId === selected) ?? null;
  const canEdit = session.canEdit('DEV_PROJECT');

  const open = async (row) => setDetail(await api.get(`/api/development/projects/${row.devProjectId}`));

  return (
    <>
      <PageHead title="開発プロジェクト"
                description="用地取得から開業までの段階と投資消化を管理します。金額が大きいため、承認は役員まで回ります。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'list', label: 'プロジェクト' },
        { key: 'cost', label: '投資消化状況' },
      ]} />

      {message && <Banner tone="ok">{message}</Banner>}

      {tab === 'list' ? (
        <>
          <Filters onSearch={list.reload}>
            <Field label="状態"><CodeSelect table={codes.devStatuses} value={status} onChange={setStatus} /></Field>
          </Filters>

          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
            <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
            <Button disabled={!current} onClick={() => open(current)}>段階・資金を見る</Button>
            <Button disabled={!canEdit || !current || (current.status !== 'PLAN' && current.status !== 'PENDING')}
                    onClick={async () => {
                      const r = await api.post(`/api/development/projects/${current.devProjectId}/submit`);
                      setMessage(r.routed ? `${current.projectNo} を申請しました。` : `${current.projectNo} は承認済になりました。`);
                      list.reload();
                    }}>申請する</Button>
            <Spacer />
            <CsvButton fileName="開発プロジェクト" columns={PROJECT_COLUMNS} rows={rows} />
          </Toolbar>

          <Status loading={list.loading} error={list.error} />

          <DataGrid columns={PROJECT_COLUMNS} rows={rows} rowKey="devProjectId"
                    selected={selected} onSelect={setSelected} onOpen={open} />

          <Summary items={[
            { label: '総投資額', value: `${yen(rows.reduce((s, r) => s + r.totalInvestment, 0))} 円` },
            { label: '投資実績', value: `${yen(rows.reduce((s, r) => s + r.actualCost, 0))} 円` },
          ]} />
        </>
      ) : (
        <>
          <Toolbar>
            <Spacer />
            <CsvButton fileName="投資消化状況" columns={PROJECT_COST_COLUMNS} rows={costs.data ?? []} />
          </Toolbar>
          <Status loading={costs.loading} error={costs.error} />
          <DataGrid columns={PROJECT_COST_COLUMNS} rows={costs.data ?? []} rowKey="devProjectId" />
          <p className="field-hint">
            年間賃料は現在のテナント契約の月額賃料を 12 倍したものです。目標 NOI と比べて、回収の見通しを見ます。
          </p>
        </>
      )}

      {editing && <ProjectDialog project={editing} readOnly={!canEdit}
                                 onClose={() => setEditing(null)} onSaved={list.reload} />}

      {detail && <ProjectDetailDialog project={detail} canEdit={canEdit}
                                      onClose={() => setDetail(null)}
                                      onChanged={async () => {
                                        setDetail(await api.get(`/api/development/projects/${detail.devProjectId}`));
                                        list.reload();
                                      }} />}
    </>
  );
}

function ProjectDialog({ project, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    status: 'PLAN', totalInvestment: 0, actualCost: 0, targetNoi: 0, ...project,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const yield_ = Number(f.totalInvestment ?? 0) === 0
    ? 0 : (100 * Number(f.targetNoi ?? 0)) / Number(f.totalInvestment);

  return (
    <EditDialog title={f.devProjectId ? `プロジェクト ${f.projectNo}` : 'プロジェクトの新規登録'}
                onClose={onClose} readOnly={readOnly} width={840}
                onSave={async () => { await api.post('/api/development/projects', f); onSaved(); }}>
      <Field label="プロジェクト名" wide><TextInput value={f.projectName} onChange={set('projectName')} disabled={readOnly} /></Field>
      <Field label="都道府県"><TextInput value={f.prefecture} onChange={set('prefecture')} disabled={readOnly} /></Field>
      <Field label="所在地" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>

      <div className="form-section">規模</div>
      <Field label="敷地面積 (㎡)"><NumberInput value={f.siteArea} onChange={set('siteArea')} step={0.01} disabled={readOnly} /></Field>
      <Field label="延床面積 (㎡)"><NumberInput value={f.totalFloorArea} onChange={set('totalFloorArea')} step={0.01} disabled={readOnly} /></Field>
      <Field label="賃貸可能面積 (㎡)"><NumberInput value={f.leasableArea} onChange={set('leasableArea')} step={0.01} disabled={readOnly} /></Field>

      <div className="form-section">投資・収支</div>
      <Field label="総投資額"><NumberInput value={f.totalInvestment} onChange={set('totalInvestment')} disabled={readOnly} /></Field>
      <Field label="投資実績"><NumberInput value={f.actualCost} onChange={set('actualCost')} disabled={readOnly} /></Field>
      <Field label="目標 NOI (年間)" hint="賃料収入から運営費を引いた額の見込み。">
        <NumberInput value={f.targetNoi} onChange={set('targetNoi')} disabled={readOnly} />
      </Field>
      <Field label="目標利回り">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{pct(yield_, 2)}</div>
      </Field>

      <div className="form-section">日程・体制</div>
      <Field label="開業予定日"><DateInput value={f.plannedOpenDate} onChange={set('plannedOpenDate')} disabled={readOnly} /></Field>
      <Field label="実開業日"><DateInput value={f.actualOpenDate} onChange={set('actualOpenDate')} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.devStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
      <Field label="責任者">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.managerUserId}
                onChange={set('managerUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="担当部門">
        <Select items={master?.departments} valueKey="departmentId" labelKey="departmentName"
                value={f.departmentId} onChange={set('departmentId')} numeric disabled={readOnly} />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function ProjectDetailDialog({ project, onClose, onChanged, canEdit }) {
  const [tab, setTab] = useState('phases');
  const [editingPhase, setEditingPhase] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const phases = project.phases ?? [];
  const fundings = project.fundings ?? [];

  return (
    <Modal title={`${project.projectNo} ${project.projectName}`} onClose={onClose} width={980}
           footer={<><Spacer /><Button onClick={onClose}>閉じる</Button></>}>
      {error && <Banner tone="error">{error.message}</Banner>}

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'phases', label: `開発段階 (${phases.length})` },
        { key: 'fundings', label: `資金調達 (${fundings.length})` },
      ]} />

      {tab === 'phases' ? (
        <>
          <Toolbar>
            <Button disabled={!canEdit || busy || phases.length > 0}
                    onClick={async () => {
                      setBusy(true); setError(null);
                      try {
                        await api.post(`/api/development/projects/${project.devProjectId}/standard-phases`);
                        await onChanged();
                      } catch (e) { setError(e); } finally { setBusy(false); }
                    }}>標準の開発段階を作る</Button>
            <Spacer />
            <span className="field-hint">
              投資実績 {yen(project.actualCost)} / 総投資額 {yen(project.totalInvestment)} 円
            </span>
          </Toolbar>

          <DataGrid
            rowKey="phaseId"
            columns={[
              { key: 'stepNo', header: '#', width: 40, align: 'center' },
              { key: 'phaseName', header: '段階', width: 160 },
              { key: 'plannedStart', header: '予定開始', width: 100, value: (r) => date(r.plannedStart) },
              { key: 'plannedEnd', header: '予定完了', width: 100, value: (r) => date(r.plannedEnd) },
              { key: 'actualEnd', header: '実完了', width: 100, value: (r) => date(r.actualEnd) },
              { key: 'budgetAmount', header: '予算', align: 'right', width: 150, value: (r) => yen(r.budgetAmount) },
              { key: 'actualAmount', header: '実績', align: 'right', width: 150, value: (r) => yen(r.actualAmount) },
              {
                key: 'variance', header: '差異', align: 'right', width: 130,
                value: (r) => yen(r.variance), tone: (r) => (r.variance < 0 ? 'danger' : null),
              },
              { key: 'progressRate', header: '進捗', align: 'right', width: 70, value: (r) => pct(r.progressRate, 0) },
              { key: 'statusName', header: '状態', width: 80, align: 'center' },
            ]}
            rows={phases}
            onOpen={(r) => canEdit && setEditingPhase(r)}
            emptyText="開発段階がありません。「標準の開発段階を作る」で 7 段階を作れます。"
            maxHeight={340}
          />
        </>
      ) : (
        <DataGrid
          rowKey="fundingId"
          columns={[
            { key: 'fundingTypeName', header: '種別', width: 80 },
            { key: 'partnerName', header: '調達先', width: 180 },
            { key: 'amount', header: '金額', align: 'right', width: 160, value: (r) => yen(r.amount) },
            { key: 'interestRate', header: '金利', align: 'right', width: 80, value: (r) => pct(100 * r.interestRate, 3) },
            { key: 'executeDate', header: '実行日', width: 100, value: (r) => date(r.executeDate) },
            { key: 'repayStartDate', header: '返済開始', width: 100, value: (r) => date(r.repayStartDate) },
            { key: 'repayMonths', header: '返済回数', align: 'right', width: 80 },
            { key: 'monthlyRepayment', header: '月次返済', align: 'right', width: 140, value: (r) => yen(r.monthlyRepayment) },
            { key: 'statusName', header: '状態', width: 80, align: 'center' },
          ]}
          rows={fundings}
          emptyText="資金調達の登録がありません。"
          maxHeight={340}
        />
      )}

      {editingPhase && (
        <PhaseDialog phase={editingPhase} onClose={() => setEditingPhase(null)} onSaved={onChanged} />
      )}
    </Modal>
  );
}

function PhaseDialog({ phase, onClose, onSaved }) {
  const codes = useCodes();
  const [f, setF] = useState({ ...phase });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={`開発段階 — ${f.phaseName}`} onClose={onClose} width={640}
                onSave={async () => { await api.post('/api/development/phases', f); await onSaved(); }}>
      <Field label="段階名" wide><TextInput value={f.phaseName} onChange={set('phaseName')} /></Field>
      <Field label="予定開始"><DateInput value={f.plannedStart} onChange={set('plannedStart')} /></Field>
      <Field label="予定完了"><DateInput value={f.plannedEnd} onChange={set('plannedEnd')} /></Field>
      <Field label="実開始"><DateInput value={f.actualStart} onChange={set('actualStart')} /></Field>
      <Field label="実完了"><DateInput value={f.actualEnd} onChange={set('actualEnd')} /></Field>
      <Field label="予算額"><NumberInput value={f.budgetAmount} onChange={set('budgetAmount')} /></Field>
      <Field label="実績額"><NumberInput value={f.actualAmount} onChange={set('actualAmount')} /></Field>
      <Field label="進捗率 (%)"><NumberInput value={f.progressRate} onChange={set('progressRate')} /></Field>
      <Field label="状態"><CodeSelect table={codes.phaseStatuses} value={f.status} onChange={set('status')} empty={false} /></Field>
      <Field label="備考" wide><TextArea value={f.note} onChange={set('note')} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 資金調達
 *======================================================================*/

const FUNDING_COLUMNS = [
  { key: 'projectName', header: 'プロジェクト' },
  { key: 'fundingTypeName', header: '種別', width: 80 },
  { key: 'partnerName', header: '調達先', width: 200 },
  { key: 'amount', header: '金額', align: 'right', width: 170, value: (r) => yen(r.amount) },
  { key: 'interestRate', header: '金利', align: 'right', width: 80, value: (r) => pct(100 * r.interestRate, 3) },
  { key: 'executeDate', header: '実行日', width: 100, value: (r) => date(r.executeDate) },
  { key: 'repayStartDate', header: '返済開始', width: 100, value: (r) => date(r.repayStartDate) },
  { key: 'repayMonths', header: '返済回数', align: 'right', width: 80 },
  { key: 'monthlyRepayment', header: '月次返済', align: 'right', width: 140, value: (r) => yen(r.monthlyRepayment) },
  { key: 'statusName', header: '状態', width: 80, align: 'center' },
];

export function FundingView() {
  const session = useSession();
  const [projectId, setProjectId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);

  const projects = useAsync(() => api.get('/api/development/projects'), []);
  const list = useAsync(() => api.get('/api/development/fundings', { projectId }), [projectId]);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.fundingId === selected) ?? null;
  const canEdit = session.canEdit('DEV_FUNDING');

  return (
    <>
      <PageHead title="資金調達"
                description="プロジェクトごとの借入・出資です。月次返済額は元利均等で概算します。" />

      <Filters onSearch={list.reload}>
        <Field label="プロジェクト">
          <Select items={projects.data ?? []} valueKey="devProjectId" labelKey="projectName"
                  value={projectId} onChange={setProjectId} numeric />
        </Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Spacer />
        <CsvButton fileName="資金調達" columns={FUNDING_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={FUNDING_COLUMNS} rows={rows} rowKey="fundingId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '調達額計', value: `${yen(rows.reduce((s, r) => s + r.amount, 0))} 円` },
        { label: '月次返済計', value: `${yen(rows.reduce((s, r) => s + r.monthlyRepayment, 0))} 円` },
      ]} />

      {editing && <FundingDialog funding={editing} projects={projects.data ?? []} readOnly={!canEdit}
                                 onClose={() => setEditing(null)} onSaved={list.reload} />}
    </>
  );
}

function FundingDialog({ funding, projects, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    fundingType: 'LOAN', status: 'PLAN', amount: 0, interestRate: 0.0125, repayMonths: 240, ...funding,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const repayment = useAsync(
    () => api.get('/api/development/fundings/repayment', {
      amount: f.amount, interestRate: f.interestRate, repayMonths: f.repayMonths,
    }),
    [f.amount, f.interestRate, f.repayMonths]);

  const banks = (master?.partners ?? []).filter((p) => p.partnerType === 'BANK' || p.partnerType === 'OTHER');

  return (
    <EditDialog title={f.fundingId ? '資金調達' : '資金調達の新規登録'} onClose={onClose}
                readOnly={readOnly} width={720}
                onSave={async () => { await api.post('/api/development/fundings', f); onSaved(); }}>
      <Field label="プロジェクト" wide>
        <Select items={projects} valueKey="devProjectId" labelKey="projectName" value={f.devProjectId}
                onChange={set('devProjectId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="種別"><CodeSelect table={codes.fundingTypes} value={f.fundingType} onChange={set('fundingType')} empty={false} disabled={readOnly} /></Field>
      <Field label="調達先">
        <Select items={banks} valueKey="partnerId" labelKey="partnerName" value={f.partnerId}
                onChange={set('partnerId')} numeric disabled={readOnly} />
      </Field>
      <Field label="金額"><NumberInput value={f.amount} onChange={set('amount')} disabled={readOnly} /></Field>
      <Field label="金利 (年率)" hint="0.0125 = 1.25%">
        <NumberInput value={f.interestRate} onChange={set('interestRate')} step={0.0001} disabled={readOnly} />
      </Field>
      <Field label="実行日"><DateInput value={f.executeDate} onChange={set('executeDate')} disabled={readOnly} /></Field>
      <Field label="返済開始日"><DateInput value={f.repayStartDate} onChange={set('repayStartDate')} disabled={readOnly} /></Field>
      <Field label="返済回数 (月)"><NumberInput value={f.repayMonths} onChange={set('repayMonths')} disabled={readOnly} /></Field>
      <Field label="月次返済額 (元利均等)">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>
          {yen(repayment.data?.monthlyRepayment)}
        </div>
      </Field>
      <Field label="状態"><CodeSelect table={codes.fundingStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
      <Field label="備考" wide><TextArea value={f.note} onChange={set('note')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * モール・区画
 *======================================================================*/

const MALL_COLUMNS = [
  { key: 'mallCode', header: 'コード', width: 80 },
  { key: 'mallName', header: 'モール名' },
  { key: 'address', header: '所在地' },
  { key: 'openDate', header: '開業日', width: 100, value: (r) => date(r.openDate) },
  { key: 'floorCount', header: '階数', align: 'right', width: 60 },
  { key: 'leasableArea', header: '賃貸可能(㎡)', align: 'right', width: 110, value: (r) => num(r.leasableArea, 0) },
  { key: 'parkingCount', header: '駐車場', align: 'right', width: 80 },
  { key: 'unitCount', header: '区画', align: 'right', width: 70 },
  { key: 'occupiedCount', header: '入居', align: 'right', width: 70 },
  {
    key: 'occupancyRate', header: '稼働率', align: 'right', width: 80,
    value: (r) => pct(r.occupancyRate), tone: (r) => (r.occupancyRate < 80 ? 'warn' : 'ok'),
  },
  { key: 'monthlyRent', header: '月額賃料', align: 'right', width: 140, value: (r) => yen(r.monthlyRent) },
];

const UNIT_COLUMNS = [
  { key: 'mallName', header: 'モール', width: 160 },
  { key: 'unitCode', header: '区画コード', width: 100 },
  { key: 'unitName', header: '区画名' },
  { key: 'floorNo', header: '階', width: 50, align: 'center' },
  { key: 'area', header: '面積(㎡)', align: 'right', width: 90, value: (r) => num(r.area, 1) },
  { key: 'categoryName', header: '業種', width: 100 },
  { key: 'baseRentPerSqm', header: '㎡単価', align: 'right', width: 90, value: (r) => yen(r.baseRentPerSqm) },
  { key: 'standardRent', header: '標準賃料', align: 'right', width: 130, value: (r) => yen(r.standardRent) },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'shopName', header: '入居店舗' },
];

export function MallView() {
  const session = useSession();
  const codes = useCodes();
  const [tab, setTab] = useState('malls');
  const [filter, setFilter] = useState({ mallId: null, status: null });
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);

  const malls = useAsync(() => api.get('/api/development/malls'), []);
  const units = useAsync(() => api.get('/api/development/units', filter), [filter]);

  const rows = units.data ?? [];
  const current = rows.find((r) => r.unitId === selected) ?? null;
  const canEdit = session.canEdit('MALL');

  return (
    <>
      <PageHead title="モール・区画"
                description="モールごとの稼働率と、テナント区画の一覧です。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'malls', label: 'モール' },
        { key: 'units', label: 'テナント区画' },
      ]} />

      {tab === 'malls' ? (
        <>
          <Toolbar>
            <Spacer />
            <CsvButton fileName="モール" columns={MALL_COLUMNS} rows={malls.data ?? []} />
          </Toolbar>
          <Status loading={malls.loading} error={malls.error} />
          <DataGrid columns={MALL_COLUMNS} rows={malls.data ?? []} rowKey="mallId" />
        </>
      ) : (
        <>
          <Filters onSearch={units.reload}>
            <Field label="モール">
              <Select items={malls.data ?? []} valueKey="mallId" labelKey="mallName"
                      value={filter.mallId} onChange={(v) => setFilter({ ...filter, mallId: v })} numeric />
            </Field>
            <Field label="状態">
              <CodeSelect table={codes.unitStatuses} value={filter.status}
                          onChange={(v) => setFilter({ ...filter, status: v })} />
            </Field>
          </Filters>

          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>区画を追加</Button>
            <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
            <Spacer />
            <CsvButton fileName="テナント区画" columns={UNIT_COLUMNS} rows={rows} />
          </Toolbar>

          <Status loading={units.loading} error={units.error} />

          <DataGrid columns={UNIT_COLUMNS} rows={rows} rowKey="unitId"
                    selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

          <Summary items={[
            { label: '区画数', value: `${rows.length} 件` },
            { label: '入居中', value: `${rows.filter((r) => r.status === 'OCCUPIED').length} 件` },
            { label: '標準賃料計', value: `${yen(rows.reduce((s, r) => s + r.standardRent, 0))} 円` },
          ]} />
        </>
      )}

      {editing && <UnitDialog unit={editing} malls={malls.data ?? []} readOnly={!canEdit}
                              onClose={() => setEditing(null)} onSaved={units.reload} />}
    </>
  );
}

function UnitDialog({ unit, malls, onClose, onSaved, readOnly }) {
  const codes = useCodes();
  const [f, setF] = useState({ status: 'VACANT', area: 0, baseRentPerSqm: 0, ...unit });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const standardRent = Math.round(Number(f.area ?? 0) * Number(f.baseRentPerSqm ?? 0));

  return (
    <EditDialog title={f.unitId ? `区画 ${f.unitCode}` : '区画の追加'} onClose={onClose}
                readOnly={readOnly} width={700}
                onSave={async () => { await api.post('/api/development/units', f); onSaved(); }}>
      <Field label="モール">
        <Select items={malls} valueKey="mallId" labelKey="mallName" value={f.mallId}
                onChange={set('mallId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="区画コード"><TextInput value={f.unitCode} onChange={set('unitCode')} disabled={readOnly} /></Field>
      <Field label="区画名" wide><TextInput value={f.unitName} onChange={set('unitName')} disabled={readOnly} /></Field>
      <Field label="階"><TextInput value={f.floorNo} onChange={set('floorNo')} disabled={readOnly} /></Field>
      <Field label="面積 (㎡)"><NumberInput value={f.area} onChange={set('area')} step={0.01} disabled={readOnly} /></Field>
      <Field label="業種"><TextInput value={f.categoryName} onChange={set('categoryName')} disabled={readOnly} /></Field>
      <Field label="㎡単価"><NumberInput value={f.baseRentPerSqm} onChange={set('baseRentPerSqm')} disabled={readOnly} /></Field>
      <Field label="標準賃料 (面積×単価)">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(standardRent)}</div>
      </Field>
      <Field label="状態"><CodeSelect table={codes.unitStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * テナント契約
 *======================================================================*/

const TENANT_COLUMNS = [
  { key: 'contractNo', header: '契約番号', width: 130 },
  { key: 'mallName', header: 'モール', width: 160 },
  { key: 'unitCode', header: '区画', width: 90 },
  { key: 'shopName', header: '店舗名' },
  { key: 'partnerName', header: 'テナント', width: 200 },
  { key: 'startDate', header: '開始', width: 100, value: (r) => date(r.startDate) },
  { key: 'endDate', header: '終了', width: 100, value: (r) => date(r.endDate) },
  { key: 'baseRent', header: '基本賃料', align: 'right', width: 130, value: (r) => yen(r.baseRent) },
  { key: 'commonFee', header: '共益費', align: 'right', width: 120, value: (r) => yen(r.commonFee) },
  { key: 'monthlyTotal', header: '月額計', align: 'right', width: 130, value: (r) => yen(r.monthlyTotal) },
  {
    key: 'salesRatePct', header: '歩合', align: 'right', width: 70,
    value: (r) => (r.isPercentageRent ? pct(r.salesRatePct) : ''),
  },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function TenantView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ mallId: null, status: null, keyword: '' });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [terminating, setTerminating] = useState(null);
  const [message, setMessage] = useState(null);

  const malls = useAsync(() => api.get('/api/development/malls'), []);
  const list = useAsync(() => api.get('/api/development/tenants', applied), [applied]);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.tenantContractId === selected) ?? null;
  const canEdit = session.canEdit('TENANT');

  return (
    <>
      <PageHead title="テナント契約"
                description="定期建物賃貸借です。売上歩合がある契約は、売上報告に応じて賃料が変わります。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="モール">
          <Select items={malls.data ?? []} valueKey="mallId" labelKey="mallName"
                  value={filter.mallId} onChange={(v) => setFilter({ ...filter, mallId: v })} numeric />
        </Field>
        <Field label="状態">
          <CodeSelect table={codes.tenantStatuses} value={filter.status}
                      onChange={(v) => setFilter({ ...filter, status: v })} />
        </Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="店舗名・テナント" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current || (current.status !== 'DRAFT' && current.status !== 'PENDING')}
                onClick={async () => {
                  const r = await api.post(`/api/development/tenants/${current.tenantContractId}/submit`);
                  setMessage(r.routed ? `${current.contractNo} を申請しました。` : `${current.contractNo} は承認済になりました。`);
                  list.reload();
                }}>申請する</Button>
        <Button disabled={!canEdit}
                onClick={async () => {
                  const r = await api.post('/api/development/tenants/activate', {});
                  setMessage(`開始日を過ぎた契約 ${r.activated} 件を入居中にしました。`);
                  list.reload();
                }}>開始日到来分を入居中にする</Button>
        <Button kind="danger" disabled={!canEdit || !current || current.status !== 'ACTIVE'}
                onClick={() => setTerminating(current)}>解約する</Button>
        <Spacer />
        <CsvButton fileName="テナント契約" columns={TENANT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={TENANT_COLUMNS} rows={rows} rowKey="tenantContractId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '契約数', value: `${rows.length} 件` },
        { label: '月額賃料計', value: `${yen(rows.reduce((s, r) => s + r.monthlyTotal, 0))} 円` },
      ]} />

      {editing && <TenantDialog contract={editing} readOnly={!canEdit}
                                onClose={() => setEditing(null)} onSaved={list.reload} />}

      {terminating && (
        <TerminateTenantDialog contract={terminating} onClose={() => setTerminating(null)}
                               onDone={() => { setMessage(`${terminating.contractNo} を解約しました。`); list.reload(); }} />
      )}
    </>
  );
}

function TenantDialog({ contract, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    contractDate: today(), status: 'DRAFT', baseRent: 0, commonFee: 0,
    isPercentageRent: false, salesRatePct: 0, minGuaranteeRent: 0,
    depositAmount: 0, keyMoney: 0, ...contract,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const units = useAsync(() => api.get('/api/development/units'), []);
  const tenants = (master?.partners ?? []).filter((p) => p.partnerType === 'TENANT' || p.partnerType === 'CUSTOMER');

  return (
    <EditDialog title={f.tenantContractId ? `テナント契約 ${f.contractNo}` : 'テナント契約の新規登録'}
                onClose={onClose} readOnly={readOnly} width={860}
                onSave={async () => { await api.post('/api/development/tenants', f); onSaved(); }}>
      <Field label="区画" wide>
        <Select items={(units.data ?? []).map((u) => ({
          value: u.unitId, label: `${u.mallName} ${u.unitCode} ${u.unitName} (${u.statusName})`,
        }))} value={f.unitId} onChange={set('unitId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="テナント">
        <Select items={tenants} valueKey="partnerId" labelKey="partnerName" value={f.partnerId}
                onChange={set('partnerId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="店舗名" wide><TextInput value={f.shopName} onChange={set('shopName')} disabled={readOnly} /></Field>

      <div className="form-section">契約期間</div>
      <Field label="契約日"><DateInput value={f.contractDate} onChange={set('contractDate')} disabled={readOnly} /></Field>
      <Field label="開始日"><DateInput value={f.startDate} onChange={set('startDate')} disabled={readOnly} /></Field>
      <Field label="終了日"><DateInput value={f.endDate} onChange={set('endDate')} disabled={readOnly} /></Field>
      <Field label="開店日"><DateInput value={f.openDate} onChange={set('openDate')} disabled={readOnly} /></Field>

      <div className="form-section">賃料</div>
      <Field label="基本賃料 (月)"><NumberInput value={f.baseRent} onChange={set('baseRent')} disabled={readOnly} /></Field>
      <Field label="共益費 (月)"><NumberInput value={f.commonFee} onChange={set('commonFee')} disabled={readOnly} /></Field>
      <Field label="歩合賃料">
        <CheckBox checked={f.isPercentageRent} onChange={set('isPercentageRent')} label="売上歩合あり" disabled={readOnly} />
      </Field>
      <Field label="歩合率 (%)" hint="売上に対する割合。基本賃料と比べて高いほうが賃料になります。">
        <NumberInput value={f.salesRatePct} onChange={set('salesRatePct')} step={0.1}
                     disabled={readOnly || !f.isPercentageRent} />
      </Field>
      <Field label="最低保証賃料">
        <NumberInput value={f.minGuaranteeRent} onChange={set('minGuaranteeRent')}
                     disabled={readOnly || !f.isPercentageRent} />
      </Field>

      <div className="form-section">一時金</div>
      <Field label="保証金"><NumberInput value={f.depositAmount} onChange={set('depositAmount')} disabled={readOnly} /></Field>
      <Field label="礼金"><NumberInput value={f.keyMoney} onChange={set('keyMoney')} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.tenantStatuses} value={f.status} onChange={set('status')} empty={false} disabled /></Field>

      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function TerminateTenantDialog({ contract, onClose, onDone }) {
  const [terminateDate, setTerminateDate] = useState(today());

  return (
    <EditDialog title={`解約 — ${contract.contractNo}`} onClose={onClose} width={480} saveLabel="解約する"
                onSave={async () => {
                  await api.post(`/api/development/tenants/${contract.tenantContractId}/terminate`, { terminateDate });
                  onDone();
                }}>
      <Banner tone="warn">解約すると、区画は空区画に戻ります。</Banner>
      <Field label="解約日" wide><DateInput value={terminateDate} onChange={setTerminateDate} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * テナント売上・歩合賃料
 *======================================================================*/

const SALES_COLUMNS = [
  { key: 'salesYmDisplay', header: '対象年月', width: 100 },
  { key: 'unitCode', header: '区画', width: 90 },
  { key: 'shopName', header: '店舗名' },
  { key: 'salesAmount', header: '報告売上', align: 'right', width: 150, value: (r) => yen(r.salesAmount) },
  { key: 'rentAmount', header: '当月賃料', align: 'right', width: 140, value: (r) => yen(r.rentAmount) },
  { key: 'reportedDate', header: '報告日', width: 100, value: (r) => date(r.reportedDate) },
  {
    key: 'invoiceId', header: '請求', width: 80, align: 'center',
    value: (r) => (r.invoiceId ? '作成済' : '未作成'),
    tone: (r) => (r.invoiceId ? 'ok' : 'weak'),
  },
  { key: 'note', header: '備考' },
];

export function TenantSalesView() {
  const session = useSession();
  const [salesYm, setSalesYm] = useState(thisYm());
  const [applied, setApplied] = useState(salesYm);
  const [reporting, setReporting] = useState(null);
  const [billing, setBilling] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/development/tenant-sales', { salesYm: applied }), [applied]);
  const rows = list.data ?? [];
  const canEdit = session.canEdit('TENANT_SALES');

  return (
    <>
      <PageHead title="テナント売上・歩合賃料"
                description="テナントからの売上報告を登録します。歩合契約はここで当月賃料が決まります。" />

      <Filters onSearch={() => setApplied(salesYm)}>
        <Field label="対象年月 (YYYYMM)">
          <TextInput value={salesYm} onChange={setSalesYm} maxLength={6} placeholder="202609" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setReporting({})}>売上を報告する</Button>
        <Button disabled={!canEdit} onClick={() => setBilling(true)}>当月の賃料請求を作る</Button>
        <Spacer />
        <CsvButton fileName={`テナント売上_${applied}`} columns={SALES_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={SALES_COLUMNS} rows={rows} rowKey="salesId"
                onOpen={(r) => canEdit && setReporting(r)}
                emptyText={`${ym(applied)} の売上報告がありません。`} />

      <Summary items={[
        { label: '報告売上計', value: `${yen(rows.reduce((s, r) => s + r.salesAmount, 0))} 円` },
        { label: '当月賃料計', value: `${yen(rows.reduce((s, r) => s + r.rentAmount, 0))} 円` },
      ]} />

      {reporting && <SalesReportDialog sales={reporting} defaultYm={applied}
                                       onClose={() => setReporting(null)}
                                       onDone={(rent) => {
                                         setMessage(`当月賃料は ${yen(rent)} 円になりました。`);
                                         list.reload();
                                       }} />}

      {billing && <BillingDialog billingYm={applied} onClose={() => setBilling(false)}
                                 onDone={(created) => {
                                   setMessage(`${created} 件の賃料請求を作成しました。`);
                                   list.reload();
                                 }} />}
    </>
  );
}

function SalesReportDialog({ sales, defaultYm, onClose, onDone }) {
  const [f, setF] = useState({
    salesYm: defaultYm, reportedDate: today(), salesAmount: 0, ...sales,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const contracts = useAsync(() => api.get('/api/development/tenants', { status: 'ACTIVE' }), []);

  return (
    <EditDialog title="売上報告" onClose={onClose} width={620} saveLabel="報告する"
                onSave={async () => {
                  const r = await api.post('/api/development/tenant-sales', f);
                  onDone(r.rent);
                }}>
      <Field label="テナント契約" wide>
        <Select items={(contracts.data ?? []).map((c) => ({
          value: c.tenantContractId, label: `${c.unitCode} ${c.shopName}${c.isPercentageRent ? ` (歩合 ${c.salesRatePct}%)` : ''}`,
        }))} value={f.tenantContractId} onChange={set('tenantContractId')} numeric empty={false} />
      </Field>
      <Field label="対象年月 (YYYYMM)"><TextInput value={f.salesYm} onChange={set('salesYm')} maxLength={6} /></Field>
      <Field label="報告日"><DateInput value={f.reportedDate} onChange={set('reportedDate')} /></Field>
      <Field label="報告売上"><NumberInput value={f.salesAmount} onChange={set('salesAmount')} /></Field>
      <Banner tone="info">
        歩合契約は「売上 × 歩合率」と「基本賃料」を比べて高いほうが当月賃料になります。
        最低保証賃料が設定されている場合は、それを下回りません。
      </Banner>
    </EditDialog>
  );
}

function BillingDialog({ billingYm, onClose, onDone }) {
  const [f, setF] = useState({ billingYm, invoiceDate: today() });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title="テナント賃料の月次請求" onClose={onClose} width={520} saveLabel="作成する"
                onSave={async () => {
                  const r = await api.post('/api/development/tenant-invoices', f);
                  onDone(r.created);
                }}>
      <Field label="対象年月 (YYYYMM)"><TextInput value={f.billingYm} onChange={set('billingYm')} maxLength={6} /></Field>
      <Field label="請求日"><DateInput value={f.invoiceDate} onChange={set('invoiceDate')} /></Field>
      <Banner tone="info">
        入居中の契約について、当月分の賃料請求をまとめて作ります。
        同じ年月の請求が既にある契約は飛ばすので、何度実行しても二重にはなりません。
      </Banner>
    </EditDialog>
  );
}
