/**
 * 伝票の流れ。請求 → 入金 → 取り消し まで実際に書き込んで、元に戻るところまで見る。
 *
 * 書いたものは必ず取り消して片付ける。
 * 取り消しても伝票番号は戻らないが、残高と件数は元どおりになる。
 */

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { dbAvailable, login, stopServer } from './helpers.mjs';

let client = null;
let master = null;
let skipReason = null;

before(async () => {
  if (!await dbAvailable()) {
    skipReason = 'SQL Server (HousingErpDb) に接続できません。';
    return;
  }
  try {
    client = await login();
    master = await client.get('/api/master/bootstrap');
  } catch (e) {
    skipReason = e.message;
  }
});

after(async () => { await stopServer(); });

function db(name, fn) {
  test(name, async (t) => {
    if (skipReason) {
      t.skip(skipReason);
      return;
    }
    await fn(t);
  });
}

/** 税率ごとの税区分。 */
function taxOf(code) {
  return master.taxClasses.find((t) => t.taxClassCode === code);
}

db('請求を作ると、売上の仕訳も一緒に立つ', async () => {
  const partner = master.partners.find((p) => p.partnerType === 'CUSTOMER');
  const t10 = taxOf('T10');

  const journalsBefore = await client.get('/api/accounting/journals');

  const created = await client.post('/api/accounting/invoices', {
    invoiceDate: '2026-09-22',
    segmentCode: '05',
    subject: '自動テスト 請求',
    partnerId: partner.partnerId,
    dueDate: '2026-10-31',
    lines: [
      { itemName: '点検費用', quantity: 1, unitName: '回', unitPrice: 16_500, taxClassId: t10.taxClassId },
      { itemName: '部材費', quantity: 2, unitName: '個', unitPrice: 3_300, taxClassId: t10.taxClassId },
    ],
  });

  assert.ok(created.invoiceId > 0, '請求を作っても ID が返ってこない');

  try {
    const invoice = await client.get(`/api/accounting/invoices/${created.invoiceId}`);

    assert.equal(invoice.subTotal, 16_500 + 6_600);
    assert.equal(invoice.taxAmount, 2_310, '(16,500 + 6,600) × 10%');
    assert.equal(invoice.totalAmount, 25_410);
    assert.equal(invoice.unpaidAmount, 25_410);
    assert.equal(invoice.status, 'OPEN');
    assert.equal(invoice.lines.length, 2);
    assert.equal(invoice.lines.reduce((s, l) => s + l.taxAmount, 0), invoice.taxAmount);

    // 売上の仕訳が 1 本増えて、借方と貸方が一致している
    const journalsAfter = await client.get('/api/accounting/journals');
    assert.equal(journalsAfter.length, journalsBefore.length + 1, '仕訳が増えていない');

    assert.ok(invoice.journalId > 0, '請求に仕訳が紐づいていない');
    const journal = await client.get(`/api/accounting/journals/${invoice.journalId}`);
    const debit = journal.lines.filter((l) => l.debitCredit === 'D').reduce((s, l) => s + l.amount, 0);
    const credit = journal.lines.filter((l) => l.debitCredit === 'C').reduce((s, l) => s + l.amount, 0);
    assert.equal(debit, credit);
    assert.equal(debit, invoice.totalAmount, '売掛金が請求額と違う');
    assert.ok(journal.lines.some((l) => l.accountName === '売掛金'));
    assert.ok(journal.lines.some((l) => l.accountName === '仮受消費税'));
  } finally {
    await client.post(`/api/accounting/invoices/${created.invoiceId}/cancel`);
  }

  const canceled = await client.get(`/api/accounting/invoices/${created.invoiceId}`);
  assert.equal(canceled.status, 'CANCELED', '取り消せていない');
});

db('入金は期日が早い請求から自動で消し込まれる', async () => {
  const partner = master.partners.find((p) => p.partnerType === 'CUSTOMER');
  const t10 = taxOf('T10');

  const invoice = async (dueDate, unitPrice) => (await client.post('/api/accounting/invoices', {
    invoiceDate: '2026-09-22',
    segmentCode: '05',
    subject: `自動テスト 消込 ${dueDate}`,
    partnerId: partner.partnerId,
    dueDate,
    lines: [{ itemName: '点検費用', quantity: 1, unitName: '回', unitPrice, taxClassId: t10.taxClassId }],
  })).invoiceId;

  // わざと「後の期日」を先に作って、期日順に消し込まれるかを見る
  const later = await invoice('2026-12-31', 10_000);
  const earlier = await invoice('2026-10-31', 10_000);

  let receiptId = null;
  try {
    // 1 件ぶん + 少しだけ入金する
    const created = await client.post('/api/accounting/receipts', {
      receiptDate: '2026-09-22',
      partnerId: partner.partnerId,
      amount: 12_000,
      method: 'TRANSFER',
      segmentCode: '05',
      remarks: '自動テスト 入金',
    });
    receiptId = created.receiptId;
    assert.ok(receiptId > 0, '入金を作っても ID が返ってこない');

    const earlierAfter = await client.get(`/api/accounting/invoices/${earlier}`);
    const laterAfter = await client.get(`/api/accounting/invoices/${later}`);

    assert.equal(earlierAfter.receivedAmount, 11_000, '期日の早い請求が満額で消えていない');
    assert.equal(earlierAfter.status, 'PAID');
    assert.equal(laterAfter.receivedAmount, 1_000, '残りが次の請求に回っていない');
    assert.equal(laterAfter.status, 'PARTIAL');

    const detail = await client.get(`/api/accounting/receipts/${receiptId}`);
    assert.equal(detail.details.length, 2);
    assert.equal(detail.details.reduce((s, d) => s + d.appliedAmount, 0), 12_000);
  } finally {
    // 入金を取り消すと、請求は未入金に戻る
    if (receiptId) await client.post(`/api/accounting/receipts/${receiptId}/cancel`);
    await client.post(`/api/accounting/invoices/${earlier}/cancel`);
    await client.post(`/api/accounting/invoices/${later}/cancel`);
  }

  const restored = await client.get(`/api/accounting/invoices/${earlier}`);
  assert.equal(restored.receivedAmount, 0, '入金を取り消しても残高が戻っていない');
});

db('入金を取り消すと、消し込んだ請求も未入金に戻る', async () => {
  const partner = master.partners.find((p) => p.partnerType === 'CUSTOMER');
  const t10 = taxOf('T10');

  const { invoiceId } = await client.post('/api/accounting/invoices', {
    invoiceDate: '2026-09-22',
    segmentCode: '05',
    subject: '自動テスト 取消',
    partnerId: partner.partnerId,
    dueDate: '2026-10-31',
    lines: [{ itemName: '点検費用', quantity: 1, unitName: '回', unitPrice: 20_000, taxClassId: t10.taxClassId }],
  });

  const { receiptId } = await client.post('/api/accounting/receipts', {
    receiptDate: '2026-09-22',
    partnerId: partner.partnerId,
    amount: 22_000,
    method: 'TRANSFER',
    segmentCode: '05',
  });

  const paid = await client.get(`/api/accounting/invoices/${invoiceId}`);
  assert.equal(paid.status, 'PAID');

  await client.post(`/api/accounting/receipts/${receiptId}/cancel`);

  const back = await client.get(`/api/accounting/invoices/${invoiceId}`);
  assert.equal(back.receivedAmount, 0);
  assert.equal(back.unpaidAmount, back.totalAmount);
  assert.equal(back.status, 'OPEN');

  await client.post(`/api/accounting/invoices/${invoiceId}/cancel`);
});

db('請求の税額は、税率区分ごとに 1 回だけ端数処理される', async () => {
  const partner = master.partners.find((p) => p.partnerType === 'CUSTOMER');
  const t10 = taxOf('T10');
  const t08 = taxOf('T08');
  const tfree = taxOf('TFREE');

  // 明細ごとに丸めると 10% ぶんが 33+33+33=99 になるところ、まとめると 100
  const { invoiceId } = await client.post('/api/accounting/invoices', {
    invoiceDate: '2026-09-22',
    segmentCode: '04',
    subject: '自動テスト 複数税率',
    partnerId: partner.partnerId,
    dueDate: '2026-10-31',
    lines: [
      { itemName: '管理費1', quantity: 1, unitName: '月', unitPrice: 333, taxClassId: t10.taxClassId },
      { itemName: '管理費2', quantity: 1, unitName: '月', unitPrice: 333, taxClassId: t10.taxClassId },
      { itemName: '管理費3', quantity: 1, unitName: '月', unitPrice: 334, taxClassId: t10.taxClassId },
      { itemName: '食費', quantity: 1, unitName: '月', unitPrice: 58_000, taxClassId: t08.taxClassId },
      { itemName: '家賃', quantity: 1, unitName: '月', unitPrice: 86_000, taxClassId: tfree.taxClassId },
    ],
  });

  try {
    const invoice = await client.get(`/api/accounting/invoices/${invoiceId}`);

    assert.equal(invoice.subTotal, 1_000 + 58_000 + 86_000);
    assert.equal(invoice.taxAmount, 100 + 4_640, '税率ごとにまとめて丸めていない');
    assert.equal(invoice.lines.reduce((s, l) => s + l.taxAmount, 0), invoice.taxAmount);

    const free = invoice.lines.find((l) => l.itemName === '家賃');
    assert.equal(free.taxAmount, 0, '非課税の明細に税額がついている');
  } finally {
    await client.post(`/api/accounting/invoices/${invoiceId}/cancel`);
  }
});

db('取り消した請求は、売上にも未入金にも残らない', async () => {
  const partner = master.partners.find((p) => p.partnerType === 'CUSTOMER');
  const t10 = taxOf('T10');

  const plBefore = await client.get('/api/accounting/reports/segment-pl');
  const before = plBefore.find((p) => p.segmentCode === '05');

  const { invoiceId } = await client.post('/api/accounting/invoices', {
    invoiceDate: '2026-09-22',
    segmentCode: '05',
    subject: '自動テスト 損益',
    partnerId: partner.partnerId,
    dueDate: '2026-10-31',
    lines: [{ itemName: '点検費用', quantity: 1, unitName: '回', unitPrice: 50_000, taxClassId: t10.taxClassId }],
  });

  const during = (await client.get('/api/accounting/reports/segment-pl'))
    .find((p) => p.segmentCode === '05');
  assert.equal(during.salesAmount, before.salesAmount + 50_000, '売上に乗っていない');

  await client.post(`/api/accounting/invoices/${invoiceId}/cancel`);

  const restored = (await client.get('/api/accounting/reports/segment-pl'))
    .find((p) => p.segmentCode === '05');
  assert.equal(restored.salesAmount, before.salesAmount, '取り消したのに売上が残っている');
  assert.equal(restored.unpaidAmount, before.unpaidAmount, '取り消したのに未入金が残っている');
});
