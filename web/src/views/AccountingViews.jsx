/**
 * 会計の画面。請求・入金・支払・仕訳・帳票。
 * Windows 版の AccountingForms.cs と同じ機能。
 */

import { useState } from 'react';
import { api } from '../api/client.js';
import { useSession } from '../api/session.jsx';
import { useAsync } from '../lib/useAsync.js';
import { date, dateTime, firstOfMonth, num, pct, today, yen, ym } from '../lib/format.js';
import {
  Banner, Button, Card, CodeSelect, ConfirmDialog, CsvButton, DataGrid, DateInput, EditDialog,
  Field, Filters, Modal, NumberInput, PageHead, Select, Spacer, Status, Summary, Tabs, TextArea,
  TextInput, Toolbar,
} from '../components/ui.jsx';

function useCodes() {
  const { master } = useSession();
  return master?.codes ?? {};
}

/*========================================================================
 * 請求
 *======================================================================*/

const INVOICE_COLUMNS = [
  { key: 'invoiceNo', header: '請求番号', width: 130 },
  { key: 'invoiceDate', header: '請求日', width: 100, value: (r) => date(r.invoiceDate) },
  { key: 'segmentName', header: '事業', width: 150 },
  { key: 'partnerName', header: '請求先', width: 160 },
  { key: 'subject', header: '件名' },
  { key: 'sourceTypeName', header: '発生元', width: 100 },
  { key: 'subTotal', header: '税抜', align: 'right', width: 120, value: (r) => yen(r.subTotal) },
  { key: 'taxAmount', header: '消費税', align: 'right', width: 100, value: (r) => yen(r.taxAmount) },
  { key: 'totalAmount', header: '請求額', align: 'right', width: 130, value: (r) => yen(r.totalAmount) },
  { key: 'receivedAmount', header: '入金済', align: 'right', width: 130, value: (r) => yen(r.receivedAmount) },
  {
    key: 'unpaidAmount', header: '未入金', align: 'right', width: 130,
    value: (r) => yen(r.unpaidAmount), tone: (r) => (r.isOverdue ? 'danger' : r.unpaidAmount > 0 ? 'warn' : null),
  },
  {
    key: 'dueDate', header: '支払期限', width: 100, value: (r) => date(r.dueDate),
    tone: (r) => (r.isOverdue ? 'danger' : null),
  },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

const ARREARS_COLUMNS = [
  { key: 'invoiceNo', header: '請求番号', width: 130 },
  { key: 'segmentName', header: '事業', width: 150 },
  { key: 'partnerName', header: '請求先', width: 160 },
  { key: 'subject', header: '件名' },
  { key: 'totalAmount', header: '請求額', align: 'right', width: 130, value: (r) => yen(r.totalAmount) },
  { key: 'receivedAmount', header: '入金済', align: 'right', width: 130, value: (r) => yen(r.receivedAmount) },
  { key: 'unpaidAmount', header: '未入金', align: 'right', width: 130, value: (r) => yen(r.unpaidAmount), tone: () => 'danger' },
  { key: 'dueDate', header: '支払期限', width: 100, value: (r) => date(r.dueDate) },
  { key: 'overdueDays', header: '超過日数', align: 'right', width: 90, tone: () => 'danger' },
];

export function InvoiceView() {
  const session = useSession();
  const { master } = useSession();
  const codes = useCodes();
  const [tab, setTab] = useState('list');
  const [filter, setFilter] = useState({
    segmentCode: null, status: null, partnerId: null, from: null, to: null, keyword: '', unpaidOnly: false,
  });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [canceling, setCanceling] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/accounting/invoices', applied), [applied]);
  const arrears = useAsync(() => api.get('/api/accounting/invoices/arrears'), []);

  const rows = list.data ?? [];
  const current = rows.find((r) => r.invoiceId === selected) ?? null;
  const canEdit = session.canEdit('INVOICE');

  const open = async (row) => setDetail(await api.get(`/api/accounting/invoices/${row.invoiceId}`));

  return (
    <>
      <PageHead title="請求一覧"
                description="各事業で起きた請求が集まります。消費税は税率区分ごとに 1 回だけ端数処理しています。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'list', label: '請求' },
        { key: 'arrears', label: `滞納 (${(arrears.data ?? []).length})` },
      ]} />

      {message && <Banner tone="ok">{message}</Banner>}

      {tab === 'list' ? (
        <>
          <Filters onSearch={() => setApplied({ ...filter })}>
            <Field label="事業">
              <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                      value={filter.segmentCode} onChange={(v) => setFilter({ ...filter, segmentCode: v })} />
            </Field>
            <Field label="状態">
              <CodeSelect table={codes.invoiceStatuses} value={filter.status}
                          onChange={(v) => setFilter({ ...filter, status: v })} />
            </Field>
            <Field label="請求日 (から)"><DateInput value={filter.from} onChange={(v) => setFilter({ ...filter, from: v })} /></Field>
            <Field label="請求日 (まで)"><DateInput value={filter.to} onChange={(v) => setFilter({ ...filter, to: v })} /></Field>
            <Field label="絞り込み">
              <Select items={[{ value: '0', label: 'すべて' }, { value: '1', label: '未入金のみ' }]}
                      value={filter.unpaidOnly ? '1' : '0'}
                      onChange={(v) => setFilter({ ...filter, unpaidOnly: v === '1' })} empty={false} />
            </Field>
            <Field label="キーワード">
              <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="件名・請求先" />
            </Field>
          </Filters>

          <Toolbar>
            <Button disabled={!current} onClick={() => open(current)}>明細を見る</Button>
            <Button kind="danger" disabled={!canEdit || !current || current.status === 'CANCELED'}
                    onClick={() => setCanceling(true)}>取り消す</Button>
            <Spacer />
            <CsvButton fileName="請求一覧" columns={INVOICE_COLUMNS} rows={rows} />
          </Toolbar>

          <Status loading={list.loading} error={list.error} />

          <DataGrid columns={INVOICE_COLUMNS} rows={rows} rowKey="invoiceId"
                    selected={selected} onSelect={setSelected} onOpen={open} />

          <Summary items={[
            { label: '件数', value: `${rows.length} 件` },
            { label: '請求額計', value: `${yen(rows.reduce((s, r) => s + r.totalAmount, 0))} 円` },
            { label: '未入金計', value: `${yen(rows.reduce((s, r) => s + r.unpaidAmount, 0))} 円` },
          ]} />
        </>
      ) : (
        <>
          <Toolbar>
            <Spacer />
            <CsvButton fileName="滞納一覧" columns={ARREARS_COLUMNS} rows={arrears.data ?? []} />
          </Toolbar>
          <Status loading={arrears.loading} error={arrears.error} />
          <DataGrid columns={ARREARS_COLUMNS} rows={arrears.data ?? []} rowKey="invoiceId"
                    emptyText="期日を過ぎた未入金はありません。" />
          <Summary items={[
            { label: '滞納額計', value: `${yen((arrears.data ?? []).reduce((s, r) => s + r.unpaidAmount, 0))} 円` },
          ]} />
        </>
      )}

      {detail && <InvoiceDetailDialog invoice={detail} onClose={() => setDetail(null)} />}

      {canceling && current && (
        <ConfirmDialog
          title="請求の取り消し"
          message={`${current.invoiceNo}「${current.subject}」を取り消します。\n売上の仕訳も取り消されます。入金済の請求は取り消せません。`}
          okLabel="取り消す"
          onClose={() => setCanceling(false)}
          onOk={async () => {
            await api.post(`/api/accounting/invoices/${current.invoiceId}/cancel`);
            setMessage(`${current.invoiceNo} を取り消しました。`);
            list.reload();
          }}
        />
      )}
    </>
  );
}

function InvoiceDetailDialog({ invoice, onClose }) {
  const lines = invoice.lines ?? [];

  return (
    <Modal title={`請求明細 — ${invoice.invoiceNo}`} onClose={onClose} width={900}
           footer={<><Spacer /><Button onClick={onClose}>閉じる</Button></>}>
      <p style={{ marginTop: 0, color: 'var(--text-weak)' }}>
        {date(invoice.invoiceDate)}／{invoice.partnerName} 様／{invoice.subject}
        {invoice.billingYm ? `（${ym(invoice.billingYm)}分）` : ''}
      </p>

      <DataGrid
        rowKey="lineId"
        columns={[
          { key: 'lineNumber', header: '#', width: 40, align: 'center' },
          { key: 'itemName', header: '品目' },
          { key: 'quantity', header: '数量', align: 'right', width: 70, value: (r) => num(r.quantity, 0) },
          { key: 'unitName', header: '単位', width: 50, align: 'center' },
          { key: 'unitPrice', header: '単価', align: 'right', width: 120, value: (r) => yen(r.unitPrice) },
          { key: 'amount', header: '金額', align: 'right', width: 130, value: (r) => yen(r.amount) },
          { key: 'taxClassName', header: '税区分', width: 140 },
          { key: 'taxAmount', header: '消費税', align: 'right', width: 110, value: (r) => yen(r.taxAmount) },
        ]}
        rows={lines}
        maxHeight={340}
      />

      <Summary items={[
        { label: '税抜', value: `${yen(invoice.subTotal)} 円` },
        { label: '消費税', value: `${yen(invoice.taxAmount)} 円` },
        { label: '請求額', value: `${yen(invoice.totalAmount)} 円` },
        { label: '入金済', value: `${yen(invoice.receivedAmount)} 円` },
        { label: '未入金', value: `${yen(invoice.unpaidAmount)} 円` },
        { label: '支払期限', value: date(invoice.dueDate) },
      ]} />
    </Modal>
  );
}

/*========================================================================
 * 入金・消込
 *======================================================================*/

const RECEIPT_COLUMNS = [
  { key: 'receiptNo', header: '入金番号', width: 130 },
  { key: 'receiptDate', header: '入金日', width: 100, value: (r) => date(r.receiptDate) },
  { key: 'partnerName', header: '取引先', width: 180 },
  { key: 'payerName', header: '振込名義', width: 180 },
  { key: 'methodName', header: '方法', width: 80 },
  { key: 'bankName', header: '入金口座', width: 160 },
  { key: 'amount', header: '入金額', align: 'right', width: 130, value: (r) => yen(r.amount) },
  { key: 'appliedAmount', header: '消込済', align: 'right', width: 130, value: (r) => yen(r.appliedAmount) },
  {
    key: 'unappliedAmount', header: '未消込', align: 'right', width: 130,
    value: (r) => yen(r.unappliedAmount), tone: (r) => (r.unappliedAmount > 0 ? 'warn' : null),
  },
];

export function ReceiptView() {
  const session = useSession();
  const { master } = useSession();
  const [filter, setFilter] = useState({ from: null, to: null, partnerId: null, unappliedOnly: false });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [registering, setRegistering] = useState(false);
  const [detail, setDetail] = useState(null);
  const [canceling, setCanceling] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/accounting/receipts', applied), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.receiptId === selected) ?? null;
  const canEdit = session.canEdit('RECEIPT');

  const open = async (row) => {
    const r = await api.get(`/api/accounting/receipts/${row.receiptId}`);
    setDetail({ receipt: row, details: r.details });
  };

  return (
    <>
      <PageHead title="入金・消込"
                description="消込先を指定しない場合は、同じ取引先の期日が早い請求から順に自動で充てます。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="取引先">
          <Select items={master?.partners ?? []} valueKey="partnerId" labelKey="partnerName"
                  value={filter.partnerId} onChange={(v) => setFilter({ ...filter, partnerId: v })} numeric />
        </Field>
        <Field label="入金日 (から)"><DateInput value={filter.from} onChange={(v) => setFilter({ ...filter, from: v })} /></Field>
        <Field label="入金日 (まで)"><DateInput value={filter.to} onChange={(v) => setFilter({ ...filter, to: v })} /></Field>
        <Field label="絞り込み">
          <Select items={[{ value: '0', label: 'すべて' }, { value: '1', label: '未消込のみ' }]}
                  value={filter.unappliedOnly ? '1' : '0'}
                  onChange={(v) => setFilter({ ...filter, unappliedOnly: v === '1' })} empty={false} />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canEdit} onClick={() => setRegistering(true)}>入金を登録する</Button>
        <Button disabled={!current} onClick={() => open(current)}>消込明細を見る</Button>
        <Button kind="danger" disabled={!canEdit || !current} onClick={() => setCanceling(true)}>取り消す</Button>
        <Spacer />
        <CsvButton fileName="入金一覧" columns={RECEIPT_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={RECEIPT_COLUMNS} rows={rows} rowKey="receiptId"
                selected={selected} onSelect={setSelected} onOpen={open} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '入金額計', value: `${yen(rows.reduce((s, r) => s + r.amount, 0))} 円` },
        { label: '未消込計', value: `${yen(rows.reduce((s, r) => s + r.unappliedAmount, 0))} 円` },
      ]} />

      {registering && <ReceiptDialog onClose={() => setRegistering(false)}
                                     onSaved={() => { setMessage('入金を登録しました。'); list.reload(); }} />}

      {detail && (
        <Modal title={`消込明細 — ${detail.receipt.receiptNo}`} onClose={() => setDetail(null)} width={860}
               footer={<><Spacer /><Button onClick={() => setDetail(null)}>閉じる</Button></>}>
          <DataGrid
            rowKey="detailId"
            columns={[
              { key: 'invoiceNo', header: '請求番号', width: 140 },
              { key: 'subject', header: '件名' },
              { key: 'appliedAmount', header: '充当額', align: 'right', width: 130, value: (r) => yen(r.appliedAmount) },
            ]}
            rows={detail.details}
            emptyText="消込先がありません (前受金のままです)。"
          />
        </Modal>
      )}

      {canceling && current && (
        <ConfirmDialog
          title="入金の取り消し"
          message={`${current.receiptNo}（${current.partnerName} / ${yen(current.amount)} 円）を取り消します。\n消し込んだ請求は未入金に戻り、仕訳も取り消されます。`}
          okLabel="取り消す"
          onClose={() => setCanceling(false)}
          onOk={async () => {
            await api.post(`/api/accounting/receipts/${current.receiptId}/cancel`);
            setMessage(`${current.receiptNo} を取り消しました。`);
            list.reload();
          }}
        />
      )}
    </>
  );
}

function ReceiptDialog({ onClose, onSaved }) {
  const { master } = useSession();
  const codes = useCodes();
  const [f, setF] = useState({
    receiptDate: today(), method: 'TRANSFER', amount: 0, segmentCode: '01',
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  // 選んだ取引先の未入金を出して、自動消込の対象を見せる
  const unpaid = useAsync(
    () => (f.partnerId
      ? api.get('/api/accounting/invoices', { partnerId: f.partnerId, unpaidOnly: true })
      : Promise.resolve([])),
    [f.partnerId]);

  const rows = unpaid.data ?? [];
  const unpaidTotal = rows.reduce((s, r) => s + r.unpaidAmount, 0);

  return (
    <EditDialog title="入金の登録" onClose={onClose} width={860} saveLabel="登録する"
                onSave={async () => { await api.post('/api/accounting/receipts', f); onSaved(); }}>
      <Field label="入金日"><DateInput value={f.receiptDate} onChange={set('receiptDate')} /></Field>
      <Field label="取引先">
        <Select items={master?.partners ?? []} valueKey="partnerId" labelKey="partnerName"
                value={f.partnerId} onChange={set('partnerId')} numeric empty={false} />
      </Field>
      <Field label="振込名義" hint="通帳の表示と違う場合に入れます。">
        <TextInput value={f.payerName} onChange={set('payerName')} />
      </Field>
      <Field label="入金額"><NumberInput value={f.amount} onChange={set('amount')} /></Field>
      <Field label="入金方法"><CodeSelect table={codes.paymentMethods} value={f.method} onChange={set('method')} empty={false} /></Field>
      <Field label="入金口座"><TextInput value={f.bankName} onChange={set('bankName')} /></Field>
      <Field label="事業">
        <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                value={f.segmentCode} onChange={set('segmentCode')} empty={false} />
      </Field>
      <Field label="摘要" wide><TextInput value={f.remarks} onChange={set('remarks')} /></Field>

      <div className="form-section">
        この取引先の未入金 (期日が早いものから自動で充当します) — 合計 {yen(unpaidTotal)} 円
      </div>
      <div style={{ flex: '1 1 100%' }}>
        <DataGrid
          rowKey="invoiceId"
          columns={[
            { key: 'invoiceNo', header: '請求番号', width: 130 },
            { key: 'subject', header: '件名' },
            { key: 'dueDate', header: '支払期限', width: 100, value: (r) => date(r.dueDate) },
            { key: 'unpaidAmount', header: '未入金', align: 'right', width: 130, value: (r) => yen(r.unpaidAmount) },
          ]}
          rows={rows}
          emptyText={f.partnerId ? 'この取引先に未入金はありません (前受金として預かります)。' : '取引先を選んでください。'}
          maxHeight={220}
        />
      </div>
    </EditDialog>
  );
}

/*========================================================================
 * 支払管理
 *======================================================================*/

const PAYABLE_COLUMNS = [
  { key: 'payableNo', header: '買掛番号', width: 130 },
  { key: 'payableDate', header: '計上日', width: 100, value: (r) => date(r.payableDate) },
  { key: 'partnerName', header: '仕入先', width: 200 },
  { key: 'subject', header: '件名' },
  { key: 'totalAmount', header: '支払額', align: 'right', width: 130, value: (r) => yen(r.totalAmount) },
  { key: 'paidAmount', header: '支払済', align: 'right', width: 130, value: (r) => yen(r.paidAmount) },
  {
    key: 'unpaidAmount', header: '未払', align: 'right', width: 130,
    value: (r) => yen(r.unpaidAmount), tone: (r) => (r.unpaidAmount > 0 ? 'warn' : null),
  },
  {
    key: 'dueDate', header: '支払予定日', width: 110, value: (r) => date(r.dueDate),
    tone: (r) => (r.isOverdue ? 'danger' : null),
  },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
];

const PAYMENT_COLUMNS = [
  { key: 'paymentNo', header: '支払番号', width: 130 },
  { key: 'paymentDate', header: '支払日', width: 100, value: (r) => date(r.paymentDate) },
  { key: 'partnerName', header: '支払先', width: 200 },
  { key: 'amount', header: '支払額', align: 'right', width: 130, value: (r) => yen(r.amount) },
  { key: 'methodName', header: '方法', width: 80 },
  { key: 'remarks', header: '摘要' },
];

export function PayableView() {
  const session = useSession();
  const { master } = useSession();
  const [tab, setTab] = useState('payables');
  const [filter, setFilter] = useState({ partnerId: null, unpaidOnly: true, dueTo: null });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState([]);
  const [registering, setRegistering] = useState(false);
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState(null);

  const payables = useAsync(() => api.get('/api/accounting/payables', applied), [applied]);
  const payments = useAsync(() => api.get('/api/accounting/payments'), []);

  const rows = payables.data ?? [];
  const canEdit = session.canEdit('PAYABLE');
  const chosen = rows.filter((r) => selected.includes(r.payableId));
  const chosenTotal = chosen.reduce((s, r) => s + r.unpaidAmount, 0);

  const toggle = (id) => setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const columns = [
    {
      key: '_check', header: '選択', width: 50, align: 'center',
      value: (r) => (selected.includes(r.payableId) ? '✓' : ''),
    },
    ...PAYABLE_COLUMNS,
  ];

  return (
    <>
      <PageHead title="支払管理"
                description="原価計上から立った買掛を支払います。支払予定日は仕入先の締め・支払条件から決まります。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'payables', label: '買掛' },
        { key: 'payments', label: '支払実績' },
      ]} />

      {message && <Banner tone="ok">{message}</Banner>}

      {tab === 'payables' ? (
        <>
          <Filters onSearch={() => { setApplied({ ...filter }); setSelected([]); }}>
            <Field label="仕入先">
              <Select items={master?.partners ?? []} valueKey="partnerId" labelKey="partnerName"
                      value={filter.partnerId} onChange={(v) => setFilter({ ...filter, partnerId: v })} numeric />
            </Field>
            <Field label="支払予定 (まで)">
              <DateInput value={filter.dueTo} onChange={(v) => setFilter({ ...filter, dueTo: v })} />
            </Field>
            <Field label="絞り込み">
              <Select items={[{ value: '1', label: '未払のみ' }, { value: '0', label: 'すべて' }]}
                      value={filter.unpaidOnly ? '1' : '0'}
                      onChange={(v) => setFilter({ ...filter, unpaidOnly: v === '1' })} empty={false} />
            </Field>
          </Filters>

          <Toolbar>
            <Button kind="primary" disabled={!canEdit} onClick={() => setRegistering(true)}>買掛を登録する</Button>
            <Button disabled={!canEdit || chosen.length === 0} onClick={() => setPaying(true)}>
              選択した買掛を支払う{chosen.length > 0 ? ` (${chosen.length} 件 / ${yen(chosenTotal)} 円)` : ''}
            </Button>
            <Button disabled={selected.length === 0} onClick={() => setSelected([])}>選択を解除</Button>
            <Spacer />
            <CsvButton fileName="買掛一覧" columns={PAYABLE_COLUMNS} rows={rows} />
          </Toolbar>

          <Status loading={payables.loading} error={payables.error} />

          <DataGrid columns={columns} rows={rows} rowKey="payableId"
                    onSelect={(key) => toggle(key)} onOpen={(r) => toggle(r.payableId)}
                    emptyText="買掛がありません。発注から原価を計上すると立ちます。" />

          <Summary items={[
            { label: '件数', value: `${rows.length} 件` },
            { label: '未払計', value: `${yen(rows.reduce((s, r) => s + r.unpaidAmount, 0))} 円` },
            { label: '選択中', value: `${chosen.length} 件 / ${yen(chosenTotal)} 円` },
          ]} />
        </>
      ) : (
        <>
          <Toolbar>
            <Spacer />
            <CsvButton fileName="支払実績" columns={PAYMENT_COLUMNS} rows={payments.data ?? []} />
          </Toolbar>
          <Status loading={payments.loading} error={payments.error} />
          <DataGrid columns={PAYMENT_COLUMNS} rows={payments.data ?? []} rowKey="paymentId"
                    emptyText="支払の実績がありません。" />
        </>
      )}

      {registering && <PayableDialog onClose={() => setRegistering(false)}
                                     onSaved={() => { setMessage('買掛を登録しました。'); payables.reload(); }} />}

      {paying && (
        <PaymentDialog payables={chosen} onClose={() => setPaying(false)}
                       onDone={() => {
                         setMessage(`${chosen.length} 件・${yen(chosenTotal)} 円を支払いました。`);
                         setSelected([]);
                         payables.reload();
                         payments.reload();
                       }} />
      )}
    </>
  );
}

function PayableDialog({ onClose, onSaved }) {
  const { master } = useSession();
  const [f, setF] = useState({
    payableDate: today(), segmentCode: '01', amount: 0, taxAmount: 0,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const suppliers = (master?.partners ?? []).filter((p) => p.partnerType === 'SUPPLIER' || p.partnerType === 'SUBCON');

  // 仕入先の締め・支払条件から支払予定日を出す
  const due = useAsync(
    () => (f.partnerId
      ? api.get('/api/accounting/payables/due-date', { partnerId: f.partnerId, baseDate: f.payableDate })
      : Promise.resolve(null)),
    [f.partnerId, f.payableDate]);

  const amount = Number(f.amount ?? 0);
  const taxAmount = Math.floor(amount * 0.1);

  return (
    <EditDialog title="買掛の登録" onClose={onClose} width={720} saveLabel="登録する"
                onSave={async () => {
                  await api.post('/api/accounting/payables',
                    { ...f, taxAmount, dueDate: f.dueDate ?? due.data?.dueDate ?? null });
                  onSaved();
                }}>
      <Field label="計上日"><DateInput value={f.payableDate} onChange={set('payableDate')} /></Field>
      <Field label="仕入先">
        <Select items={suppliers} valueKey="partnerId" labelKey="partnerName" value={f.partnerId}
                onChange={set('partnerId')} numeric empty={false} />
      </Field>
      <Field label="事業">
        <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                value={f.segmentCode} onChange={set('segmentCode')} empty={false} />
      </Field>
      <Field label="件名" wide><TextInput value={f.subject} onChange={set('subject')} /></Field>
      <Field label="金額 (税抜)"><NumberInput value={f.amount} onChange={set('amount')} /></Field>
      <Field label="消費税 (10%)">
        <div className="input input-number" style={{ background: '#f7f9fc' }}>{yen(taxAmount)}</div>
      </Field>
      <Field label="税込金額">
        <div className="input input-number" style={{ background: '#f7f9fc', fontWeight: 600 }}>{yen(amount + taxAmount)}</div>
      </Field>
      <Field label="支払予定日" hint="仕入先の締め・支払条件から自動で入ります。">
        <DateInput value={f.dueDate ?? due.data?.dueDate ?? null} onChange={set('dueDate')} />
      </Field>
    </EditDialog>
  );
}

function PaymentDialog({ payables, onClose, onDone }) {
  const codes = useCodes();
  const total = payables.reduce((s, r) => s + r.unpaidAmount, 0);
  const [f, setF] = useState({
    paymentDate: today(), method: 'TRANSFER', amount: total,
    partnerId: payables[0]?.partnerId ?? null,
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const partners = new Set(payables.map((p) => p.partnerId));

  return (
    <EditDialog title="支払の実行" onClose={onClose} width={760} saveLabel="支払う"
                onSave={async () => {
                  if (partners.size > 1) throw new Error('支払先が違う買掛は、まとめて支払えません。');
                  await api.post('/api/accounting/payments',
                    { ...f, payableIds: payables.map((p) => p.payableId) });
                  onDone();
                }}>
      {partners.size > 1 && (
        <Banner tone="error">
          支払先が {partners.size} 社にまたがっています。同じ仕入先の買掛だけを選んでください。
        </Banner>
      )}

      <Field label="支払日"><DateInput value={f.paymentDate} onChange={set('paymentDate')} /></Field>
      <Field label="支払先">
        <div className="input" style={{ background: '#f7f9fc' }}>{payables[0]?.partnerName ?? ''}</div>
      </Field>
      <Field label="支払額"><NumberInput value={f.amount} onChange={set('amount')} /></Field>
      <Field label="支払方法"><CodeSelect table={codes.paymentMethods} value={f.method} onChange={set('method')} empty={false} /></Field>
      <Field label="摘要" wide><TextInput value={f.remarks} onChange={set('remarks')} /></Field>

      <div className="form-section">支払う買掛 ({payables.length} 件 / {yen(total)} 円)</div>
      <div style={{ flex: '1 1 100%' }}>
        <DataGrid
          rowKey="payableId"
          columns={[
            { key: 'payableNo', header: '買掛番号', width: 130 },
            { key: 'subject', header: '件名' },
            { key: 'dueDate', header: '支払予定日', width: 110, value: (r) => date(r.dueDate) },
            { key: 'unpaidAmount', header: '未払', align: 'right', width: 130, value: (r) => yen(r.unpaidAmount) },
          ]}
          rows={payables}
          maxHeight={220}
        />
      </div>
    </EditDialog>
  );
}

/*========================================================================
 * 仕訳
 *======================================================================*/

const JOURNAL_COLUMNS = [
  { key: 'journalNo', header: '仕訳番号', width: 130 },
  { key: 'journalDate', header: '日付', width: 100, value: (r) => date(r.journalDate) },
  { key: 'segmentName', header: '事業', width: 150 },
  { key: 'summary', header: '摘要' },
  { key: 'totalAmount', header: '金額', align: 'right', width: 140, value: (r) => yen(r.totalAmount) },
  { key: 'sourceType', header: '発生元', width: 100 },
  {
    key: 'status', header: '状態', width: 90, align: 'center',
    value: (r) => (r.status === 'FIXED' ? '確定' : r.status === 'CANCELED' ? '取消' : r.status),
    tone: (r) => (r.status === 'CANCELED' ? 'weak' : null),
  },
  { key: 'createdAt', header: '作成日時', width: 140, value: (r) => dateTime(r.createdAt) },
];

export function JournalView() {
  const session = useSession();
  const { master } = useSession();
  const [filter, setFilter] = useState({ from: null, to: null, segmentCode: null, keyword: '' });
  const [applied, setApplied] = useState(filter);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [canceling, setCanceling] = useState(false);
  const [message, setMessage] = useState(null);

  const list = useAsync(() => api.get('/api/accounting/journals', applied), [applied]);
  const rows = list.data ?? [];
  const current = rows.find((r) => r.journalId === selected) ?? null;
  const canEdit = session.canEdit('JOURNAL');

  const open = async (row) => setDetail(await api.get(`/api/accounting/journals/${row.journalId}`));

  return (
    <>
      <PageHead title="仕訳"
                description="請求・入金・原価・支払から自動で作られた仕訳です。借方と貸方は必ず一致します。" />

      <Filters onSearch={() => setApplied({ ...filter })}>
        <Field label="事業">
          <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                  value={filter.segmentCode} onChange={(v) => setFilter({ ...filter, segmentCode: v })} />
        </Field>
        <Field label="日付 (から)"><DateInput value={filter.from} onChange={(v) => setFilter({ ...filter, from: v })} /></Field>
        <Field label="日付 (まで)"><DateInput value={filter.to} onChange={(v) => setFilter({ ...filter, to: v })} /></Field>
        <Field label="キーワード">
          <TextInput value={filter.keyword} onChange={(v) => setFilter({ ...filter, keyword: v })} placeholder="摘要" />
        </Field>
      </Filters>

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button disabled={!current} onClick={() => open(current)}>明細を見る</Button>
        <Button kind="danger" disabled={!canEdit || !current || current.status === 'CANCELED'}
                onClick={() => setCanceling(true)}>取り消す</Button>
        <Spacer />
        <CsvButton fileName="仕訳一覧" columns={JOURNAL_COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={list.loading} error={list.error} />

      <DataGrid columns={JOURNAL_COLUMNS} rows={rows} rowKey="journalId"
                selected={selected} onSelect={setSelected} onOpen={open} />

      <Summary items={[
        { label: '件数', value: `${rows.length} 件` },
        { label: '金額計', value: `${yen(rows.reduce((s, r) => s + r.totalAmount, 0))} 円` },
      ]} />

      {detail && (
        <Modal title={`仕訳明細 — ${detail.journalNo}`} onClose={() => setDetail(null)} width={880}
               footer={<><Spacer /><Button onClick={() => setDetail(null)}>閉じる</Button></>}>
          <p style={{ marginTop: 0, color: 'var(--text-weak)' }}>
            {date(detail.journalDate)}／{detail.segmentName}／{detail.summary}
          </p>
          <DataGrid
            rowKey="lineId"
            columns={[
              { key: 'lineNumber', header: '#', width: 40, align: 'center' },
              { key: 'debitCreditName', header: '貸借', width: 60, align: 'center' },
              { key: 'accountCode', header: '科目コード', width: 100 },
              { key: 'accountName', header: '勘定科目', width: 180 },
              { key: 'amount', header: '金額', align: 'right', width: 140, value: (r) => yen(r.amount) },
              { key: 'note', header: '摘要' },
            ]}
            rows={detail.lines ?? []}
            maxHeight={340}
          />
          <Summary items={[
            {
              label: '借方計',
              value: `${yen((detail.lines ?? []).filter((l) => l.debitCredit === 'D').reduce((s, l) => s + l.amount, 0))} 円`,
            },
            {
              label: '貸方計',
              value: `${yen((detail.lines ?? []).filter((l) => l.debitCredit === 'C').reduce((s, l) => s + l.amount, 0))} 円`,
            },
          ]} />
        </Modal>
      )}

      {canceling && current && (
        <ConfirmDialog
          title="仕訳の取り消し"
          message={`${current.journalNo}「${current.summary}」を取り消します。`}
          okLabel="取り消す"
          onClose={() => setCanceling(false)}
          onOk={async () => {
            await api.post(`/api/accounting/journals/${current.journalId}/cancel`);
            setMessage(`${current.journalNo} を取り消しました。`);
            list.reload();
          }}
        />
      )}
    </>
  );
}

/*========================================================================
 * 帳票・分析
 *======================================================================*/

export function ReportView() {
  const { master } = useSession();
  const [tab, setTab] = useState('pl');
  const [range, setRange] = useState({ from: firstOfMonth(`${new Date().getFullYear()}01`), to: today(), segmentCode: null });
  const [applied, setApplied] = useState(range);

  const pl = useAsync(() => api.get('/api/accounting/reports/segment-pl'), []);
  const monthly = useAsync(() => api.get('/api/accounting/reports/monthly-sales', { months: 12 }), []);
  const tb = useAsync(() => api.get('/api/accounting/journals/trial-balance', applied), [applied]);

  const plColumns = [
    { key: 'segmentName', header: '事業' },
    { key: 'invoiceCount', header: '請求件数', align: 'right', width: 90 },
    { key: 'salesAmount', header: '売上 (税抜)', align: 'right', width: 160, value: (r) => yen(r.salesAmount) },
    { key: 'costAmount', header: '原価', align: 'right', width: 160, value: (r) => yen(r.costAmount) },
    {
      key: 'grossProfit', header: '粗利', align: 'right', width: 160,
      value: (r) => yen(r.grossProfit), tone: (r) => (r.grossProfit < 0 ? 'danger' : null),
    },
    {
      key: 'grossMargin', header: '粗利率', align: 'right', width: 90,
      value: (r) => pct(r.grossMargin), tone: (r) => (r.grossProfit < 0 ? 'danger' : null),
    },
    {
      key: 'unpaidAmount', header: '未入金', align: 'right', width: 150,
      value: (r) => yen(r.unpaidAmount), tone: (r) => (r.unpaidAmount > 0 ? 'warn' : null),
    },
  ];

  const tbColumns = [
    { key: 'accountCode', header: '科目コード', width: 110 },
    { key: 'accountName', header: '勘定科目', width: 220 },
    { key: 'accountType', header: '区分', width: 100 },
    { key: 'debit', header: '借方', align: 'right', width: 170, value: (r) => yen(r.debit) },
    { key: 'credit', header: '貸方', align: 'right', width: 170, value: (r) => yen(r.credit) },
    {
      key: 'balance', header: '残高', align: 'right', width: 170,
      value: (r) => yen(r.debit - r.credit),
    },
  ];

  const monthlyRows = monthly.data ?? [];
  const months = [...new Set(monthlyRows.map((r) => r.billingMonth))].sort();
  const segments = [...new Set(monthlyRows.map((r) => r.segmentName))];

  return (
    <>
      <PageHead title="帳票・分析"
                description="事業別損益・月別売上・試算表をまとめて見ます。いずれも CSV に出せます。" />

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'pl', label: '事業別損益' },
        { key: 'monthly', label: '月別売上' },
        { key: 'tb', label: '試算表' },
      ]} />

      {tab === 'pl' && (
        <>
          <Toolbar>
            <Spacer />
            <CsvButton fileName="事業別損益" columns={plColumns} rows={pl.data ?? []} />
          </Toolbar>
          <Status loading={pl.loading} error={pl.error} />
          <DataGrid columns={plColumns} rows={pl.data ?? []} rowKey="segmentCode" />
          <Card title="この表の読み方">
            <p style={{ margin: 0, lineHeight: 1.9 }}>
              売上は請求 (税抜) の合計、原価は計上済みの実績原価の合計です。<br />
              用地取得や開発投資は引渡し・開業より前に出ていくため、
              ①戸建と②モールは進行中の案件があるほど粗利が赤く見えます。
              区画ごとの採算は「①住宅物件 → 区画別採算」、
              プロジェクトごとの消化は「②開発プロジェクト → 投資消化状況」で確認してください。
            </p>
          </Card>
        </>
      )}

      {tab === 'monthly' && (
        <>
          <Toolbar>
            <Spacer />
            <CsvButton fileName="月別売上"
                       columns={[
                         { key: 'billingMonth', header: '年月' },
                         { key: 'segmentName', header: '事業' },
                         { key: 'amount', header: '売上 (税抜)', csv: (r) => r.amount },
                       ]}
                       rows={monthlyRows} />
          </Toolbar>
          <Status loading={monthly.loading} error={monthly.error} />
          <div className="grid-wrap">
            <table className="grid">
              <thead>
                <tr>
                  <th style={{ width: 100 }}>年月</th>
                  {segments.map((s) => <th key={s} className="align-right">{s}</th>)}
                  <th className="align-right" style={{ width: 150 }}>合計</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => {
                  const cells = segments.map((s) =>
                    monthlyRows.find((r) => r.billingMonth === m && r.segmentName === s)?.amount ?? 0);
                  return (
                    <tr key={m}>
                      <td>{m}</td>
                      {cells.map((c, i) => <td key={segments[i]} className="align-right">{yen(c)}</td>)}
                      <td className="align-right"><b>{yen(cells.reduce((a, b) => a + b, 0))}</b></td>
                    </tr>
                  );
                })}
                {months.length === 0 && (
                  <tr><td className="grid-empty" colSpan={segments.length + 2}>請求がありません。</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'tb' && (
        <>
          <Filters onSearch={() => setApplied({ ...range })}>
            <Field label="事業">
              <Select items={master?.segments} valueKey="segmentCode" labelKey="segmentName"
                      value={range.segmentCode} onChange={(v) => setRange({ ...range, segmentCode: v })} />
            </Field>
            <Field label="日付 (から)"><DateInput value={range.from} onChange={(v) => setRange({ ...range, from: v })} /></Field>
            <Field label="日付 (まで)"><DateInput value={range.to} onChange={(v) => setRange({ ...range, to: v })} /></Field>
          </Filters>

          <Toolbar>
            <Spacer />
            <CsvButton fileName="試算表" columns={tbColumns} rows={tb.data ?? []} />
          </Toolbar>

          <Status loading={tb.loading} error={tb.error} />

          <DataGrid columns={tbColumns} rows={tb.data ?? []} rowKey="accountCode" />

          <Summary items={[
            { label: '借方計', value: `${yen((tb.data ?? []).reduce((s, r) => s + r.debit, 0))} 円` },
            { label: '貸方計', value: `${yen((tb.data ?? []).reduce((s, r) => s + r.credit, 0))} 円` },
          ]} />
          <p className="field-hint">借方計と貸方計が一致していれば、期間内の仕訳に欠けはありません。</p>
        </>
      )}
    </>
  );
}
