/**
 * ④ 高齢者施設管理事業の画面。
 *
 * 施設・居室 → 入居者 → 入居契約 → 介護サービス利用 → 施設月次請求 → 職員シフト。
 * Windows 版の CareForms.cs と同じ機能。
 */

import { useState } from 'react';
import { api } from '../api/client.js';
import { useSession } from '../api/session.jsx';
import { useAsync } from '../lib/useAsync.js';
import { date, num, pct, thisYm, today, yen, ym } from '../lib/format.js';
import {
  Banner, Button, CodeSelect, ConfirmDialog, CsvButton, DataGrid, DateInput, EditDialog, Field,
  Filters, NumberInput, PageHead, Select, Spacer, Status, Summary, Tabs, TextArea, TextInput,
  Toolbar,
} from '../components/ui.jsx';

function useCodes() {
  const { master } = useSession();
  return master?.codes ?? {};
}

/*========================================================================
 * 施設・居室
 *======================================================================*/

const FACILITY_COLUMNS = [
  { key: 'facilityCode', header: 'コード', width: 80 },
  { key: 'facilityName', header: '施設名' },
  { key: 'facilityTypeName', header: '種別', width: 220 },
  { key: 'address', header: '所在地' },
  { key: 'openDate', header: '開設日', width: 100, value: (r) => date(r.openDate) },
  { key: 'capacity', header: '定員', align: 'right', width: 60 },
  { key: 'roomCount', header: '居室', align: 'right', width: 60 },
  { key: 'occupiedCount', header: '入居', align: 'right', width: 60 },
  {
    key: 'occupancyRate', header: '入居率', align: 'right', width: 80,
    value: (r) => pct(r.occupancyRate), tone: (r) => (r.occupancyRate < 85 ? 'warn' : 'ok'),
  },
  { key: 'staffCount', header: '職員数', align: 'right', width: 70 },
  {
    key: 'staffRatio', header: '職員1人あたり', align: 'right', width: 110,
    value: (r) => num(r.staffRatio, 2),
  },
  { key: 'licenseNo', header: '事業所番号', width: 120 },
  { key: 'managerUserName', header: '施設長', width: 100 },
];

const CARE_ROOM_COLUMNS = [
  { key: 'facilityName', header: '施設', width: 260 },
  { key: 'roomNo', header: '居室', width: 80 },
  { key: 'roomTypeName', header: '種別', width: 90 },
  { key: 'floorNo', header: '階', width: 50, align: 'center' },
  { key: 'area', header: '面積(㎡)', align: 'right', width: 90, value: (r) => num(r.area, 1) },
  { key: 'rent', header: '家賃', align: 'right', width: 100, value: (r) => yen(r.rent) },
  { key: 'commonFee', header: '管理費', align: 'right', width: 100, value: (r) => yen(r.commonFee) },
  { key: 'mealFee', header: '食費', align: 'right', width: 100, value: (r) => yen(r.mealFee) },
  { key: 'monthlyTotal', header: '月額計', align: 'right', width: 110, value: (r) => yen(r.monthlyTotal) },
  {
    key: 'statusName', header: '状態', width: 90, align: 'center',
    tone: (r) => (r.status === 'VACANT' ? 'warn' : null),
  },
  { key: 'residentName', header: '入居者', width: 140 },
];

export function FacilityView() {
  const session = useSession();
  const codes = useCodes();
  const [tab, setTab] = useState('facilities');
  const [filter, setFilter] = useState({ facilityId: null, status: null });
  const [selectedFacility, setSelectedFacility] = useState(null);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [editingFacility, setEditingFacility] = useState(null);
  const [editingRoom, setEditingRoom] = useState(null);

  const facilities = useAsync(() => api.get('/api/care/facilities'), []);
  const rooms = useAsync(() => api.get('/api/care/rooms', filter), [filter]);

  const facilityRows = facilities.data ?? [];
  const roomRows = rooms.data ?? [];
  const currentFacility = facilityRows.find((r) => r.facilityId === selectedFacility) ?? null;
  const currentRoom = roomRows.find((r) => r.careRoomId === selectedRoom) ?? null;
  const canEdit = session.canEdit('FACILITY');

  return (
    <>
      <PageHead title="施設・居室"
                description="施設ごとの入居率と職員配置を見ます。職員1人あたりの入居者数は人員基準の目安です。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'facilities', label: '施設' },
        { key: 'rooms', label: '居室' },
      ]} />

      {tab === 'facilities' ? (
        <>
          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setEditingFacility({})}>新規登録</Button>
            <Button disabled={!currentFacility} onClick={() => setEditingFacility(currentFacility)}>編集</Button>
            <Spacer />
            <CsvButton fileName="施設" columns={FACILITY_COLUMNS} rows={facilityRows} />
          </Toolbar>

          <Status loading={facilities.loading} error={facilities.error} />

          <DataGrid columns={FACILITY_COLUMNS} rows={facilityRows} rowKey="facilityId"
                    selected={selectedFacility} onSelect={setSelectedFacility}
                    onOpen={(r) => setEditingFacility(r)} />

          <Summary items={[
            { label: '定員計', value: `${facilityRows.reduce((s, r) => s + r.capacity, 0)} 名` },
            { label: '入居中', value: `${facilityRows.reduce((s, r) => s + r.occupiedCount, 0)} 名` },
            { label: '職員計', value: `${facilityRows.reduce((s, r) => s + r.staffCount, 0)} 名` },
          ]} />
        </>
      ) : (
        <>
          <Filters onSearch={rooms.reload}>
            <Field label="施設">
              <Select items={facilityRows} valueKey="facilityId" labelKey="facilityName"
                      value={filter.facilityId} onChange={(v) => setFilter({ ...filter, facilityId: v })} numeric />
            </Field>
            <Field label="状態">
              <CodeSelect table={codes.roomStatuses} value={filter.status}
                          onChange={(v) => setFilter({ ...filter, status: v })} />
            </Field>
          </Filters>

          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setEditingRoom({})}>居室を追加</Button>
            <Button disabled={!currentRoom} onClick={() => setEditingRoom(currentRoom)}>編集</Button>
            <Spacer />
            <CsvButton fileName="居室" columns={CARE_ROOM_COLUMNS} rows={roomRows} />
          </Toolbar>

          <Status loading={rooms.loading} error={rooms.error} />

          <DataGrid columns={CARE_ROOM_COLUMNS} rows={roomRows} rowKey="careRoomId"
                    selected={selectedRoom} onSelect={setSelectedRoom} onOpen={(r) => setEditingRoom(r)} />

          <Summary items={[
            { label: '居室数', value: `${roomRows.length} 室` },
            { label: '空室', value: `${roomRows.filter((r) => r.status === 'VACANT').length} 室` },
            { label: '月額計', value: `${yen(roomRows.reduce((s, r) => s + r.monthlyTotal, 0))} 円` },
          ]} />
        </>
      )}

      {editingFacility && (
        <FacilityDialog facility={editingFacility} readOnly={!canEdit}
                        onClose={() => setEditingFacility(null)} onSaved={facilities.reload} />
      )}

      {editingRoom && (
        <CareRoomDialog room={editingRoom} facilities={facilityRows} readOnly={!canEdit}
                        onClose={() => setEditingRoom(null)}
                        onSaved={() => { rooms.reload(); facilities.reload(); }} />
      )}
    </>
  );
}

function FacilityDialog({ facility, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({ facilityType: 'SERVICED', capacity: 0, staffCount: 0, isActive: true, ...facility });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.facilityId ? `施設 ${f.facilityCode}` : '施設の新規登録'}
                onClose={onClose} readOnly={readOnly} width={760}
                onSave={async () => { await api.post('/api/care/facilities', f); onSaved(); }}>
      <Field label="コード"><TextInput value={f.facilityCode} onChange={set('facilityCode')} disabled={readOnly} maxLength={20} /></Field>
      <Field label="施設名" wide><TextInput value={f.facilityName} onChange={set('facilityName')} disabled={readOnly} /></Field>
      <Field label="種別" wide>
        <CodeSelect table={codes.facilityTypes} value={f.facilityType} onChange={set('facilityType')} empty={false} disabled={readOnly} />
      </Field>
      <Field label="所在地" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>
      <Field label="電話"><TextInput value={f.tel} onChange={set('tel')} disabled={readOnly} /></Field>
      <Field label="開設日"><DateInput value={f.openDate} onChange={set('openDate')} disabled={readOnly} /></Field>
      <Field label="定員"><NumberInput value={f.capacity} onChange={set('capacity')} disabled={readOnly} /></Field>
      <Field label="職員数"><NumberInput value={f.staffCount} onChange={set('staffCount')} disabled={readOnly} /></Field>
      <Field label="事業所番号"><TextInput value={f.licenseNo} onChange={set('licenseNo')} disabled={readOnly} /></Field>
      <Field label="施設長">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.managerUserId}
                onChange={set('managerUserId')} numeric disabled={readOnly} />
      </Field>
    </EditDialog>
  );
}

function CareRoomDialog({ room, facilities, onClose, onSaved, readOnly }) {
  const codes = useCodes();
  const [f, setF] = useState({ roomType: 'SINGLE', status: 'VACANT', rent: 0, commonFee: 0, mealFee: 0, ...room });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const total = Number(f.rent ?? 0) + Number(f.commonFee ?? 0) + Number(f.mealFee ?? 0);

  return (
    <EditDialog title={f.careRoomId ? `居室 ${f.roomNo}` : '居室の追加'} onClose={onClose}
                readOnly={readOnly} width={700}
                onSave={async () => { await api.post('/api/care/rooms', f); onSaved(); }}>
      <Field label="施設" wide>
        <Select items={facilities} valueKey="facilityId" labelKey="facilityName" value={f.facilityId}
                onChange={set('facilityId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="居室番号"><TextInput value={f.roomNo} onChange={set('roomNo')} disabled={readOnly} /></Field>
      <Field label="種別"><CodeSelect table={codes.careRoomTypes} value={f.roomType} onChange={set('roomType')} empty={false} disabled={readOnly} /></Field>
      <Field label="階"><NumberInput value={f.floorNo} onChange={set('floorNo')} disabled={readOnly} /></Field>
      <Field label="面積 (㎡)"><NumberInput value={f.area} onChange={set('area')} step={0.01} disabled={readOnly} /></Field>

      <div className="form-section">月額 (家賃は非課税、管理費は 10%、食費は軽減税率 8%)</div>
      <Field label="家賃"><NumberInput value={f.rent} onChange={set('rent')} disabled={readOnly} /></Field>
      <Field label="管理費"><NumberInput value={f.commonFee} onChange={set('commonFee')} disabled={readOnly} /></Field>
      <Field label="食費"><NumberInput value={f.mealFee} onChange={set('mealFee')} disabled={readOnly} /></Field>
      <Field label="月額合計">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(total)}</div>
      </Field>
      <Field label="状態"><CodeSelect table={codes.roomStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 入居者
 *======================================================================*/

const RESIDENT_COLUMNS = [
  { key: 'residentNo', header: '入居者番号', width: 110 },
  { key: 'residentName', header: '氏名', width: 140 },
  { key: 'residentKana', header: 'フリガナ', width: 140 },
  { key: 'genderName', header: '性別', width: 60, align: 'center' },
  { key: 'birthDate', header: '生年月日', width: 100, value: (r) => date(r.birthDate) },
  { key: 'age', header: '年齢', align: 'right', width: 60 },
  {
    key: 'careLevelName', header: '要介護度', width: 100,
    tone: (r) => (['CARE3', 'CARE4', 'CARE5'].includes(r.careLevel) ? 'warn' : null),
  },
  { key: 'copayRateDisplay', header: '負担割合', width: 80, align: 'center' },
  { key: 'facilityName', header: '施設', width: 240 },
  { key: 'roomNo', header: '居室', width: 70 },
  { key: 'familyName', header: '家族', width: 130 },
  { key: 'familyTel', header: '家族連絡先', width: 130 },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function ResidentView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ status: null, careLevel: null, keyword: '' });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);

  const list = useAsync(() => api.get('/api/care/residents', applied), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.residentId === selected) ?? null;
  const canEdit = session.canEdit('RESIDENT');

  return (
    <>
      <PageHead title="入居者"
                description="要介護度と自己負担割合を管理します。要介護3以上は人員配置の目安になります。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="状態">
          <CodeSelect table={codes.residentStatuses} value={filter.status}
                      onChange={(v) => setFilter({ ...filter, status: v })} />
        </Field>
        <Field label="要介護度">
          <CodeSelect table={codes.careLevels} value={filter.careLevel}
                      onChange={(v) => setFilter({ ...filter, careLevel: v })} />
        </Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="氏名・フリガナ" />
        </Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Spacer />
        <CsvButton fileName="入居者" columns={RESIDENT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={RESIDENT_COLUMNS} rows={rows} rowKey="residentId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '人数', value: `${rows.length} 名` },
        { label: '要介護3以上', value: `${rows.filter((r) => ['CARE3', 'CARE4', 'CARE5'].includes(r.careLevel)).length} 名` },
        { label: '平均年齢', value: rows.length ? `${Math.round(rows.reduce((s, r) => s + r.age, 0) / rows.length)} 歳` : '-' },
      ]} />

      {editing && <ResidentDialog resident={editing} readOnly={!canEdit}
                                  onClose={() => setEditing(null)} onSaved={list.reload} />}
    </>
  );
}

function ResidentDialog({ resident, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    gender: 'M', careLevel: 'SUPPORT1', copayRate: 0.1, status: 'ACTIVE', ...resident,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.residentId ? `入居者 ${f.residentNo}` : '入居者の新規登録'}
                onClose={onClose} readOnly={readOnly} width={800}
                onSave={async () => { await api.post('/api/care/residents', f); onSaved(); }}>
      <Field label="氏名"><TextInput value={f.residentName} onChange={set('residentName')} disabled={readOnly} /></Field>
      <Field label="フリガナ"><TextInput value={f.residentKana} onChange={set('residentKana')} disabled={readOnly} /></Field>
      <Field label="性別">
        <Select items={[{ value: 'M', label: '男性' }, { value: 'F', label: '女性' }]}
                value={f.gender} onChange={set('gender')} empty={false} disabled={readOnly} />
      </Field>
      <Field label="生年月日"><DateInput value={f.birthDate} onChange={set('birthDate')} disabled={readOnly} /></Field>

      <div className="form-section">介護保険</div>
      <Field label="要介護度"><CodeSelect table={codes.careLevels} value={f.careLevel} onChange={set('careLevel')} empty={false} disabled={readOnly} /></Field>
      <Field label="被保険者番号"><TextInput value={f.insuranceNo} onChange={set('insuranceNo')} disabled={readOnly} /></Field>
      <Field label="自己負担割合" hint="所得に応じて 1割・2割・3割。">
        <Select items={[
          { value: 0.1, label: '1割' }, { value: 0.2, label: '2割' }, { value: 0.3, label: '3割' },
        ]} value={f.copayRate} onChange={set('copayRate')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="状態"><CodeSelect table={codes.residentStatuses} value={f.status} onChange={set('status')} empty={false} disabled={readOnly} /></Field>

      <div className="form-section">ご家族</div>
      <Field label="家族氏名"><TextInput value={f.familyName} onChange={set('familyName')} disabled={readOnly} /></Field>
      <Field label="続柄"><TextInput value={f.familyRelation} onChange={set('familyRelation')} disabled={readOnly} /></Field>
      <Field label="連絡先"><TextInput value={f.familyTel} onChange={set('familyTel')} disabled={readOnly} /></Field>
      <Field label="請求先" hint="請求はこの取引先へ出します。">
        <Select items={master?.partners ?? []} valueKey="partnerId" labelKey="partnerName"
                value={f.partnerId} onChange={set('partnerId')} numeric disabled={readOnly} />
      </Field>

      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 入居契約
 *======================================================================*/

const CARE_CONTRACT_COLUMNS = [
  { key: 'contractNo', header: '契約番号', width: 120 },
  { key: 'residentName', header: '入居者', width: 140 },
  { key: 'careLevelName', header: '要介護度', width: 100 },
  { key: 'facilityName', header: '施設', width: 240 },
  { key: 'roomNo', header: '居室', width: 70 },
  { key: 'contractDate', header: '契約日', width: 100, value: (r) => date(r.contractDate) },
  { key: 'moveInDate', header: '入居日', width: 100, value: (r) => date(r.moveInDate) },
  { key: 'moveOutDate', header: '退居日', width: 100, value: (r) => date(r.moveOutDate) },
  { key: 'entranceFee', header: '入居一時金', align: 'right', width: 120, value: (r) => yen(r.entranceFee) },
  { key: 'rent', header: '家賃', align: 'right', width: 100, value: (r) => yen(r.rent) },
  { key: 'monthlyBase', header: '月額基本', align: 'right', width: 110, value: (r) => yen(r.monthlyBase) },
  { key: 'billingPartnerName', header: '請求先', width: 140 },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

export function CareContractView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ status: null, facilityId: null, keyword: '' });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [movingOut, setMovingOut] = useState(null);
  const [message, setMessage] = useState(null);

  const facilities = useAsync(() => api.get('/api/care/facilities'), []);
  const list = useAsync(() => api.get('/api/care/contracts', applied), [applied]);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.careContractId === selected) ?? null;
  const canEdit = session.canEdit('CARE_CONTRACT');

  return (
    <>
      <PageHead title="入居契約"
                description="入居者と居室を結び付けます。承認されると入居中になり、月次請求の対象になります。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="施設">
          <Select items={facilities.data ?? []} valueKey="facilityId" labelKey="facilityName"
                  value={filter.facilityId} onChange={(v) => setFilter({ ...filter, facilityId: v })} numeric />
        </Field>
        <Field label="状態">
          <CodeSelect table={codes.leaseStatuses} value={filter.status}
                      onChange={(v) => setFilter({ ...filter, status: v })} />
        </Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="入居者名" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current || (current.status !== 'DRAFT' && current.status !== 'PENDING')}
                onClick={async () => {
                  const r = await api.post(`/api/care/contracts/${current.careContractId}/submit`);
                  setMessage(r.routed ? `${current.contractNo} を申請しました。` : `${current.contractNo} は承認済になりました。`);
                  list.reload();
                }}>申請する</Button>
        <Button kind="danger" disabled={!canEdit || !current || current.status !== 'ACTIVE'}
                onClick={() => setMovingOut(current)}>退居を登録</Button>
        <Spacer />
        <CsvButton fileName="入居契約" columns={CARE_CONTRACT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={CARE_CONTRACT_COLUMNS} rows={rows} rowKey="careContractId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[
        { label: '契約数', value: `${rows.length} 件` },
        { label: '月額基本計', value: `${yen(rows.reduce((s, r) => s + r.monthlyBase, 0))} 円` },
      ]} />

      {editing && <CareContractDialog contract={editing} readOnly={!canEdit}
                                      onClose={() => setEditing(null)} onSaved={list.reload} />}

      {movingOut && <MoveOutDialog contract={movingOut} onClose={() => setMovingOut(null)}
                                   onDone={() => { setMessage(`${movingOut.contractNo} を退居にしました。`); list.reload(); }} />}
    </>
  );
}

function CareContractDialog({ contract, onClose, onSaved, readOnly }) {
  const { master } = useSession();
  const [f, setF] = useState({
    contractDate: today(), status: 'DRAFT', entranceFee: 0, rent: 0, commonFee: 0, mealFee: 0, ...contract,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const residents = useAsync(() => api.get('/api/care/residents'), []);
  const rooms = useAsync(() => api.get('/api/care/rooms'), []);
  const total = Number(f.rent ?? 0) + Number(f.commonFee ?? 0) + Number(f.mealFee ?? 0);

  /** 居室を選んだら、その居室の金額を初期値として入れる。 */
  const pickRoom = (roomId) => {
    const room = (rooms.data ?? []).find((r) => r.careRoomId === roomId);
    setF((p) => ({
      ...p, careRoomId: roomId,
      rent: room?.rent ?? p.rent, commonFee: room?.commonFee ?? p.commonFee, mealFee: room?.mealFee ?? p.mealFee,
    }));
  };

  return (
    <EditDialog title={f.careContractId ? `入居契約 ${f.contractNo}` : '入居契約の新規登録'}
                onClose={onClose} readOnly={readOnly} width={820}
                onSave={async () => { await api.post('/api/care/contracts', f); onSaved(); }}>
      <Field label="入居者" wide>
        <Select items={(residents.data ?? []).map((r) => ({
          value: r.residentId, label: `${r.residentNo} ${r.residentName} (${r.careLevelName} / ${r.copayRateDisplay})`,
        }))} value={f.residentId} onChange={set('residentId')} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="居室" wide>
        <Select items={(rooms.data ?? []).map((r) => ({
          value: r.careRoomId, label: `${r.facilityName} ${r.roomNo} (${r.statusName})`,
        }))} value={f.careRoomId} onChange={pickRoom} numeric empty={false} disabled={readOnly} />
      </Field>
      <Field label="請求先" hint="ご家族など、実際に支払う方を指定します。">
        <Select items={master?.partners ?? []} valueKey="partnerId" labelKey="partnerName"
                value={f.billingPartnerId} onChange={set('billingPartnerId')} numeric disabled={readOnly} />
      </Field>

      <div className="form-section">期間</div>
      <Field label="契約日"><DateInput value={f.contractDate} onChange={set('contractDate')} disabled={readOnly} /></Field>
      <Field label="入居日"><DateInput value={f.moveInDate} onChange={set('moveInDate')} disabled={readOnly} /></Field>
      <Field label="退居日"><DateInput value={f.moveOutDate} onChange={set('moveOutDate')} disabled={readOnly} /></Field>

      <div className="form-section">費用</div>
      <Field label="入居一時金"><NumberInput value={f.entranceFee} onChange={set('entranceFee')} disabled={readOnly} /></Field>
      <Field label="家賃 (非課税)"><NumberInput value={f.rent} onChange={set('rent')} disabled={readOnly} /></Field>
      <Field label="管理費 (10%)"><NumberInput value={f.commonFee} onChange={set('commonFee')} disabled={readOnly} /></Field>
      <Field label="食費 (8%)"><NumberInput value={f.mealFee} onChange={set('mealFee')} disabled={readOnly} /></Field>
      <Field label="月額基本">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(total)}</div>
      </Field>
      <Field label="担当">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.staffUserId}
                onChange={set('staffUserId')} numeric disabled={readOnly} />
      </Field>

      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

function MoveOutDialog({ contract, onClose, onDone }) {
  const [moveOutDate, setMoveOutDate] = useState(today());
  const [residentStatus, setResidentStatus] = useState('LEFT');

  return (
    <EditDialog title={`退居の登録 — ${contract.contractNo}`} onClose={onClose} width={520}
                saveLabel="登録する"
                onSave={async () => {
                  await api.post(`/api/care/contracts/${contract.careContractId}/move-out`,
                    { moveOutDate, residentStatus });
                  onDone();
                }}>
      <Field label="入居者" wide>
        <div className="input" style={{ background: '#f7f9fc' }}>
          {contract.residentName} / {contract.facilityName} {contract.roomNo}
        </div>
      </Field>
      <Field label="退居日" wide><DateInput value={moveOutDate} onChange={setMoveOutDate} /></Field>
      <Field label="入居者の状態" wide>
        <Select items={[
          { value: 'LEFT', label: '退居' },
          { value: 'HOSPITAL', label: '入院' },
          { value: 'DECEASED', label: '死亡' },
        ]} value={residentStatus} onChange={setResidentStatus} empty={false} />
      </Field>
      <Banner tone="info">退居を登録すると、居室は空室に戻り、翌月からの請求対象から外れます。</Banner>
    </EditDialog>
  );
}

/*========================================================================
 * 介護サービス利用
 *======================================================================*/

const USAGE_COLUMNS = [
  { key: 'usageDate', header: '利用日', width: 100, value: (r) => date(r.usageDate) },
  { key: 'residentName', header: '入居者', width: 140 },
  { key: 'serviceName', header: 'サービス', width: 180 },
  { key: 'serviceTypeName', header: '区分', width: 100 },
  { key: 'quantity', header: '回数', align: 'right', width: 60 },
  { key: 'points', header: '単位数', align: 'right', width: 80 },
  { key: 'amount', header: '自己負担額', align: 'right', width: 110, value: (r) => yen(r.amount) },
  { key: 'billingYmDisplay', header: '請求月', width: 100, value: (r) => ym(r.billingYm) },
  {
    key: 'invoiceId', header: '請求', width: 80, align: 'center',
    value: (r) => (r.invoiceId ? '作成済' : '未作成'),
    tone: (r) => (r.invoiceId ? 'ok' : 'weak'),
  },
  { key: 'note', header: '備考' },
];

export function CareUsageView() {
  const session = useSession();
  const [billingYm, setBillingYm] = useState(thisYm());
  const [applied, setApplied] = useState(billingYm);
  const [selected, setSelected] = useState(null);
  const [registering, setRegistering] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const list = useAsync(() => api.get('/api/care/usages', { billingYm: applied }), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.usageId === selected) ?? null;
  const canEdit = session.canEdit('CARE_USAGE');

  return (
    <>
      <PageHead title="介護サービス利用"
                description="1 単位 10 円で計算し、要介護度ごとの負担割合を掛けたものが自己負担額です。" />

      <Filters onSearch={() => setApplied(billingYm)}>
        <Field label="請求年月 (YYYYMM)">
          <TextInput value={billingYm} onChange={setBillingYm} maxLength={6} placeholder="202609" />
        </Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setRegistering(true)}>利用を記録する</Button>
        <Button kind="danger" disabled={!canEdit || !current || !!current.invoiceId}
                onClick={() => setDeleting(true)}
                title={current?.invoiceId ? '請求済の利用は削除できません。' : undefined}>削除する</Button>
        <Spacer />
        <CsvButton fileName={`介護サービス利用_${applied}`} columns={USAGE_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={USAGE_COLUMNS} rows={rows} rowKey="usageId"
                selected={selected} onSelect={setSelected}
                emptyText={`${ym(applied)} の利用記録がありません。`} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '単位数計', value: `${rows.reduce((s, r) => s + r.points, 0).toLocaleString('ja-JP')} 単位` },
        { label: '自己負担計', value: `${yen(rows.reduce((s, r) => s + r.amount, 0))} 円` },
      ]} />

      {registering && <UsageDialog onClose={() => setRegistering(false)} onSaved={list.reload} />}

      {deleting && current && (
        <ConfirmDialog
          title="利用記録の削除"
          message={`${date(current.usageDate)} ${current.residentName} の「${current.serviceName}」を削除します。`}
          okLabel="削除する"
          onClose={() => setDeleting(false)}
          onOk={async () => { await api.del(`/api/care/usages/${current.usageId}`); list.reload(); }}
        />
      )}
    </>
  );
}

function UsageDialog({ onClose, onSaved }) {
  const { master, user } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({ usageDate: today(), quantity: 1, staffUserId: user.userId });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const contracts = useAsync(() => api.get('/api/care/contracts', { status: 'ACTIVE' }), []);
  const services = master?.careServices ?? [];

  const contract = (contracts.data ?? []).find((c) => c.careContractId === f.contractId);
  const service = services.find((s) => s.careServiceId === f.careServiceId);

  // 介護保険のサービスは「単位数 × 10 円 × 自己負担割合」、自費サービスは単価そのもの。
  const quantity = Number(f.quantity ?? 1);
  const points = (service?.unitPoint ?? 0) * quantity;
  const amount = service
    ? (service.serviceType === 'INSURED'
      ? Math.round(service.unitPoint * 10 * (contract?.copayRate ?? 0.1)) * quantity
      : service.unitPrice * quantity)
    : 0;

  return (
    <EditDialog title="介護サービス利用の記録" onClose={onClose} width={680} saveLabel="記録する"
                onSave={async () => { await api.post('/api/care/usages', f); onSaved(); }}>
      <Field label="入居契約" wide>
        <Select items={(contracts.data ?? []).map((c) => ({
          value: c.careContractId, label: `${c.residentName} (${c.facilityName} ${c.roomNo} / ${c.careLevelName})`,
        }))} value={f.contractId} onChange={set('contractId')} numeric empty={false} />
      </Field>
      <Field label="サービス" wide>
        <Select items={services.map((s) => ({
          value: s.careServiceId,
          label: `${s.serviceName} (${codes.careServiceTypes?.[s.serviceType] ?? s.serviceType}`
            + `${s.serviceType === 'INSURED' ? ` / ${s.unitPoint} 単位` : ` / ${yen(s.unitPrice)}円`})`,
        }))} value={f.careServiceId} onChange={set('careServiceId')} numeric empty={false} />
      </Field>
      <Field label="利用日"><DateInput value={f.usageDate} onChange={set('usageDate')} /></Field>
      <Field label="回数"><NumberInput value={f.quantity} onChange={set('quantity')} min={1} /></Field>
      <Field label="単位数">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{points}</div>
      </Field>
      <Field label="自己負担額 (試算)" hint={contract ? `負担割合 ${Math.round(contract.copayRate * 10)}割` : ''}>
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(amount)}</div>
      </Field>
      <Field label="担当職員">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.staffUserId}
                onChange={set('staffUserId')} numeric />
      </Field>
      <Field label="備考" wide><TextInput value={f.note} onChange={set('note')} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 施設月次請求
 *======================================================================*/

export function CareBillingView() {
  const session = useSession();
  const [billingYm, setBillingYm] = useState(thisYm());
  const [applied, setApplied] = useState(billingYm);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(
    () => api.get('/api/accounting/invoices', { segmentCode: '04' }), [applied]);

  const rows = (list.data ?? []).filter((r) => !applied || r.billingYm === applied);
  const canEdit = session.canEdit('CARE_BILLING');

  const columns = [
    { key: 'invoiceNo', header: '請求番号', width: 130 },
    { key: 'invoiceDate', header: '請求日', width: 100, value: (r) => date(r.invoiceDate) },
    { key: 'partnerName', header: '請求先', width: 160 },
    { key: 'subject', header: '件名' },
    { key: 'subTotal', header: '税抜', align: 'right', width: 110, value: (r) => yen(r.subTotal) },
    { key: 'taxAmount', header: '消費税', align: 'right', width: 90, value: (r) => yen(r.taxAmount) },
    { key: 'totalAmount', header: '請求額', align: 'right', width: 120, value: (r) => yen(r.totalAmount) },
    { key: 'dueDate', header: '支払期限', width: 100, value: (r) => date(r.dueDate) },
    {
      key: 'statusName', header: '入金', width: 90, align: 'center',
      tone: (r) => (r.status === 'PAID' ? 'ok' : r.isOverdue ? 'danger' : 'warn'),
    },
  ];

  return (
    <>
      <PageHead title="施設月次請求"
                description="家賃 (非課税)・管理費 (10%)・食費 (8%)・介護自己負担 (不課税) を 1 枚の請求にまとめます。" />

      <Filters onSearch={() => setApplied(billingYm)}>
        <Field label="請求年月 (YYYYMM)">
          <TextInput value={billingYm} onChange={setBillingYm} maxLength={6} placeholder="202609" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setCreating(true)}>当月分をまとめて作る</Button>
        <Spacer />
        <CsvButton fileName={`施設月次請求_${applied}`} columns={columns} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={columns} rows={rows} rowKey="invoiceId"
                emptyText={`${ym(applied)} の施設請求がありません。`} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '請求額計', value: `${yen(rows.reduce((s, r) => s + r.totalAmount, 0))} 円` },
        { label: '未入金', value: `${yen(rows.reduce((s, r) => s + r.unpaidAmount, 0))} 円` },
      ]} />

      {creating && (
        <EditDialog title="施設月次請求の作成" onClose={() => setCreating(false)} width={560}
                    saveLabel="作成する"
                    onSave={async () => {
                      const r = await api.post('/api/care/invoices',
                        { billingYm: applied, invoiceDate: today() });
                      setMessage(`${r.created} 件の請求を作成しました。`);
                      list.reload();
                    }}>
          <Field label="対象年月" wide>
            <div className="input" style={{ background: '#f7f9fc' }}>{ym(applied)}</div>
          </Field>
          <Banner tone="info">
            入居中の契約について、居室の月額 (家賃・管理費・食費) と、その月の介護サービス自己負担額を
            1 枚の請求にまとめます。税率ごとに分けて計算するので、消費税は税率区分ごとに 1 回だけ端数処理されます。
          </Banner>
        </EditDialog>
      )}
    </>
  );
}

/*========================================================================
 * 職員シフト
 *======================================================================*/

export function ShiftView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({
    facilityId: null,
    from: `${thisYm().slice(0, 4)}-${thisYm().slice(4, 6)}-01`,
    to: today(),
  });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const facilities = useAsync(() => api.get('/api/care/facilities'), []);
  const list = useAsync(
    () => (applied.facilityId
      ? api.get('/api/care/shifts', applied)
      : Promise.resolve([])),
    [applied]);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.shiftId === selected) ?? null;
  const canEdit = session.canEdit('SHIFT');

  const columns = [
    { key: 'shiftDate', header: '日付', width: 100, value: (r) => date(r.shiftDate) },
    { key: 'userName', header: '職員', width: 140 },
    { key: 'shiftTypeName', header: '勤務区分', width: 100 },
    { key: 'startTime', header: '開始', width: 80, align: 'center' },
    { key: 'endTime', header: '終了', width: 80, align: 'center' },
    { key: 'note', header: '備考' },
  ];

  return (
    <>
      <PageHead title="職員シフト"
                description="施設と期間を選んで、日ごとの勤務を登録します。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="施設">
          <Select items={facilities.data ?? []} valueKey="facilityId" labelKey="facilityName"
                  value={filter.facilityId} onChange={(v) => setFilter({ ...filter, facilityId: v })}
                  numeric empty="(選んでください)" />
        </Field>
        <Field label="開始日"><DateInput value={filter.from} onChange={(v) => setFilter({ ...filter, from: v })} /></Field>
        <Field label="終了日"><DateInput value={filter.to} onChange={(v) => setFilter({ ...filter, to: v })} /></Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit || !applied.facilityId}
                onClick={() => setEditing({ facilityId: applied.facilityId })}>シフトを追加</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button kind="danger" disabled={!canEdit || !current} onClick={() => setDeleting(true)}>削除する</Button>
        <Spacer />
        <CsvButton fileName="職員シフト" columns={columns} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={columns} rows={rows} rowKey="shiftId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)}
                emptyText={applied.facilityId ? '該当する期間のシフトがありません。' : '施設を選んでください。'} />

      {editing && (
        <ShiftDialog shift={editing} facilities={facilities.data ?? []} codes={codes}
                     onClose={() => setEditing(null)} onSaved={list.reload} />
      )}

      {deleting && current && (
        <ConfirmDialog
          title="シフトの削除"
          message={`${date(current.shiftDate)} ${current.userName} の勤務を削除します。`}
          okLabel="削除する"
          onClose={() => setDeleting(false)}
          onOk={async () => { await api.del(`/api/care/shifts/${current.shiftId}`); list.reload(); }}
        />
      )}
    </>
  );
}

function ShiftDialog({ shift, facilities, codes, onClose, onSaved }) {
  const { master } = useSession();
  const [f, setF] = useState({ shiftDate: today(), shiftType: 'DAY', ...shift });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.shiftId ? 'シフトの編集' : 'シフトの追加'} onClose={onClose} width={600}
                onSave={async () => { await api.post('/api/care/shifts', f); onSaved(); }}>
      <Field label="施設" wide>
        <Select items={facilities} valueKey="facilityId" labelKey="facilityName" value={f.facilityId}
                onChange={set('facilityId')} numeric empty={false} />
      </Field>
      <Field label="日付"><DateInput value={f.shiftDate} onChange={set('shiftDate')} /></Field>
      <Field label="職員">
        <Select items={master?.users} valueKey="userId" labelKey="userName" value={f.userId}
                onChange={set('userId')} numeric empty={false} />
      </Field>
      <Field label="勤務区分"><CodeSelect table={codes.shiftTypes} value={f.shiftType} onChange={set('shiftType')} empty={false} /></Field>
      <Field label="開始時刻"><TextInput value={f.startTime} onChange={set('startTime')} placeholder="09:00" /></Field>
      <Field label="終了時刻"><TextInput value={f.endTime} onChange={set('endTime')} placeholder="18:00" /></Field>
      <Field label="備考" wide><TextInput value={f.note} onChange={set('note')} /></Field>
    </EditDialog>
  );
}
