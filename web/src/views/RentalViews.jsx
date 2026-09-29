/**
 * ③ 賃貸事業の画面。
 *
 * 物件・部屋 → 入居申込・審査 → 賃貸借契約 → 月次賃料請求 → 解約・敷金精算。
 * Windows 版の RentalForms.cs と同じ機能。
 */

import { useState } from 'react';
import { api } from '../api/client.js';
import { useSession } from '../api/session.jsx';
import { useAsync } from '../lib/useAsync.js';
import { date, num, pct, thisYm, today, yen, ym } from '../lib/format.js';
import {
  Banner, Button, CodeSelect, CsvButton, DataGrid, DateInput, EditDialog, Field, Filters,
  NumberInput, PageHead, Select, Spacer, Status, Summary, Tabs, TextArea, TextInput, Toolbar,
} from '../components/ui.jsx';

function useCodes() {
  const { master } = useSession();
  return master?.codes ?? {};
}

/*========================================================================
 * 賃貸物件・部屋
 *======================================================================*/

const BUILDING_COLUMNS = [
  { key: 'buildingCode', header: 'コード', width: 80 },
  { key: 'buildingName', header: '物件名' },
  { key: 'address', header: '所在地' },
  { key: 'buildingTypeName', header: '種別', width: 100 },
  { key: 'structureName', header: '構造', width: 100 },
  { key: 'builtYear', header: '築年', align: 'right', width: 70 },
  { key: 'roomCount', header: '戸数', align: 'right', width: 60 },
  { key: 'occupiedCount', header: '入居', align: 'right', width: 60 },
  { key: 'vacantCount', header: '空室', align: 'right', width: 60, tone: (r) => (r.vacantCount > 0 ? 'warn' : null) },
  {
    key: 'occupancyRate', header: '入居率', align: 'right', width: 80,
    value: (r) => pct(r.occupancyRate), tone: (r) => (r.occupancyRate < 90 ? 'warn' : 'ok'),
  },
  { key: 'monthlyRentTotal', header: '月額賃料', align: 'right', width: 120, value: (r) => yen(r.monthlyRentTotal) },
  {
    key: 'vacancyLoss', header: '空室損', align: 'right', width: 120,
    value: (r) => yen(r.vacancyLoss), tone: (r) => (r.vacancyLoss > 0 ? 'warn' : null),
  },
  { key: 'manageTypeName', header: '管理形態', width: 100 },
  { key: 'managerUserName', header: '管理担当', width: 100 },
];

const ROOM_COLUMNS = [
  { key: 'buildingName', header: '物件', width: 180 },
  { key: 'roomNo', header: '部屋', width: 80 },
  { key: 'floorPlan', header: '間取', width: 80 },
  { key: 'area', header: '面積(㎡)', align: 'right', width: 90, value: (r) => num(r.area, 1) },
  { key: 'floorNo', header: '階', width: 50, align: 'center' },
  { key: 'rent', header: '賃料', align: 'right', width: 100, value: (r) => yen(r.rent) },
  { key: 'commonFee', header: '共益費', align: 'right', width: 90, value: (r) => yen(r.commonFee) },
  { key: 'parkingFee', header: '駐車場', align: 'right', width: 90, value: (r) => yen(r.parkingFee) },
  { key: 'monthlyTotal', header: '月額計', align: 'right', width: 110, value: (r) => yen(r.monthlyTotal) },
  { key: 'depositMonths', header: '敷金(月)', align: 'right', width: 80 },
  { key: 'keyMoneyMonths', header: '礼金(月)', align: 'right', width: 80 },
  {
    key: 'statusName', header: '状態', width: 90, align: 'center',
    tone: (r) => (r.status === 'VACANT' ? 'warn' : null),
  },
  { key: 'tenantName', header: '入居者', width: 140 },
];

export function BuildingView() {
  const session = useSession();
  const codes = useCodes();
  const [tab, setTab] = useState('buildings');
  const [filter, setFilter] = useState({ buildingId: null, status: null });
  const [selectedBuilding, setSelectedBuilding] = useState(null);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [editingBuilding, setEditingBuilding] = useState(null);
  const [editingRoom, setEditingRoom] = useState(null);

  const buildings = useAsync(() => api.get('/api/rental/buildings'), []);
  const rooms = useAsync(() => api.get('/api/rental/rooms', filter), [filter]);

  const buildingRows = buildings.data ?? [];
  const roomRows = rooms.data ?? [];
  const currentBuilding = buildingRows.find((r) => r.buildingId === selectedBuilding) ?? null;
  const currentRoom = roomRows.find((r) => r.roomId === selectedRoom) ?? null;
  const canEdit = session.canEdit('BUILDING');

  return (
    <>
      <PageHead title="賃貸物件・部屋"
                description="物件ごとの入居率と空室損を見ます。空室損は「満室想定 − 現在の賃料収入」です。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'buildings', label: '物件' },
        { key: 'rooms', label: '部屋' },
      ]} />

      {tab === 'buildings' ? (
        <>
          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setEditingBuilding({})}>新規登録</Button>
            <Button disabled={!currentBuilding} onClick={() => setEditingBuilding(currentBuilding)}>編集</Button>
            <Spacer />
            <CsvButton fileName="賃貸物件" columns={BUILDING_COLUMNS} rows={buildingRows} />
          </Toolbar>

          <Status loading={buildings.loading} error={buildings.error} />

          <DataGrid columns={BUILDING_COLUMNS} rows={buildingRows} rowKey="buildingId"
                    selected={selectedBuilding} onSelect={setSelectedBuilding}
                    onOpen={(r) => setEditingBuilding(r)} />

          <Summary items={[
            { label: '総戸数', value: `${buildingRows.reduce((s, r) => s + r.roomCount, 0)} 戸` },
            { label: '入居中', value: `${buildingRows.reduce((s, r) => s + r.occupiedCount, 0)} 戸` },
            { label: '月額賃料計', value: `${yen(buildingRows.reduce((s, r) => s + r.monthlyRentTotal, 0))} 円` },
            { label: '空室損計', value: `${yen(buildingRows.reduce((s, r) => s + r.vacancyLoss, 0))} 円` },
          ]} />
        </>
      ) : (
        <>
          <Filters onSearch={rooms.reload}>
            <Field label="物件">
              <Select items={buildingRows} valueKey="buildingId" labelKey="buildingName"
                      value={filter.buildingId} onChange={(v) => setFilter({ ...filter, buildingId: v })} numeric />
            </Field>
            <Field label="状態">
              <CodeSelect table={codes.roomStatuses} value={filter.status}
                          onChange={(v) => setFilter({ ...filter, status: v })} />
            </Field>
          </Filters>

          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setEditingRoom({})}>部屋を追加</Button>
            <Button disabled={!currentRoom} onClick={() => setEditingRoom(currentRoom)}>編集</Button>
            <Spacer />
            <CsvButton fileName="賃貸部屋" columns={ROOM_COLUMNS} rows={roomRows} />
          </Toolbar>

          <Status loading={rooms.loading} error={rooms.error} />

          <DataGrid columns={ROOM_COLUMNS} rows={roomRows} rowKey="roomId"
                    selected={selectedRoom} onSelect={setSelectedRoom} onOpen={(r) => setEditingRoom(r)} />

          <Summary items={[
            { label: '部屋数', value: `${roomRows.length} 室` },
            { label: '空室', value: `${roomRows.filter((r) => r.status === 'VACANT').length} 室` },
            { label: '月額計', value: `${yen(roomRows.reduce((s, r) => s + r.monthlyTotal, 0))} 円` },
          ]} />
        </>
      )}

      {editingBuilding && (
        <BuildingDialog building={editingBuilding} readOnly={!canEdit}
                        onClose={() => setEditingBuilding(null)} onSaved={buildings.reload} />
      )}

      {editingRoom && (
        <RoomDialog room={editingRoom} buildings={buildingRows} readOnly={!canEdit}
                    onClose={() => setEditingRoom(null)}
                    onSaved={() => { rooms.reload(); buildings.reload(); }} />
      )}
    </>
  );
}

function BuildingDialog({ building, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({ buildingType: 'APARTMENT', manageType: 'OWNED', isActive: true, ...building });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const owners = (master?.partners ?? []).filter((p) => p.partnerType === 'OWNER' || p.partnerType === 'CUSTOMER');

  return (
    <EditDialog title={f.buildingId ? `賃貸物件 ${f.buildingCode}` : '賃貸物件の新規登録'}
                onClose={onClose} readOnly={readOnly} width={760}
                onSave={async () => { await api.post('/api/rental/buildings', f); onSaved(); }}>
      <Field label="コード"><TextInput value={f.buildingCode} onChange={set('buildingCode')} disabled={readOnly} maxLength={20} /></Field>
      <Field label="物件名" wide><TextInput value={f.buildingName} onChange={set('buildingName')} disabled={readOnly} /></Field>
      <Field label="所在地" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>
      <Field label="種別"><CodeSelect table={codes.buildingTypes} value={f.buildingType} onChange={set('buildingType')} empty={false} disabled={readOnly} /></Field>
      <Field label="構造"><TextInput value={f.structureName} onChange={set('structureName')} disabled={readOnly} /></Field>
      <Field label="築年"><NumberInput value={f.builtYear} onChange={set('builtYear')} disabled={readOnly} /></Field>
      <Field label="管理形態"><CodeSelect table={codes.manageTypes} value={f.manageType} onChange={set('manageType')} empty={false} disabled={readOnly} /></Field>
      <Field label="オーナー" hint="自社保有なら空欄のままで結構です。">
        <Select items={owners} valueKey="partnerId" labelKey="partnerName" value={f.ownerPartnerId}
                onChange={set('ownerPartnerId')} numeric disabled={readOnly} />
      </Field>
      <Field label="管理担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.managerUserId}
                onChange={set('managerUserId')} numeric disabled={readOnly} />
      </Field>
    </EditDialog>
  );
}

function RoomDialog({ room, buildings, onClose, onSaved, readOnly }) {
  const codes = useCodes();
  const [f, setF] = useState({
    status: 'VACANT', rent: 0, commonFee: 0, parkingFee: 0, depositMonths: 1, keyMoneyMonths: 1, ...room,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const total = Number(f.rent ?? 0) + Number(f.commonFee ?? 0) + Number(f.parkingFee ?? 0);

  return (
    <EditDialog title={f.roomId ? `部屋 ${f.roomNo}` : '部屋の追加'} onClose={onClose}
                readOnly={readOnly} width={720}
                onSave={async () => { await api.post('/api/rental/rooms', f); onSaved(); }}>
      <Field label="物件">
        <Select items={buildings} valueKey="buildingId" labelKey="buildingName" value={f.buildingId}
                onChange={set('buildingId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="部屋番号"><TextInput value={f.roomNo} onChange={set('roomNo')} disabled={readOnly} /></Field>
      <Field label="間取"><TextInput value={f.floorPlan} onChange={set('floorPlan')} disabled={readOnly} /></Field>
      <Field label="面積 (㎡)"><NumberInput value={f.area} onChange={set('area')} step={0.01} disabled={readOnly} /></Field>
      <Field label="階"><NumberInput value={f.floorNo} onChange={set('floorNo')} disabled={readOnly} /></Field>

      <div className="form-section">賃料 (住宅家賃は非課税、駐車場は課税)</div>
      <Field label="賃料"><NumberInput value={f.rent} onChange={set('rent')} disabled={readOnly} /></Field>
      <Field label="共益費"><NumberInput value={f.commonFee} onChange={set('commonFee')} disabled={readOnly} /></Field>
      <Field label="駐車場代"><NumberInput value={f.parkingFee} onChange={set('parkingFee')} disabled={readOnly} /></Field>
      <Field label="月額合計">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(total)}</div>
      </Field>
      <Field label="敷金 (か月)"><NumberInput value={f.depositMonths} onChange={set('depositMonths')} step={0.5} disabled={readOnly} /></Field>
      <Field label="礼金 (か月)"><NumberInput value={f.keyMoneyMonths} onChange={set('keyMoneyMonths')} step={0.5} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.roomStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 入居申込・審査
 *======================================================================*/

const APPLICATION_COLUMNS = [
  { key: 'applicationNo', header: '申込番号', width: 120 },
  { key: 'applicationDate', header: '申込日', width: 100, value: (r) => date(r.applicationDate) },
  { key: 'buildingName', header: '物件', width: 180 },
  { key: 'roomNo', header: '部屋', width: 70 },
  { key: 'applicantName', header: '申込者', width: 140 },
  { key: 'occupation', header: '職業', width: 110 },
  { key: 'annualIncome', header: '年収', align: 'right', width: 120, value: (r) => yen(r.annualIncome) },
  { key: 'roomRent', header: '賃料', align: 'right', width: 100, value: (r) => yen(r.roomRent) },
  {
    key: 'rentBurdenRate', header: '負担率', align: 'right', width: 80,
    value: (r) => pct(r.rentBurdenRate),
    tone: (r) => (r.rentBurdenRate > 33 ? 'danger' : r.rentBurdenRate > 30 ? 'warn' : 'ok'),
  },
  { key: 'guaranteeCompanyName', header: '保証会社', width: 170 },
  { key: 'desiredMoveIn', header: '入居希望', width: 100, value: (r) => date(r.desiredMoveIn) },
  {
    key: 'screeningResultName', header: '審査', width: 80, align: 'center',
    tone: (r) => (r.screeningResult === 'REJECTED' ? 'danger'
      : r.screeningResult === 'PASSED' ? 'ok' : 'weak'),
  },
  { key: 'staffUserName', header: '担当', width: 100 },
];

export function RentalApplicationView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ screeningResult: null, buildingId: null });
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [screening, setScreening] = useState(null);
  const [toLease, setToLease] = useState(null);
  const [message, setMessage] = useState(null);

  const buildings = useAsync(() => api.get('/api/rental/buildings'), []);
  const list = useAsync(() => api.get('/api/rental/applications', filter), [filter]);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.applicationId === selected) ?? null;
  const canEdit = session.canEdit('RENTAL_APP');

  return (
    <>
      <PageHead title="入居申込・審査"
                description="家賃負担率 (賃料 ÷ 月収) が 33% を超えると赤く出ます。可決すると部屋を押さえます。" />

      <Filters onSearch={list.reload}>
        <Field label="物件">
          <Select items={buildings.data ?? []} valueKey="buildingId" labelKey="buildingName"
                  value={filter.buildingId} onChange={(v) => setFilter({ ...filter, buildingId: v })} numeric />
        </Field>
        <Field label="審査結果">
          <CodeSelect table={codes.screeningResults} value={filter.screeningResult}
                      onChange={(v) => setFilter({ ...filter, screeningResult: v })} />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規申込</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current || current.screeningResult !== 'PENDING'}
                onClick={() => setScreening(current)}>審査結果を登録</Button>
        <Button disabled={!canEdit || !current || current.screeningResult !== 'PASSED'}
                onClick={() => setToLease(current)}>賃貸借契約を起こす</Button>
        <Spacer />
        <CsvButton fileName="入居申込" columns={APPLICATION_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={APPLICATION_COLUMNS} rows={rows} rowKey="applicationId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      {editing && <ApplicationDialog application={editing} readOnly={!canEdit}
                                     onClose={() => setEditing(null)} onSaved={list.reload} />}

      {screening && <ScreeningDialog application={screening} onClose={() => setScreening(null)}
                                     onDone={(passed) => {
                                       setMessage(passed
                                         ? `${screening.applicationNo} を可決にしました。部屋を押さえています。`
                                         : `${screening.applicationNo} を否決にしました。`);
                                       list.reload();
                                     }} />}

      {toLease && <ToLeaseDialog application={toLease} onClose={() => setToLease(null)}
                                 onDone={() => { setMessage('賃貸借契約を作成しました。'); list.reload(); }} />}
    </>
  );
}

function ApplicationDialog({ application, onClose, onSaved, readOnly }) {
  const { master, user } = useSession();
  const [f, setF] = useState({
    applicationDate: today(), screeningResult: 'PENDING', annualIncome: 0,
    staffUserId: user.userId, ...application,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const rooms = useAsync(() => api.get('/api/rental/rooms', { status: 'VACANT' }), []);
  const guarantors = (master?.partners ?? []).filter((p) => p.partnerType === 'GUARANTOR' || p.partnerType === 'OTHER');

  const selectedRoom = (rooms.data ?? []).find((r) => r.roomId === f.roomId);
  const burden = selectedRoom && Number(f.annualIncome) > 0
    ? (100 * selectedRoom.monthlyTotal) / (Number(f.annualIncome) / 12) : 0;

  return (
    <EditDialog title={f.applicationId ? `入居申込 ${f.applicationNo}` : '入居申込の新規登録'}
                onClose={onClose} readOnly={readOnly} width={800}
                onSave={async () => { await api.post('/api/rental/applications', f); onSaved(); }}>
      <Field label="申込日"><DateInput value={f.applicationDate} onChange={set('applicationDate')} disabled={readOnly} /></Field>
      <Field label="部屋" wide>
        <Select items={(rooms.data ?? []).map((r) => ({
          value: r.roomId, label: `${r.buildingName} ${r.roomNo} (${r.floorPlan} / ${yen(r.monthlyTotal)}円)`,
        }))} value={f.roomId} onChange={set('roomId')} numeric empty={false} disabled={readOnly} />
      </Field>

      <div className="form-section">申込者</div>
      <Field label="氏名"><TextInput value={f.applicantName} onChange={set('applicantName')} disabled={readOnly} /></Field>
      <Field label="フリガナ"><TextInput value={f.applicantKana} onChange={set('applicantKana')} disabled={readOnly} /></Field>
      <Field label="電話"><TextInput value={f.tel} onChange={set('tel')} disabled={readOnly} /></Field>
      <Field label="メール"><TextInput value={f.email} onChange={set('email')} disabled={readOnly} /></Field>
      <Field label="職業"><TextInput value={f.occupation} onChange={set('occupation')} disabled={readOnly} /></Field>
      <Field label="年収"><NumberInput value={f.annualIncome} onChange={set('annualIncome')} disabled={readOnly} /></Field>
      <Field label="家賃負担率" hint="33% を超えると審査が厳しくなります。">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{pct(burden)}</div>
      </Field>

      <div className="form-section">保証</div>
      <Field label="連帯保証人"><TextInput value={f.guarantorName} onChange={set('guarantorName')} disabled={readOnly} /></Field>
      <Field label="保証会社">
        <Select items={guarantors} valueKey="partnerId" labelKey="partnerName" value={f.guaranteeCompanyId}
                onChange={set('guaranteeCompanyId')} numeric disabled={readOnly} />
      </Field>
      <Field label="入居希望日"><DateInput value={f.desiredMoveIn} onChange={set('desiredMoveIn')} disabled={readOnly} /></Field>
      <Field label="担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.staffUserId}
                onChange={set('staffUserId')} numeric disabled={readOnly} />
      </Field>
    </EditDialog>
  );
}

function ScreeningDialog({ application, onClose, onDone }) {
  const [passed, setPassed] = useState(true);
  const [note, setNote] = useState('');

  return (
    <EditDialog title={`審査結果 — ${application.applicationNo}`} onClose={onClose} width={560}
                saveLabel="登録する"
                onSave={async () => {
                  await api.post(`/api/rental/applications/${application.applicationId}/screen`, { passed, note });
                  onDone(passed);
                }}>
      <Field label="申込者" wide>
        <div className="input" style={{ background: '#f7f9fc' }}>
          {application.applicantName} / {application.buildingName} {application.roomNo}
        </div>
      </Field>
      <Field label="家賃負担率" wide>
        <div className="input" style={{ background: '#f7f9fc' }}>
          {pct(application.rentBurdenRate)}（年収 {yen(application.annualIncome)} 円 / 賃料 {yen(application.roomRent)} 円）
        </div>
      </Field>
      <Field label="結果" wide>
        <Select items={[{ value: 'PASS', label: '可決' }, { value: 'REJECT', label: '否決' }]}
                value={passed ? 'PASS' : 'REJECT'} onChange={(v) => setPassed(v === 'PASS')} empty={false} />
      </Field>
      <Field label="審査メモ" wide><TextArea value={note} onChange={setNote} rows={3} /></Field>
      <Banner tone="info">可決にすると、その部屋は「申込あり」として押さえられます。</Banner>
    </EditDialog>
  );
}

function ToLeaseDialog({ application, onClose, onDone }) {
  const [f, setF] = useState({
    contractDate: today(), startDate: application.desiredMoveIn ?? today(), months: 24, paymentDay: 27,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={`賃貸借契約の作成 — ${application.applicationNo}`} onClose={onClose} width={600}
                saveLabel="契約を作る"
                onSave={async () => {
                  await api.post(`/api/rental/applications/${application.applicationId}/to-lease`, f);
                  onDone();
                }}>
      <Field label="申込者" wide>
        <div className="input" style={{ background: '#f7f9fc' }}>
          {application.applicantName} / {application.buildingName} {application.roomNo}
        </div>
      </Field>
      <Field label="契約日"><DateInput value={f.contractDate} onChange={set('contractDate')} /></Field>
      <Field label="入居日"><DateInput value={f.startDate} onChange={set('startDate')} /></Field>
      <Field label="契約期間 (月)"><NumberInput value={f.months} onChange={set('months')} /></Field>
      <Field label="支払日 (毎月)" hint="前月のこの日が支払期限になります。">
        <NumberInput value={f.paymentDay} onChange={set('paymentDay')} min={1} />
      </Field>
      <Banner tone="info">
        敷金・礼金は部屋の設定 (か月数 × 賃料) から自動で入ります。作成後は契約画面で調整できます。
      </Banner>
    </EditDialog>
  );
}

/*========================================================================
 * 賃貸借契約
 *======================================================================*/

const LEASE_COLUMNS = [
  { key: 'contractNo', header: '契約番号', width: 120 },
  { key: 'buildingName', header: '物件', width: 180 },
  { key: 'roomNo', header: '部屋', width: 70 },
  { key: 'partnerName', header: '入居者', width: 140 },
  { key: 'startDate', header: '開始', width: 100, value: (r) => date(r.startDate) },
  {
    key: 'endDate', header: '満了', width: 100, value: (r) => date(r.endDate),
    tone: (r) => (r.isRenewalDue ? 'warn' : null),
  },
  {
    key: 'daysToExpiry', header: '残日数', align: 'right', width: 80,
    tone: (r) => (r.isRenewalDue ? 'warn' : null),
  },
  { key: 'rent', header: '賃料', align: 'right', width: 100, value: (r) => yen(r.rent) },
  { key: 'monthlyTotal', header: '月額計', align: 'right', width: 110, value: (r) => yen(r.monthlyTotal) },
  { key: 'depositAmount', header: '敷金', align: 'right', width: 100, value: (r) => yen(r.depositAmount) },
  { key: 'paymentDay', header: '支払日', align: 'center', width: 70 },
  { key: 'renewalCount', header: '更新', align: 'right', width: 60 },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function LeaseView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ status: null, buildingId: null, keyword: '', renewalDue: false });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [renewing, setRenewing] = useState(null);
  const [message, setMessage] = useState(null);

  const buildings = useAsync(() => api.get('/api/rental/buildings'), []);
  const list = useAsync(() => api.get('/api/rental/leases', applied), [applied]);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.leaseId === selected) ?? null;
  const canEdit = session.canEdit('LEASE');

  return (
    <>
      <PageHead title="賃貸借契約"
                description="満了 90 日前になると「残日数」が色づきます。更新案内の対象です。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="物件">
          <Select items={buildings.data ?? []} valueKey="buildingId" labelKey="buildingName"
                  value={filter.buildingId} onChange={(v) => setFilter({ ...filter, buildingId: v })} numeric />
        </Field>
        <Field label="状態">
          <CodeSelect table={codes.leaseStatuses} value={filter.status}
                      onChange={(v) => setFilter({ ...filter, status: v })} />
        </Field>
        <Field label="更新期限">
          <Select items={[{ value: '0', label: 'すべて' }, { value: '1', label: '90日以内に満了' }]}
                  value={filter.renewalDue ? '1' : '0'}
                  onChange={(v) => setFilter({ ...filter, renewalDue: v === '1' })} empty={false} />
        </Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="入居者・部屋" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current || (current.status !== 'DRAFT' && current.status !== 'PENDING')}
                onClick={async () => {
                  const r = await api.post(`/api/rental/leases/${current.leaseId}/submit`);
                  setMessage(r.routed ? `${current.contractNo} を申請しました。` : `${current.contractNo} は承認済になりました。`);
                  list.reload();
                }}>申請する</Button>
        <Button disabled={!canEdit || !current || current.status !== 'ACTIVE'}
                onClick={() => setRenewing(current)}>更新する</Button>
        <Spacer />
        <CsvButton fileName="賃貸借契約" columns={LEASE_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={LEASE_COLUMNS} rows={rows} rowKey="leaseId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '契約数', value: `${rows.length} 件` },
        { label: '月額計', value: `${yen(rows.reduce((s, r) => s + r.monthlyTotal, 0))} 円` },
        { label: '90日以内に満了', value: `${rows.filter((r) => r.isRenewalDue).length} 件` },
      ]} />

      {editing && <LeaseDialog lease={editing} readOnly={!canEdit}
                               onClose={() => setEditing(null)} onSaved={list.reload} />}

      {renewing && <RenewDialog lease={renewing} onClose={() => setRenewing(null)}
                                onDone={() => { setMessage(`${renewing.contractNo} を更新しました。`); list.reload(); }} />}
    </>
  );
}

function LeaseDialog({ lease, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    contractDate: today(), status: 'DRAFT', rent: 0, commonFee: 0, parkingFee: 0,
    depositAmount: 0, keyMoney: 0, paymentDay: 27, ...lease,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const rooms = useAsync(() => api.get('/api/rental/rooms'), []);
  const total = Number(f.rent ?? 0) + Number(f.commonFee ?? 0) + Number(f.parkingFee ?? 0);

  return (
    <EditDialog title={f.leaseId ? `賃貸借契約 ${f.contractNo}` : '賃貸借契約の新規登録'}
                onClose={onClose} readOnly={readOnly} width={820}
                onSave={async () => { await api.post('/api/rental/leases', f); onSaved(); }}>
      <Field label="部屋" wide>
        <Select items={(rooms.data ?? []).map((r) => ({
          value: r.roomId, label: `${r.buildingName} ${r.roomNo} (${r.statusName})`,
        }))} value={f.roomId} onChange={set('roomId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="入居者">
        <Select items={master?.partners ?? []} valueKey="partnerId" labelKey="partnerName"
                value={f.partnerId} onChange={set('partnerId')} numeric empty={false} disabled={readOnly} />
      </Field>

      <div className="form-section">期間</div>
      <Field label="契約日"><DateInput value={f.contractDate} onChange={set('contractDate')} disabled={readOnly} /></Field>
      <Field label="開始日"><DateInput value={f.startDate} onChange={set('startDate')} disabled={readOnly} /></Field>
      <Field label="満了日"><DateInput value={f.endDate} onChange={set('endDate')} disabled={readOnly} /></Field>
      <Field label="支払日 (毎月)" hint="前月のこの日が支払期限になります。">
        <NumberInput value={f.paymentDay} onChange={set('paymentDay')} min={1} disabled={readOnly} />
      </Field>

      <div className="form-section">賃料・一時金</div>
      <Field label="賃料"><NumberInput value={f.rent} onChange={set('rent')} disabled={readOnly} /></Field>
      <Field label="共益費"><NumberInput value={f.commonFee} onChange={set('commonFee')} disabled={readOnly} /></Field>
      <Field label="駐車場代"><NumberInput value={f.parkingFee} onChange={set('parkingFee')} disabled={readOnly} /></Field>
      <Field label="月額合計">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(total)}</div>
      </Field>
      <Field label="敷金"><NumberInput value={f.depositAmount} onChange={set('depositAmount')} disabled={readOnly} /></Field>
      <Field label="礼金"><NumberInput value={f.keyMoney} onChange={set('keyMoney')} disabled={readOnly} /></Field>
      <Field label="状態"><CodeSelect table={codes.leaseStatuses} value={f.status} onChange={set('status')} empty={false} disabled /></Field>
      <Field label="担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.staffUserId}
                onChange={set('staffUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function RenewDialog({ lease, onClose, onDone }) {
  const [months, setMonths] = useState(24);

  return (
    <EditDialog title={`更新 — ${lease.contractNo}`} onClose={onClose} width={480} saveLabel="更新する"
                onSave={async () => {
                  await api.post(`/api/rental/leases/${lease.leaseId}/renew`, { months });
                  onDone();
                }}>
      <Field label="現在の満了日" wide>
        <div className="input" style={{ background: '#f7f9fc' }}>{date(lease.endDate)}</div>
      </Field>
      <Field label="更新期間 (月)" wide><NumberInput value={months} onChange={setMonths} /></Field>
      <Banner tone="info">満了日が {months} か月先に延び、更新回数が 1 つ増えます。</Banner>
    </EditDialog>
  );
}

/*========================================================================
 * 月次賃料請求
 *======================================================================*/

const BILLING_COLUMNS = [
  { key: 'billingYmDisplay', header: '対象月', width: 100 },
  { key: 'contractNo', header: '契約番号', width: 120 },
  { key: 'buildingName', header: '物件', width: 180 },
  { key: 'roomNo', header: '部屋', width: 70 },
  { key: 'partnerName', header: '入居者', width: 140 },
  { key: 'rent', header: '賃料', align: 'right', width: 100, value: (r) => yen(r.rent) },
  { key: 'commonFee', header: '共益費', align: 'right', width: 90, value: (r) => yen(r.commonFee) },
  { key: 'parkingFee', header: '駐車場', align: 'right', width: 90, value: (r) => yen(r.parkingFee) },
  { key: 'totalAmount', header: '請求額 (税込)', align: 'right', width: 120, value: (r) => yen(r.totalAmount) },
  { key: 'invoiceNo', header: '請求番号', width: 130 },
  {
    key: 'invoiceStatusName', header: '入金', width: 90, align: 'center',
    tone: (r) => (r.invoiceStatus === 'PAID' ? 'ok' : r.invoiceStatus === 'OPEN' ? 'warn' : null),
  },
];

export function LeaseBillingView() {
  const session = useSession();
  const [billingYm, setBillingYm] = useState(thisYm());
  const [applied, setApplied] = useState(billingYm);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/rental/billings', { billingYm: applied }), [applied]);
  const rows = list.data ?? [];
  const canEdit = session.canEdit('LEASE_BILLING');

  return (
    <>
      <PageHead title="月次賃料請求"
                description="住宅家賃と共益費は非課税、駐車場代は課税 10% で請求します。" />

      <Filters onSearch={() => setApplied(billingYm)}>
        <Field label="対象年月 (YYYYMM)">
          <TextInput value={billingYm} onChange={setBillingYm} maxLength={6} placeholder="202609" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setCreating(true)}>当月分をまとめて作る</Button>
        <Spacer />
        <CsvButton fileName={`月次賃料請求_${applied}`} columns={BILLING_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={BILLING_COLUMNS} rows={rows} rowKey="billingId"
                emptyText={`${ym(applied)} の賃料請求がありません。「当月分をまとめて作る」を押してください。`} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '請求額計', value: `${yen(rows.reduce((s, r) => s + r.totalAmount, 0))} 円` },
        { label: '入金済', value: `${rows.filter((r) => r.invoiceStatus === 'PAID').length} 件` },
      ]} />

      {creating && (
        <EditDialog title="月次賃料請求の作成" onClose={() => setCreating(false)} width={520}
                    saveLabel="作成する"
                    onSave={async () => {
                      const r = await api.post('/api/rental/billings', { billingYm: applied, invoiceDate: today() });
                      setMessage(`${r.created} 件の賃料請求を作成しました。`);
                      list.reload();
                    }}>
          <Field label="対象年月" wide>
            <div className="input" style={{ background: '#f7f9fc' }}>{ym(applied)}</div>
          </Field>
          <Banner tone="info">
            入居中の契約について、当月分の請求をまとめて作ります。
            支払期限は契約の支払日から前月に決まります。既に作成済みの契約は飛ばします。
          </Banner>
        </EditDialog>
      )}
    </>
  );
}

/*========================================================================
 * 解約・敷金精算
 *======================================================================*/

const TERMINATION_COLUMNS = [
  { key: 'contractNo', header: '契約番号', width: 120 },
  { key: 'buildingName', header: '物件', width: 180 },
  { key: 'roomNo', header: '部屋', width: 70 },
  { key: 'partnerName', header: '入居者', width: 140 },
  { key: 'noticeDate', header: '予告日', width: 100, value: (r) => date(r.noticeDate) },
  { key: 'moveOutDate', header: '退去日', width: 100, value: (r) => date(r.moveOutDate) },
  { key: 'reason', header: '理由' },
  { key: 'depositAmount', header: '預り敷金', align: 'right', width: 110, value: (r) => yen(r.depositAmount) },
  { key: 'restorationCost', header: '原状回復', align: 'right', width: 110, value: (r) => yen(r.restorationCost) },
  { key: 'unpaidAmount', header: '未収', align: 'right', width: 100, value: (r) => yen(r.unpaidAmount) },
  {
    key: 'calcRefund', header: '返還額', align: 'right', width: 110,
    value: (r) => yen(r.calcRefund),
    tone: (r) => (r.isAdditionalCharge ? 'danger' : null),
  },
  { key: 'statusName', header: '状態', width: 100, align: 'center' },
];

export function TerminationView() {
  const session = useSession();
  const codes = useCodes();
  const [status, setStatus] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [settling, setSettling] = useState(null);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/rental/terminations', { status }), [status]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.terminationId === selected) ?? null;
  const canEdit = session.canEdit('TERMINATION');

  return (
    <>
      <PageHead title="解約・敷金精算"
                description="返還額 = 預り敷金 − 原状回復費 − 未収家賃。マイナスなら追加請求になります。" />

      <Filters onSearch={list.reload}>
        <Field label="状態"><CodeSelect table={codes.terminationStatuses} value={status} onChange={setStatus} /></Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>解約予告を登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current || current.status !== 'NOTICE'}
                onClick={async () => {
                  await api.post(`/api/rental/terminations/${current.terminationId}/move-out`);
                  setMessage(`${current.contractNo} を退去済にしました。部屋は空室に戻っています。`);
                  list.reload();
                }}>退去立会い済にする</Button>
        <Button disabled={!canEdit || !current || current.status === 'SETTLED'}
                onClick={() => setSettling(current)}>敷金を精算する</Button>
        <Spacer />
        <CsvButton fileName="解約・敷金精算" columns={TERMINATION_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={TERMINATION_COLUMNS} rows={rows} rowKey="terminationId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      {editing && <TerminationDialog termination={editing} readOnly={!canEdit}
                                     onClose={() => setEditing(null)} onSaved={list.reload} />}

      {settling && <SettleDialog termination={settling} onClose={() => setSettling(null)}
                                 onDone={() => { setMessage('敷金を精算しました。'); list.reload(); }} />}
    </>
  );
}

function TerminationDialog({ termination, onClose, onSaved, readOnly }) {
  const { master, user } = useSession();
  const [f, setF] = useState({
    noticeDate: today(), status: 'NOTICE', restorationCost: 0, unpaidAmount: 0,
    staffUserId: user.userId, ...termination,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const leases = useAsync(() => api.get('/api/rental/leases', { status: 'ACTIVE' }), []);
  const selectedLease = (leases.data ?? []).find((l) => l.leaseId === f.leaseId);
  const deposit = f.depositAmount ?? selectedLease?.depositAmount ?? 0;
  const refund = Number(deposit) - Number(f.restorationCost ?? 0) - Number(f.unpaidAmount ?? 0);

  return (
    <EditDialog title={f.terminationId ? `解約 ${f.contractNo}` : '解約予告の登録'}
                onClose={onClose} readOnly={readOnly} width={700}
                onSave={async () => { await api.post('/api/rental/terminations', f); onSaved(); }}>
      <Field label="対象契約" wide>
        <Select items={(leases.data ?? []).map((l) => ({
          value: l.leaseId, label: `${l.contractNo} ${l.buildingName} ${l.roomNo} ${l.partnerName}`,
        }))} value={f.leaseId} onChange={set('leaseId')} numeric empty={false}
                disabled={readOnly || !!f.terminationId} />
      </Field>
      <Field label="解約予告日"><DateInput value={f.noticeDate} onChange={set('noticeDate')} disabled={readOnly} /></Field>
      <Field label="退去日"><DateInput value={f.moveOutDate} onChange={set('moveOutDate')} disabled={readOnly} /></Field>
      <Field label="理由" wide><TextInput value={f.reason} onChange={set('reason')} disabled={readOnly} /></Field>

      <div className="form-section">精算</div>
      <Field label="預り敷金">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(deposit)}</div>
      </Field>
      <Field label="原状回復費" hint="通常損耗は貸主負担です。">
        <NumberInput value={f.restorationCost} onChange={set('restorationCost')} disabled={readOnly} />
      </Field>
      <Field label="未収家賃"><NumberInput value={f.unpaidAmount} onChange={set('unpaidAmount')} disabled={readOnly} /></Field>
      <Field label="返還額 (自動計算)">
        <div className="input input-number"
             style={{ background: '#f7f9fc', color: refund < 0 ? 'var(--danger)' : undefined, fontWeight: 600 }}>
          {yen(refund)}
        </div>
      </Field>
      <Field label="担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.staffUserId}
                onChange={set('staffUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function SettleDialog({ termination, onClose, onDone }) {
  const [settledDate, setSettledDate] = useState(today());

  return (
    <EditDialog title={`敷金精算 — ${termination.contractNo}`} onClose={onClose} width={520}
                saveLabel="精算する"
                onSave={async () => {
                  await api.post(`/api/rental/terminations/${termination.terminationId}/settle`, { settledDate });
                  onDone();
                }}>
      <Field label="預り敷金" wide>
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(termination.depositAmount)}</div>
      </Field>
      <Field label="原状回復費" wide>
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(termination.restorationCost)}</div>
      </Field>
      <Field label="未収家賃" wide>
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(termination.unpaidAmount)}</div>
      </Field>
      <Field label="返還額" wide>
        <div className="input input-number"
             style={{ background: '#f7f9fc', fontWeight: 600, color: termination.isAdditionalCharge ? 'var(--danger)' : undefined }}>
          {yen(termination.calcRefund)}
        </div>
      </Field>
      <Field label="精算日" wide><DateInput value={settledDate} onChange={setSettledDate} /></Field>
      {termination.isAdditionalCharge && (
        <Banner tone="warn">原状回復費と未収家賃が敷金を上回っています。差額は入居者へ追加請求になります。</Banner>
      )}
    </EditDialog>
  );
}
