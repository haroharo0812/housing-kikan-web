/**
 * 入金と消込。
 *
 * 入金 1 件を、未入金の請求へ充当していく。手で選ぶこともできるし、
 * 取引先の古い請求から自動で充てることもできる (賃料や施設利用料のように
 * 毎月同じ金額が振り込まれる事業では自動消込が現実的)。
 */

import { db } from '../db/index.js';
import { dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { name } from '../lib/codes.js';
import { today } from '../lib/dates.js';
import * as master from './master.js';
import * as journals from './journals.js';
import { nextNumber } from './numbering.js';
import { BusinessError } from '../lib/errors.js';

/**
 * 入金を登録し、指定された請求へ充当する。
 * applications が空なら、その取引先の古い請求から自動で充てる。
 */
export async function create(receipt, { applications = null, createdBy = null, createJournal = true } = {}) {
  const accounts = await master.accounts(false);

  return db.transaction(async (tx) => {
    const receiptDate = receipt.receiptDate ?? today();
    const receiptNo = receipt.receiptNo || await nextNumber(tx, 'RCP', receiptDate);

    const receiptId = int(await tx.scalar(
      `INSERT INTO dbo.t_receipt
         (ReceiptNo, ReceiptDate, PartnerId, PayerName, Amount, AppliedAmount,
          Method, BankName, SegmentCode, Remarks, CreatedBy)
       VALUES (@No, @Date, @Partner, @Payer, @Amount, 0, @Method, @Bank, @Seg, @Remarks, @By);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
      {
        No: receiptNo, Date: receiptDate, Partner: receipt.partnerId,
        Payer: receipt.payerName ?? null, Amount: Number(receipt.amount ?? 0),
        Method: receipt.method || 'TRANSFER', Bank: receipt.bankName ?? null,
        Seg: receipt.segmentCode ?? null, Remarks: receipt.remarks ?? null, By: createdBy,
      }));

    const targets = applications && applications.length > 0
      ? applications
      : await autoMatch(tx, receipt.partnerId, Number(receipt.amount ?? 0));

    let applied = 0;
    for (const t of targets) {
      const amount = Number(t.amount ?? 0);
      if (amount <= 0) continue;
      await apply(tx, receiptId, t.invoiceId, amount);
      applied += amount;
    }

    await tx.execute('UPDATE dbo.t_receipt SET AppliedAmount = @Applied WHERE ReceiptId = @Id;',
      { Applied: applied, Id: receiptId });

    if (createJournal) {
      const journalId = await createReceiptJournal(tx,
        { ...receipt, receiptId, receiptNo, receiptDate }, accounts, createdBy);
      await tx.execute('UPDATE dbo.t_receipt SET JournalId = @Jid WHERE ReceiptId = @Id;',
        { Jid: journalId, Id: receiptId });
    }

    return { receiptId, appliedAmount: applied, appliedCount: targets.length };
  });
}

/** 取引先の未入金の請求を、期日の古い順に埋めていく。 */
async function autoMatch(tx, partnerId, amount) {
  const open = await tx.query(
    `SELECT InvoiceId, TotalAmount - ReceivedAmount AS Unpaid
     FROM dbo.t_invoice
     WHERE PartnerId = @Partner AND Status IN (N'OPEN', N'PARTIAL')
     ORDER BY ISNULL(DueDate, InvoiceDate), InvoiceId;`,
    { Partner: partnerId });

  const result = [];
  let remaining = amount;
  for (const row of open) {
    if (remaining <= 0) break;
    const unpaid = num(row.Unpaid);
    const apply = Math.min(remaining, unpaid);
    if (apply <= 0) continue;
    result.push({ invoiceId: int(row.InvoiceId), amount: apply });
    remaining -= apply;
  }
  return result;
}

/** 消込 1 件分。請求側の入金額と状態も更新する。 */
async function apply(tx, receiptId, invoiceId, amount) {
  await tx.execute(
    'INSERT INTO dbo.t_receipt_detail (ReceiptId, InvoiceId, AppliedAmount) VALUES (@R, @I, @A);',
    { R: receiptId, I: invoiceId, A: amount });

  await tx.execute(
    `UPDATE dbo.t_invoice
     SET ReceivedAmount = ReceivedAmount + @A,
         Status = CASE WHEN ReceivedAmount + @A >= TotalAmount THEN N'PAID'
                       WHEN ReceivedAmount + @A > 0            THEN N'PARTIAL'
                       ELSE Status END
     WHERE InvoiceId = @I;`,
    { A: amount, I: invoiceId });

  // 戸建の資金計画に紐づく請求なら、入金実績も合わせて更新する
  await tx.execute(
    `UPDATE s
     SET ReceivedAmount = i.ReceivedAmount,
         ReceivedDate   = CASE WHEN i.Status = N'PAID' THEN CAST(SYSDATETIME() AS DATE) ELSE s.ReceivedDate END,
         Status         = CASE WHEN i.Status = N'PAID' THEN N'RECEIVED' ELSE N'BILLED' END
     FROM dbo.t_contract_schedule s
     INNER JOIN dbo.t_invoice i ON i.InvoiceId = s.InvoiceId
     WHERE s.InvoiceId = @I;`,
    { I: invoiceId });
}

/** 入金の仕訳。借方 : 普通預金 (現金) / 貸方 : 売掛金。 */
async function createReceiptJournal(tx, receipt, accounts, createdBy) {
  const byCode = (code) => accounts.find((a) => a.accountCode === code)?.accountId;
  const bank = byCode(receipt.method === 'CASH' ? '1110' : '1120');
  const receivable = byCode('1130');

  return journals.create(tx, {
    journalDate: receipt.receiptDate,
    segmentCode: receipt.segmentCode ?? null,
    sourceType: 'RECEIPT',
    sourceId: receipt.receiptId,
    summary: `入金 ${receipt.payerName ?? ''} (${receipt.receiptNo})`.replace('  ', ' '),
    createdBy,
    lines: [
      {
        debitCredit: 'D', accountId: bank, amount: Number(receipt.amount ?? 0),
        partnerId: receipt.partnerId, note: receipt.payerName ?? null,
      },
      {
        debitCredit: 'C', accountId: receivable, amount: Number(receipt.amount ?? 0),
        partnerId: receipt.partnerId, note: '売掛金の回収',
      },
    ],
  });
}

/** 入金の取消。消込も戻す。 */
export async function cancel(receiptId) {
  await db.transaction(async (tx) => {
    // 消込を戻す前に、その入金が本当にあるかを確かめる。
    // 無いまま進めると「取り消せたように見えて何も起きない」状態になる。
    const exists = await tx.scalar(
      'SELECT COUNT(*) AS C FROM dbo.t_receipt WHERE ReceiptId = @Id;', { Id: receiptId });
    if (int(exists) === 0) throw new BusinessError('入金が見つかりません。');

    const details = await tx.query(
      'SELECT InvoiceId, AppliedAmount FROM dbo.t_receipt_detail WHERE ReceiptId = @Id;',
      { Id: receiptId });

    for (const d of details) {
      await tx.execute(
        `UPDATE dbo.t_invoice
         SET ReceivedAmount = ReceivedAmount - @A,
             Status = CASE WHEN ReceivedAmount - @A <= 0 THEN N'OPEN'
                           WHEN ReceivedAmount - @A < TotalAmount THEN N'PARTIAL'
                           ELSE N'PAID' END
         WHERE InvoiceId = @I;`,
        { A: num(d.AppliedAmount), I: int(d.InvoiceId) });
    }

    await tx.execute(
      `UPDATE j SET Status = N'CANCELED'
       FROM dbo.t_journal j
       INNER JOIN dbo.t_receipt rc ON rc.JournalId = j.JournalId
       WHERE rc.ReceiptId = @Id;`,
      { Id: receiptId });

    await tx.execute('DELETE FROM dbo.t_receipt WHERE ReceiptId = @Id;', { Id: receiptId });
  });
}

export async function search({ from = null, to = null, partnerId = null, segmentCode = null, unappliedOnly = false } = {}) {
  const rows = await db.query(
    `SELECT TOP (1000) r.*, p.PartnerName
     FROM dbo.t_receipt r
     INNER JOIN dbo.m_partner p ON p.PartnerId = r.PartnerId
     WHERE (@From IS NULL OR r.ReceiptDate >= @From)
       AND (@To   IS NULL OR r.ReceiptDate <= @To)
       AND (@Partner IS NULL OR r.PartnerId = @Partner)
       AND (@Seg IS NULL OR r.SegmentCode = @Seg)
       AND (@Unapplied = 0 OR r.AppliedAmount < r.Amount)
     ORDER BY r.ReceiptDate DESC, r.ReceiptId DESC;`,
    { From: from, To: to, Partner: partnerId, Seg: segmentCode, Unapplied: unappliedOnly ? 1 : 0 });

  return rows.map((r) => ({
    receiptId: int(r.ReceiptId),
    receiptNo: text(r.ReceiptNo),
    receiptDate: dateOnly(r.ReceiptDate),
    partnerId: int(r.PartnerId),
    partnerName: text(r.PartnerName),
    payerName: str(r.PayerName),
    amount: num(r.Amount),
    appliedAmount: num(r.AppliedAmount),
    unappliedAmount: num(r.Amount) - num(r.AppliedAmount),
    method: text(r.Method),
    methodName: name('paymentMethods', text(r.Method)),
    bankName: str(r.BankName),
    segmentCode: str(r.SegmentCode),
    journalId: intOrNull(r.JournalId),
    remarks: str(r.Remarks),
  }));
}

export async function details(receiptId) {
  const rows = await db.query(
    `SELECT d.*, i.InvoiceNo, i.Subject
     FROM dbo.t_receipt_detail d
     INNER JOIN dbo.t_invoice i ON i.InvoiceId = d.InvoiceId
     WHERE d.ReceiptId = @Id
     ORDER BY d.DetailId;`,
    { Id: receiptId });

  return rows.map((r) => ({
    detailId: int(r.DetailId),
    receiptId: int(r.ReceiptId),
    invoiceId: int(r.InvoiceId),
    invoiceNo: text(r.InvoiceNo),
    subject: text(r.Subject),
    appliedAmount: num(r.AppliedAmount),
  }));
}
