/**
 * 請求。5 事業すべての売上請求をここに集約する。
 * Windows 版の InvoiceService.cs に対応する。
 *
 * 明細から税額と合計を組み立て、同時に売上の仕訳 (売掛金 / 売上高・仮受消費税) を起こす。
 * 入金の消込は receipts.js が行い、その結果が ReceivedAmount と Status に返ってくる。
 */

import { db } from '../db/index.js';
import { dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { name } from '../lib/codes.js';
import { endOfNextMonth, today } from '../lib/dates.js';
import { fillTotals } from '../lib/tax.js';
import * as master from './master.js';
import * as journals from './journals.js';
import { nextNumber } from './numbering.js';

/*----------------------------------------------------------------
 * 登録
 *--------------------------------------------------------------*/

/**
 * 請求を登録し、売上の仕訳を起こす。
 * 呼び出し側が既にトランザクションを開いている場合は tx を渡す。
 */
export async function create(invoice, { createdBy = null, createJournal = true, tx = null } = {}) {
  const taxClasses = await master.taxClasses();
  const accounts = await master.accounts(false);

  const run = async (t) => createIn(t, invoice, { taxClasses, accounts, createdBy, createJournal });
  return tx ? run(tx) : db.transaction(run);
}

async function createIn(tx, invoice, { taxClasses, accounts, createdBy, createJournal }) {
  const lines = invoice.lines ?? [];
  if (lines.length === 0) throw new BusinessError('請求明細がありません。');

  const totals = fillTotals(lines, taxClasses);
  invoice.subTotal = totals.subTotal;
  invoice.taxAmount = totals.taxAmount;
  invoice.totalAmount = totals.totalAmount;

  const invoiceDate = invoice.invoiceDate ?? today();
  const invoiceNo = invoice.invoiceNo || await nextNumber(tx, 'INV', invoiceDate);
  const dueDate = invoice.dueDate ?? endOfNextMonth(invoiceDate);

  const invoiceId = int(await tx.scalar(
    `INSERT INTO dbo.t_invoice
       (InvoiceNo, InvoiceDate, SegmentCode, SourceType, SourceId, PartnerId, BillingYm,
        Subject, SubTotal, TaxAmount, TotalAmount, ReceivedAmount, DueDate, Status, Remarks, CreatedBy)
     VALUES (@No, @Date, @Seg, @SrcType, @SrcId, @Partner, @Ym,
             @Subject, @Sub, @Tax, @Total, 0, @Due, N'OPEN', @Remarks, @By);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
    {
      No: invoiceNo, Date: invoiceDate, Seg: invoice.segmentCode, SrcType: invoice.sourceType ?? 'OTHER',
      SrcId: invoice.sourceId ?? null, Partner: invoice.partnerId, Ym: invoice.billingYm ?? null,
      Subject: invoice.subject ?? '', Sub: totals.subTotal, Tax: totals.taxAmount,
      Total: totals.totalAmount, Due: dueDate, Remarks: invoice.remarks ?? null, By: createdBy,
    }));

  let lineNo = 0;
  for (const line of lines) {
    lineNo++;
    await tx.execute(
      `INSERT INTO dbo.t_invoice_line
         (InvoiceId, LineNumber, ItemId, ItemName, Quantity, UnitName, UnitPrice,
          Amount, TaxClassId, TaxAmount, AccountId, Note)
       VALUES (@Iid, @LineNo, @Item, @Name, @Qty, @Unit, @Price, @Amount, @Tax, @TaxAmount, @Account, @Note);`,
      {
        Iid: invoiceId, LineNo: lineNo, Item: line.itemId ?? null, Name: line.itemName ?? '',
        Qty: Number(line.quantity ?? 1), Unit: line.unitName ?? null,
        Price: Number(line.unitPrice ?? 0), Amount: Number(line.amount ?? 0),
        Tax: line.taxClassId ?? null, TaxAmount: Number(line.taxAmount ?? 0),
        Account: line.accountId ?? null, Note: line.note ?? null,
      });
  }

  if (createJournal) {
    const journalId = await createSalesJournal(tx, { ...invoice, invoiceId, invoiceNo, invoiceDate },
      accounts, createdBy);
    await tx.execute('UPDATE dbo.t_invoice SET JournalId = @Jid WHERE InvoiceId = @Id;',
      { Jid: journalId, Id: invoiceId });
  }

  return invoiceId;
}

/** 売上計上の仕訳。借方 : 売掛金 / 貸方 : 各売上科目 + 仮受消費税。 */
async function createSalesJournal(tx, invoice, accounts, createdBy) {
  const byCode = (code) => {
    const a = accounts.find((x) => x.accountCode === code);
    if (!a) throw new BusinessError(`勘定科目 ${code} がマスタにありません。`);
    return a.accountId;
  };

  const receivable = byCode('1130');   // 売掛金
  const taxPayable = byCode('2410');   // 仮受消費税
  const defaultSales = byCode('4110'); // 不動産売上高

  const lines = [{
    debitCredit: 'D', accountId: receivable, amount: invoice.totalAmount,
    partnerId: invoice.partnerId, note: invoice.subject,
  }];

  const groups = new Map();
  for (const line of invoice.lines) {
    const accountId = line.accountId ?? defaultSales;
    groups.set(accountId, (groups.get(accountId) ?? 0) + Number(line.amount ?? 0));
  }
  for (const [accountId, amount] of groups) {
    lines.push({ debitCredit: 'C', accountId, amount, partnerId: invoice.partnerId, note: invoice.subject });
  }

  if (invoice.taxAmount > 0) {
    lines.push({
      debitCredit: 'C', accountId: taxPayable, amount: invoice.taxAmount,
      partnerId: invoice.partnerId, note: '消費税',
    });
  }

  return journals.create(tx, {
    journalDate: invoice.invoiceDate,
    segmentCode: invoice.segmentCode,
    sourceType: 'INVOICE',
    sourceId: invoice.invoiceId,
    summary: `${invoice.subject} (${invoice.invoiceNo})`,
    createdBy,
    lines,
  });
}

/*----------------------------------------------------------------
 * 参照
 *--------------------------------------------------------------*/

export function shape(r) {
  const total = num(r.TotalAmount);
  const received = num(r.ReceivedAmount);
  const due = dateOnly(r.DueDate);
  const unpaid = total - received;

  return {
    invoiceId: int(r.InvoiceId),
    invoiceNo: text(r.InvoiceNo),
    invoiceDate: dateOnly(r.InvoiceDate),
    segmentCode: text(r.SegmentCode),
    segmentName: text(r.SegmentName),
    sourceType: text(r.SourceType),
    sourceTypeName: name('invoiceSources', text(r.SourceType)),
    sourceId: intOrNull(r.SourceId),
    partnerId: int(r.PartnerId),
    partnerName: text(r.PartnerName),
    billingYm: str(r.BillingYm),
    subject: text(r.Subject),
    subTotal: num(r.SubTotal),
    taxAmount: num(r.TaxAmount),
    totalAmount: total,
    receivedAmount: received,
    unpaidAmount: unpaid,
    dueDate: due,
    status: text(r.Status),
    statusName: name('invoiceStatuses', text(r.Status)),
    journalId: intOrNull(r.JournalId),
    remarks: str(r.Remarks),
    isOverdue: !!due && due < today() && unpaid > 0,
  };
}

export async function search({
  segmentCode = null, status = null, partnerId = null, billingYm = null,
  from = null, to = null, keyword = null, unpaidOnly = false,
} = {}) {
  const rows = await db.query(
    `SELECT TOP (1000) i.*, p.PartnerName, g.SegmentName
     FROM dbo.t_invoice i
     INNER JOIN dbo.m_partner p ON p.PartnerId  = i.PartnerId
     INNER JOIN dbo.m_segment g ON g.SegmentCode = i.SegmentCode
     WHERE (@Seg IS NULL OR i.SegmentCode = @Seg)
       AND (@Status IS NULL OR i.Status = @Status)
       AND (@Partner IS NULL OR i.PartnerId = @Partner)
       AND (@Ym IS NULL OR i.BillingYm = @Ym)
       AND (@From IS NULL OR i.InvoiceDate >= @From)
       AND (@To   IS NULL OR i.InvoiceDate <= @To)
       AND (@Kw IS NULL OR i.Subject LIKE @Kw OR i.InvoiceNo LIKE @Kw OR p.PartnerName LIKE @Kw)
       AND (@Unpaid = 0 OR i.Status IN (N'OPEN', N'PARTIAL'))
     ORDER BY i.InvoiceDate DESC, i.InvoiceId DESC;`,
    {
      Seg: segmentCode, Status: status, Partner: partnerId, Ym: billingYm,
      From: from, To: to, Kw: keyword ? `%${keyword}%` : null, Unpaid: unpaidOnly ? 1 : 0,
    });
  return rows.map(shape);
}

export async function lines(invoiceId) {
  const rows = await db.query(
    `SELECT l.*, ISNULL(t.TaxClassName, N'') AS TaxClassName
     FROM dbo.t_invoice_line l
     LEFT JOIN dbo.m_tax_class t ON t.TaxClassId = l.TaxClassId
     WHERE l.InvoiceId = @Id ORDER BY l.LineNumber;`,
    { Id: invoiceId });

  return rows.map((r) => ({
    lineId: int(r.LineId),
    invoiceId: int(r.InvoiceId),
    lineNumber: int(r.LineNumber),
    itemId: intOrNull(r.ItemId),
    itemName: text(r.ItemName),
    quantity: num(r.Quantity),
    unitName: str(r.UnitName),
    unitPrice: num(r.UnitPrice),
    amount: num(r.Amount),
    taxClassId: intOrNull(r.TaxClassId),
    taxClassName: text(r.TaxClassName),
    taxAmount: num(r.TaxAmount),
    accountId: intOrNull(r.AccountId),
    note: str(r.Note),
  }));
}

export async function get(invoiceId) {
  const r = await db.first(
    `SELECT i.*, p.PartnerName, g.SegmentName
     FROM dbo.t_invoice i
     INNER JOIN dbo.m_partner p ON p.PartnerId  = i.PartnerId
     INNER JOIN dbo.m_segment g ON g.SegmentCode = i.SegmentCode
     WHERE i.InvoiceId = @Id;`,
    { Id: invoiceId });
  if (!r) return null;

  const invoice = shape(r);
  invoice.lines = await lines(invoiceId);
  return invoice;
}

/** 滞納一覧 (支払期日を過ぎた未入金)。 */
export async function arrears({ segmentCode = null, minOverdueDays = 1 } = {}) {
  const rows = await db.query(
    `SELECT * FROM dbo.v_arrears
     WHERE (@Seg IS NULL OR SegmentCode = @Seg)
       AND OverdueDays >= @Days
     ORDER BY OverdueDays DESC, UnpaidAmount DESC;`,
    { Seg: segmentCode, Days: minOverdueDays });

  return rows.map((r) => ({
    invoiceId: int(r.InvoiceId),
    invoiceNo: text(r.InvoiceNo),
    segmentCode: text(r.SegmentCode),
    segmentName: text(r.SegmentName),
    partnerId: int(r.PartnerId),
    partnerName: text(r.PartnerName),
    billingYm: str(r.BillingYm),
    subject: text(r.Subject),
    totalAmount: num(r.TotalAmount),
    receivedAmount: num(r.ReceivedAmount),
    unpaidAmount: num(r.UnpaidAmount),
    dueDate: dateOnly(r.DueDate),
    overdueDays: int(r.OverdueDays),
  }));
}

/** 請求の取消。入金が付いている請求は取り消せない。 */
export async function cancel(invoiceId) {
  await db.transaction(async (tx) => {
    const received = await tx.scalar(
      'SELECT ReceivedAmount FROM dbo.t_invoice WHERE InvoiceId = @Id;', { Id: invoiceId });
    if (received !== null && Number(received) > 0) {
      throw new BusinessError('入金済の請求は取り消せません。先に入金を取り消してください。');
    }

    await tx.execute("UPDATE dbo.t_invoice SET Status = N'CANCELED' WHERE InvoiceId = @Id;", { Id: invoiceId });
    await tx.execute(
      `UPDATE j SET Status = N'CANCELED'
       FROM dbo.t_journal j
       INNER JOIN dbo.t_invoice i ON i.JournalId = j.JournalId
       WHERE i.InvoiceId = @Id;`,
      { Id: invoiceId });
  });
}

/** 月次請求をまとめて作るときに、二重作成を避けるための存在チェック。 */
export async function exists(sourceType, sourceId, billingYm) {
  const count = await db.scalar(
    `SELECT COUNT(*) AS C FROM dbo.t_invoice
     WHERE SourceType = @Type AND SourceId = @Id AND BillingYm = @Ym AND Status <> N'CANCELED';`,
    { Type: sourceType, Id: sourceId, Ym: billingYm });
  return int(count) > 0;
}
