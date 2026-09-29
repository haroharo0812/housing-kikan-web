/**
 * マスタと管理の画面。
 * 取引先・商品・利用者・部門・勘定科目・監査ログ。
 * Windows 版の MasterForms.cs と同じ機能。
 */

import { useState } from 'react';
import { api } from '../api/client.js';
import { useSession } from '../api/session.jsx';
import { useAsync } from '../lib/useAsync.js';
import { dateTime, today, yen } from '../lib/format.js';
import {
  Banner, Button, CheckBox, CodeSelect, CsvButton, DataGrid, DateInput, EditDialog, Field,
  Filters, NumberInput, PageHead, Select, Spacer, Status, Summary, TextArea, TextInput, Toolbar,
} from '../components/ui.jsx';

function useCodes() {
  const { master } = useSession();
  return master?.codes ?? {};
}

/*========================================================================
 * 取引先
 *======================================================================*/

const PARTNER_COLUMNS = [
  { key: 'partnerCode', header: 'コード', width: 80 },
  { key: 'partnerName', header: '取引先名' },
  { key: 'partnerKana', header: 'フリガナ', width: 180 },
  {
    key: 'partnerType', header: '区分', width: 100,
    value: (r) => r.partnerTypeName ?? r.partnerType,
  },
  { key: 'tel', header: '電話', width: 130 },
  { key: 'address', header: '住所' },
  { key: 'contactName', header: '担当者', width: 140 },
  { key: 'invoiceRegNo', header: '登録番号', width: 140 },
  { key: 'closingDay', header: '締日', align: 'center', width: 60 },
  { key: 'paymentDay', header: '支払日', align: 'center', width: 70 },
  { key: 'isActive', header: '有効', width: 60, align: 'center', value: (r) => (r.isActive ? '○' : '') },
];

export function PartnerView() {
  const session = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ partnerType: null, keyword: '', activeOnly: true });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);

  const list = useAsync(() => api.get('/api/master/partners', applied), [applied]);
  const rows = (list.data ?? []).map((r) => ({
    ...r, partnerTypeName: codes.partnerTypes?.[r.partnerType] ?? r.partnerType,
  }));
  const current = rows.find((r) => r.partnerId === selected) ?? null;
  const canEdit = session.canEdit('M_PARTNER');

  return (
    <>
      <PageHead title="取引先マスタ"
                description="顧客・仕入先・協力会社・銀行などをまとめて管理します。締日と支払日は買掛の支払予定日に使います。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="区分">
          <CodeSelect table={codes.partnerTypes} value={filter.partnerType}
                      onChange={(v) => setFilter({ ...filter, partnerType: v })} />
        </Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })}
                     placeholder="取引先名・フリガナ・電話" />
        </Field>
        <Field label="有効のみ">
          <Select items={[{ value: '1', label: '有効のみ' }, { value: '0', label: 'すべて' }]}
                  value={filter.activeOnly ? '1' : '0'}
                  onChange={(v) => setFilter({ ...filter, activeOnly: v === '1' })} empty={false} />
        </Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Spacer />
        <CsvButton fileName="取引先マスタ" columns={PARTNER_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={PARTNER_COLUMNS} rows={rows} rowKey="partnerId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      <Summary items={[{ label: '件数', value: `${rows.length} 件` }]} />

      {editing && <PartnerDialog partner={editing} readOnly={!canEdit}
                                 onClose={() => setEditing(null)} onSaved={list.reload} />}
    </>
  );
}

function PartnerDialog({ partner, onClose, onSaved, readOnly }) {
  const codes = useCodes();
  const { reloadMaster } = useSession();
  const [f, setF] = useState({
    partnerType: 'CUSTOMER', isIndividual: false, isActive: true,
    closingDay: 31, paymentMonths: 1, paymentDay: 31, ...partner,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  /** 新規のときは、区分に応じた次のコードを取ってくる。 */
  const fillCode = async () => {
    const r = await api.get('/api/master/partners/next-code', { partnerType: f.partnerType });
    setF((p) => ({ ...p, partnerCode: r.partnerCode }));
  };

  return (
    <EditDialog title={f.partnerId ? `取引先 ${f.partnerCode}` : '取引先の新規登録'}
                onClose={onClose} readOnly={readOnly} width={840}
                onSave={async () => {
                  await api.post('/api/master/partners', f);
                  await reloadMaster();
                  onSaved();
                }}>
      <Field label="区分">
        <CodeSelect table={codes.partnerTypes} value={f.partnerType} onChange={set('partnerType')}
                    empty={false} disabled={readOnly} />
      </Field>
      <Field label="コード">
        <TextInput value={f.partnerCode} onChange={set('partnerCode')} disabled={readOnly} maxLength={20} />
      </Field>
      {!f.partnerId && (
        <Field label="コードの自動採番"><Button onClick={fillCode} disabled={readOnly}>次のコードを取る</Button></Field>
      )}
      <Field label="取引先名" wide><TextInput value={f.partnerName} onChange={set('partnerName')} disabled={readOnly} /></Field>
      <Field label="フリガナ" wide><TextInput value={f.partnerKana} onChange={set('partnerKana')} disabled={readOnly} /></Field>
      <Field label="個人・法人">
        <CheckBox checked={f.isIndividual} onChange={set('isIndividual')} label="個人" disabled={readOnly} />
      </Field>

      <div className="form-section">連絡先</div>
      <Field label="郵便番号"><TextInput value={f.postalCode} onChange={set('postalCode')} disabled={readOnly} /></Field>
      <Field label="住所" wide><TextInput value={f.address} onChange={set('address')} disabled={readOnly} /></Field>
      <Field label="電話"><TextInput value={f.tel} onChange={set('tel')} disabled={readOnly} /></Field>
      <Field label="メール"><TextInput value={f.email} onChange={set('email')} disabled={readOnly} /></Field>
      <Field label="担当者"><TextInput value={f.contactName} onChange={set('contactName')} disabled={readOnly} /></Field>
      <Field label="インボイス登録番号"><TextInput value={f.invoiceRegNo} onChange={set('invoiceRegNo')} disabled={readOnly} /></Field>

      <div className="form-section">支払条件 (仕入先のとき)</div>
      <Field label="締日" hint="31 は月末。"><NumberInput value={f.closingDay} onChange={set('closingDay')} min={1} disabled={readOnly} /></Field>
      <Field label="支払サイト (月)"><NumberInput value={f.paymentMonths} onChange={set('paymentMonths')} min={0} disabled={readOnly} /></Field>
      <Field label="支払日" hint="31 は月末。"><NumberInput value={f.paymentDay} onChange={set('paymentDay')} min={1} disabled={readOnly} /></Field>

      <div className="form-section">振込先</div>
      <Field label="銀行"><TextInput value={f.bankName} onChange={set('bankName')} disabled={readOnly} /></Field>
      <Field label="支店"><TextInput value={f.branchName} onChange={set('branchName')} disabled={readOnly} /></Field>
      <Field label="口座番号"><TextInput value={f.accountNumber} onChange={set('accountNumber')} disabled={readOnly} /></Field>
      <Field label="口座名義"><TextInput value={f.accountHolder} onChange={set('accountHolder')} disabled={readOnly} /></Field>

      <Field label="状態">
        <CheckBox checked={f.isActive} onChange={set('isActive')} label="有効" disabled={readOnly} />
      </Field>
      <Field label="備考" wide><TextArea value={f.remarks} onChange={set('remarks')} disabled={readOnly} /></Field>
    </EditDialog>
  );
}

/*========================================================================
 * 商品
 *======================================================================*/

const ITEM_COLUMNS = [
  { key: 'itemCode', header: 'コード', width: 110 },
  { key: 'itemName', header: '品目名' },
  { key: 'itemCategoryName', header: '分類', width: 130 },
  { key: 'segmentName', header: '事業', width: 150 },
  { key: 'unitName', header: '単位', width: 60, align: 'center' },
  { key: 'unitPrice', header: '標準単価', align: 'right', width: 130, value: (r) => yen(r.unitPrice) },
  { key: 'taxClassName', header: '税区分', width: 140 },
  { key: 'accountName', header: '売上科目', width: 160 },
  { key: 'isActive', header: '有効', width: 60, align: 'center', value: (r) => (r.isActive ? '○' : '') },
];

export function ItemView() {
  const session = useSession();
  const { master } = useSession();
  const codes = useCodes();
  const [filter, setFilter] = useState({ category: null, segmentCode: null, activeOnly: true });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);

  const list = useAsync(() => api.get('/api/master/items', applied), [applied]);

  const rows = (list.data ?? []).map((r) => ({
    ...r,
    itemCategoryName: codes.itemCategories?.[r.itemCategory] ?? r.itemCategory,
    segmentName: (master?.segments ?? []).find((s) => s.segmentCode === r.segmentCode)?.segmentName ?? '',
    taxClassName: (master?.taxClasses ?? []).find((t) => t.taxClassId === r.taxClassId)?.taxClassName ?? '',
    accountName: (master?.accounts ?? []).find((a) => a.accountId === r.accountId)?.accountName ?? '',
  }));
  const current = rows.find((r) => r.itemId === selected) ?? null;
  const canEdit = session.canEdit('M_ITEM');

  return (
    <>
      <PageHead title="商品マスタ"
                description="請求明細の品目です。税区分と売上科目をここで決めておくと、請求と仕訳が自動でそろいます。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="分類">
          <CodeSelect table={codes.itemCategories} value={filter.category}
                      onChange={(v) => setFilter({ ...filter, category: v })} />
        </Field>
        <Field label="事業">
          <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                  value={filter.segmentCode} onChange={(v) => setFilter({ ...filter, segmentCode: v })} />
        </Field>
      </Filters>

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Spacer />
        <CsvButton fileName="商品マスタ" columns={ITEM_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={ITEM_COLUMNS} rows={rows} rowKey="itemId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      {editing && <ItemDialog item={editing} readOnly={!canEdit}
                              onClose={() => setEditing(null)} onSaved={list.reload} />}
    </>
  );
}

function ItemDialog({ item, onClose, onSaved, readOnly }) {
  const { master, reloadMaster } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({ itemCategory: 'HOUSE', unitPrice: 0, isActive: true, ...item });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.itemId ? `商品 ${f.itemCode}` : '商品の新規登録'}
                onClose={onClose} readOnly={readOnly} width={760}
                onSave={async () => {
                  await api.post('/api/master/items', f);
                  await reloadMaster();
                  onSaved();
                }}>
      <Field label="コード"><TextInput value={f.itemCode} onChange={set('itemCode')} disabled={readOnly} maxLength={20} /></Field>
      <Field label="品目名" wide><TextInput value={f.itemName} onChange={set('itemName')} disabled={readOnly} /></Field>
      <Field label="分類">
        <CodeSelect table={codes.itemCategories} value={f.itemCategory} onChange={set('itemCategory')}
                    empty={false} disabled={readOnly} />
      </Field>
      <Field label="事業">
        <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                value={f.segmentCode} onChange={set('segmentCode')} disabled={readOnly} />
      </Field>
      <Field label="単位"><TextInput value={f.unitName} onChange={set('unitName')} disabled={readOnly} /></Field>
      <Field label="標準単価"><NumberInput value={f.unitPrice} onChange={set('unitPrice')} disabled={readOnly} /></Field>
      <Field label="税区分">
        <Select items={master?.taxClasses} valueKey="taxClassId" labelKey="taxClassName"
                value={f.taxClassId} onChange={set('taxClassId')} numeric disabled={readOnly} />
      </Field>
      <Field label="売上科目">
        <Select items={(master?.accounts ?? []).filter((a) => a.accountType === 'REVENUE')}
                valueKey="accountId" labelKey="accountName"
                value={f.accountId} onChange={set('accountId')} numeric disabled={readOnly} />
      </Field>
      <Field label="状態">
        <CheckBox checked={f.isActive} onChange={set('isActive')} label="有効" disabled={readOnly} />
      </Field>
    </EditDialog>
  );
}

/*========================================================================
 * 利用者
 *======================================================================*/

const USER_COLUMNS = [
  { key: 'loginId', header: 'ログインID', width: 120 },
  { key: 'userName', header: '氏名', width: 140 },
  { key: 'userKana', header: 'フリガナ', width: 160 },
  { key: 'departmentName', header: '所属', width: 180 },
  {
    key: 'roleCode', header: '権限', width: 120,
    value: (r) => r.roleName ?? r.roleCode,
  },
  { key: 'email', header: 'メール', width: 200 },
  { key: 'approvalLimit', header: '決裁限度額', align: 'right', width: 150, value: (r) => yen(r.approvalLimit) },
  { key: 'isActive', header: '有効', width: 60, align: 'center', value: (r) => (r.isActive ? '○' : '') },
  { key: 'lastLoginAt', header: '最終ログイン', width: 150, value: (r) => dateTime(r.lastLoginAt) },
];

export function UserView() {
  const session = useSession();
  const codes = useCodes();
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/master/users'), []);
  const rows = (list.data ?? []).map((r) => ({ ...r, roleName: codes.roles?.[r.roleCode] ?? r.roleCode }));
  const current = rows.find((r) => r.userId === selected) ?? null;
  const canEdit = session.canEdit('M_USER');

  return (
    <>
      <PageHead title="利用者マスタ"
                description="権限はロールで決まります。決裁限度額を超える申請は、上位者へ回す必要があります。" />

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Button disabled={!canEdit || !current} onClick={() => setResetting(current)}>パスワードを初期化</Button>
        <Spacer />
        <CsvButton fileName="利用者マスタ" columns={USER_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={USER_COLUMNS} rows={rows} rowKey="userId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      {editing && <UserDialog user={editing} readOnly={!canEdit}
                              onClose={() => setEditing(null)} onSaved={list.reload} />}

      {resetting && (
        <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)}
                             onDone={() => setMessage(`${resetting.loginId} のパスワードを初期化しました。`)} />
      )}
    </>
  );
}

function UserDialog({ user, onClose, onSaved, readOnly }) {
  const { master, reloadMaster } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({ roleCode: 'STAFF', approvalLimit: 0, isActive: true, ...user });
  const [initialPassword, setInitialPassword] = useState('');
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.userId ? `利用者 ${f.loginId}` : '利用者の新規登録'}
                onClose={onClose} readOnly={readOnly} width={720}
                onSave={async () => {
                  await api.post('/api/master/users', { ...f, initialPassword: initialPassword || null });
                  await reloadMaster();
                  onSaved();
                }}>
      <Field label="ログインID"><TextInput value={f.loginId} onChange={set('loginId')} disabled={readOnly || !!f.userId} /></Field>
      <Field label="氏名"><TextInput value={f.userName} onChange={set('userName')} disabled={readOnly} /></Field>
      <Field label="フリガナ"><TextInput value={f.userKana} onChange={set('userKana')} disabled={readOnly} /></Field>
      <Field label="メール"><TextInput value={f.email} onChange={set('email')} disabled={readOnly} /></Field>
      <Field label="所属">
        <Select items={master?.departments} valueKey="departmentId" labelKey="departmentName"
                value={f.departmentId} onChange={set('departmentId')} numeric disabled={readOnly} />
      </Field>
      <Field label="権限">
        <CodeSelect table={codes.roles} value={f.roleCode} onChange={set('roleCode')} empty={false} disabled={readOnly} />
      </Field>
      <Field label="決裁限度額" hint="この額を超える申請は承認できません。">
        <NumberInput value={f.approvalLimit} onChange={set('approvalLimit')} disabled={readOnly} />
      </Field>
      <Field label="状態">
        <CheckBox checked={f.isActive} onChange={set('isActive')} label="有効" disabled={readOnly} />
      </Field>

      {!f.userId && (
        <>
          <div className="form-section">初期パスワード</div>
          <Field label="初期パスワード" wide
                 hint="8文字以上で、英大文字・英小文字・数字を含めてください。">
            <TextInput value={initialPassword} onChange={setInitialPassword} type="password" />
          </Field>
        </>
      )}
    </EditDialog>
  );
}

function ResetPasswordDialog({ user, onClose, onDone }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  return (
    <EditDialog title={`パスワードの初期化 — ${user.loginId}`} onClose={onClose} width={480}
                saveLabel="初期化する"
                onSave={async () => {
                  if (newPassword !== confirm) throw new Error('パスワードが一致しません。');
                  await api.post(`/api/master/users/${user.userId}/reset-password`, { newPassword });
                  onDone();
                }}>
      <Banner tone="warn">
        本人に新しいパスワードを伝えて、ログイン後に変更してもらってください。
      </Banner>
      <Field label="新しいパスワード" wide
             hint="8文字以上で、英大文字・英小文字・数字を含めてください。">
        <TextInput value={newPassword} onChange={setNewPassword} type="password" />
      </Field>
      <Field label="新しいパスワード (確認)" wide>
        <TextInput value={confirm} onChange={setConfirm} type="password" />
      </Field>
    </EditDialog>
  );
}

/*========================================================================
 * 部門
 *======================================================================*/

const DEPARTMENT_COLUMNS = [
  { key: 'departmentCode', header: 'コード', width: 90 },
  { key: 'departmentName', header: '部門名' },
  { key: 'segmentName', header: '事業', width: 180 },
  { key: 'parentName', header: '上位部門', width: 180 },
  { key: 'managerName', header: '部門長', width: 140 },
  { key: 'isActive', header: '有効', width: 60, align: 'center', value: (r) => (r.isActive ? '○' : '') },
];

export function DepartmentView() {
  const session = useSession();
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);

  const list = useAsync(() => api.get('/api/master/departments', { activeOnly: false }), []);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.departmentId === selected) ?? null;
  const canEdit = session.canEdit('M_DEPARTMENT');

  return (
    <>
      <PageHead title="部門マスタ"
                description="事業ごとの組織です。部門は損益の集計単位にも使います。" />

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setEditing({})}>新規登録</Button>
        <Button disabled={!current} onClick={() => setEditing(current)}>編集</Button>
        <Spacer />
        <CsvButton fileName="部門マスタ" columns={DEPARTMENT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={DEPARTMENT_COLUMNS} rows={rows} rowKey="departmentId"
                selected={selected} onSelect={setSelected} onOpen={(r) => setEditing(r)} />

      {editing && <DepartmentDialog department={editing} departments={rows} readOnly={!canEdit}
                                    onClose={() => setEditing(null)} onSaved={list.reload} />}
    </>
  );
}

function DepartmentDialog({ department, departments, onClose, onSaved, readOnly }) {
  const { master, reloadMaster } = useSession();
  const [f, setF] = useState({ isActive: true, ...department });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  return (
    <EditDialog title={f.departmentId ? `部門 ${f.departmentCode}` : '部門の新規登録'}
                onClose={onClose} readOnly={readOnly} width={680}
                onSave={async () => {
                  await api.post('/api/master/departments', f);
                  await reloadMaster();
                  onSaved();
                }}>
      <Field label="コード"><TextInput value={f.departmentCode} onChange={set('departmentCode')} disabled={readOnly} maxLength={20} /></Field>
      <Field label="部門名" wide><TextInput value={f.departmentName} onChange={set('departmentName')} disabled={readOnly} /></Field>
      <Field label="事業">
        <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                value={f.segmentCode} onChange={set('segmentCode')} disabled={readOnly} />
      </Field>
      <Field label="上位部門">
        <Select items={departments.filter((d) => d.departmentId !== f.departmentId)}
                valueKey="departmentId" labelKey="departmentName"
                value={f.parentId} onChange={set('parentId')} numeric disabled={readOnly} />
      </Field>
      <Field label="部門長">
        <Select items={master?.users} valueKey="userId" labelKey="userName"
                value={f.managerUserId} onChange={set('managerUserId')} numeric disabled={readOnly} />
      </Field>
      <Field label="状態">
        <CheckBox checked={f.isActive} onChange={set('isActive')} label="有効" disabled={readOnly} />
      </Field>
    </EditDialog>
  );
}

/*========================================================================
 * 勘定科目
 *======================================================================*/

const ACCOUNT_COLUMNS = [
  { key: 'accountCode', header: 'コード', width: 100 },
  { key: 'accountName', header: '勘定科目' },
  {
    key: 'accountType', header: '区分', width: 120,
    value: (r) => r.accountTypeName ?? r.accountType,
  },
  {
    key: 'debitCredit', header: '通常残高', width: 90, align: 'center',
    value: (r) => (r.debitCredit === 'D' ? '借方' : '貸方'),
  },
  { key: 'isActive', header: '有効', width: 60, align: 'center', value: (r) => (r.isActive ? '○' : '') },
];

export function AccountView() {
  const codes = useCodes();
  const list = useAsync(() => api.get('/api/master/accounts'), []);
  const rows = (list.data ?? []).map((r) => ({
    ...r, accountTypeName: codes.accountTypes?.[r.accountType] ?? r.accountType,
  }));

  return (
    <>
      <PageHead title="勘定科目マスタ"
                description="仕訳で使う科目です。自動で作られる仕訳はここの科目コードを見ています。" />

      <Toolbar>
        <Spacer />
        <CsvButton fileName="勘定科目マスタ" columns={ACCOUNT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={ACCOUNT_COLUMNS} rows={rows} rowKey="accountId" />

      <Summary items={[{ label: '科目数', value: `${rows.length} 件` }]} />
    </>
  );
}

/*========================================================================
 * 監査ログ
 *======================================================================*/

const AUDIT_COLUMNS = [
  { key: 'loggedAt', header: '日時', width: 150, value: (r) => dateTime(r.loggedAt) },
  { key: 'loginId', header: 'ログインID', width: 120 },
  { key: 'action', header: '操作', width: 150 },
  { key: 'featureCode', header: '機能', width: 150 },
  { key: 'targetType', header: '対象', width: 120 },
  { key: 'targetId', header: 'ID', align: 'right', width: 70 },
  { key: 'detail', header: '内容' },
];

export function AuditView() {
  const [filter, setFilter] = useState({ from: null, to: today(), loginId: '', action: '', max: 500 });
  const [applied, setApplied] = useState(filter);

  const list = useAsync(() => api.get('/api/master/audit', applied), [applied]);
  const rows = list.data ?? [];

  return (
    <>
      <PageHead title="監査ログ"
                description="ログイン・登録・承認などの操作記録です。業務の成否に影響させないため、記録に失敗しても処理は続きます。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="日付 (から)"><DateInput value={filter.from} onChange={(v) => setFilter({ ...filter, from: v })} /></Field>
        <Field label="日付 (まで)"><DateInput value={filter.to} onChange={(v) => setFilter({ ...filter, to: v })} /></Field>
        <Field label="ログインID"><TextInput value={filter.loginId} onChange={(v) => setFilter({ ...filter, loginId: v })} /></Field>
        <Field label="操作" hint="LOGIN / CREATE / APPROVE など">
          <TextInput value={filter.action} onChange={(v) => setFilter({ ...filter, action: v })} />
        </Field>
        <Field label="最大件数"><NumberInput value={filter.max} onChange={(v) => setFilter({ ...filter, max: v })} /></Field>
      </Filters>

      <Toolbar>
        <Spacer />
        <CsvButton fileName="監査ログ" columns={AUDIT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={AUDIT_COLUMNS} rows={rows} rowKey="logId" />

      <Summary items={[{ label: '件数', value: `${rows.length} 件` }]} />
    </>
  );
}
