/**
 * 支払管理。
 * 原価計上 (協力業者からの請求) を買掛金として立て、支払日にまとめて消し込む。
 * 支払条件 (締日・支払月数・支払日) は取引先マスタから取る。
 */

import { db } from '../db/index.js';
import { dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { name } from '../lib/codes.js';
import { addMonths, dayInMonth, parse, today } from '../lib/dates.js';
import { taxOf } from '../lib/tax.js';
import * as master from './master.js';
import * as journals from './journals.js';
import { nextNumber } from './numbering.js';

/*----------------------------------------------------------------
 * 債務の計上
 *--------------------------------------------------------------*/

/**
 * 支払期日。取引先の「締日 → 何か月後 → 支払日」で決める。
 * 締日を過ぎていれば翌月締めとして扱う。
 */
export function calcDueDate(baseDate, partner) {
  const closingDay = partner?.closingDay ?? 31;
  const months = partner?.paymentMonths ?? 1;
  const payDay = partner?.paymentDay ?? 31;

  const base = parse(baseDate);
  let closing = dayInMonth(base.getFullYear(), base.getMonth() + 1, closingDay);
  if (baseDate > closing) closing = addMonths(closing, 1);

  const target = parse(addMonths(closing, months));
  return dayInMonth(target.getFullYear(), target.getMonth() + 1, payDay);
}

/** 事業ごとの原価科目。 */
function costAccountCode(segmentCode) {
  switch (segmentCode) {
    case '01': return '5120'; // 完成工事原価
    case '02': return '5130'; // 外注費 (開発)
    case '03': return '5160'; // 賃貸原価
    case '04': return '5170'; // 施設運営原価
    case '05': return '6140'; // 修繕費
    default: return '5130';
  }
}

/**
 * 買掛金を立てる。
 * 呼び出し側が既にトランザクションを開いている場合は tx を渡す。
 */
export async function create(payable, { createdBy = null, createJournal = true, tx = null } = {}) {
  const accounts = await master.accounts(false);
  const partner = await master.getPartner(payable.partnerId);

  const run = async (t) => {
    const payableDate = payable.payableDate ?? today();
    const payableNo = payable.payableNo || await nextNumber(t, 'PAY', payableDate);
    const amount = Number(payable.amount ?? 0);
    const taxAmount = payable.taxAmount === undefined || payable.taxAmount === null
      ? taxOf(amount, 0.10)
      : Number(payable.taxAmount);
    const totalAmount = amount + taxAmount;
    const dueDate = payable.dueDate ?? calcDueDate(payableDate, partner);

    const payableId = int(await t.scalar(
      `INSERT INTO dbo.t_payable
         (PayableNo, PayableDate, PartnerId, SegmentCode, SourceType, SourceId, Subject,
          Amount, TaxAmount, TotalAmount, PaidAmount, DueDate, Status, CreatedBy)
       VALUES (@No, @Date, @Partner, @Seg, @SrcType, @SrcId, @Subject,
               @Amount, @Tax, @Total, 0, @Due, N'OPEN', @By);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
      {
        No: payableNo, Date: payableDate, Partner: payable.partnerId,
        Seg: payable.segmentCode ?? null, SrcType: payable.sourceType ?? null,
        SrcId: payable.sourceId ?? null, Subject: payable.subject ?? '',
        Amount: amount, Tax: taxAmount, Total: totalAmount, Due: dueDate, By: createdBy,
      }));

    if (createJournal) {
      const byCode = (code) => accounts.find((a) => a.accountCode === code)?.accountId;
      const lines = [{
        debitCredit: 'D', accountId: byCode(costAccountCode(payable.segmentCode)),
        amount, partnerId: payable.partnerId, note: payable.subject,
      }];
      if (taxAmount > 0) {
        lines.push({
          debitCredit: 'D', accountId: byCode('1410'), amount: taxAmount,
          partnerId: payable.partnerId, note: '消費税',
        });
      }
      lines.push({
        debitCredit: 'C', accountId: byCode('2110'), amount: totalAmount,
        partnerId: payable.partnerId, note: payable.subject,
      });

      const journalId = await journals.create(t, {
        journalDate: payableDate,
        segmentCode: payable.segmentCode ?? null,
        sourceType: 'COST',
        sourceId: payableId,
        summary: `${payable.subject} (${payableNo})`,
        createdBy,
        lines,
      });

      await t.execute('UPDATE dbo.t_payable SET JournalId = @Jid WHERE PayableId = @Id;',
        { Jid: journalId, Id: payableId });
    }

    return payableId;
  };

  return tx ? run(tx) : db.transaction(run);
}

/*----------------------------------------------------------------
 * 支払
 *--------------------------------------------------------------*/

/** 支払を登録し、指定された債務を期日の古い順に消し込む。 */
export async function pay(payment, payableIds, { createdBy = null, createJournal = true } = {}) {
  const accounts = await master.accounts(false);

  return db.transaction(async (tx) => {
    const paymentDate = payment.paymentDate ?? today();
    const paymentNo = payment.paymentNo || await nextNumber(tx, 'PMT', paymentDate);

    const paymentId = int(await tx.scalar(
      `INSERT INTO dbo.t_payment (PaymentNo, PaymentDate, PartnerId, Amount, Method, Remarks, CreatedBy)
       VALUES (@No, @Date, @Partner, @Amount, @Method, @Remarks, @By);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
      {
        No: paymentNo, Date: paymentDate, Partner: payment.partnerId,
        Amount: Number(payment.amount ?? 0), Method: payment.method || 'TRANSFER',
        Remarks: payment.remarks ?? null, By: createdBy,
      }));

    let remaining = Number(payment.amount ?? 0);
    let appliedCount = 0;

    for (const payableId of payableIds ?? []) {
      if (remaining <= 0) break;

      const unpaid = await tx.scalar(
        'SELECT TotalAmount - PaidAmount AS Unpaid FROM dbo.t_payable WHERE PayableId = @Id;',
        { Id: payableId });
      if (unpaid === null || unpaid === undefined) continue;

      const apply = Math.min(remaining, num(unpaid));
      if (apply <= 0) continue;

      await tx.execute(
        'INSERT INTO dbo.t_payment_detail (PaymentId, PayableId, AppliedAmount) VALUES (@P, @Pa, @A);',
        { P: paymentId, Pa: payableId, A: apply });

      await tx.execute(
        `UPDATE dbo.t_payable
         SET PaidAmount = PaidAmount + @A,
             Status = CASE WHEN PaidAmount + @A >= TotalAmount THEN N'PAID'
                           WHEN PaidAmount + @A > 0            THEN N'PARTIAL'
                           ELSE Status END
         WHERE PayableId = @Id;`,
        { A: apply, Id: payableId });

      remaining -= apply;
      appliedCount++;
    }

    if (createJournal) {
      const byCode = (code) => accounts.find((a) => a.accountCode === code)?.accountId;
      const journalId = await journals.create(tx, {
        journalDate: paymentDate,
        sourceType: 'PAYMENT',
        sourceId: paymentId,
        summary: `支払 (${paymentNo})`,
        createdBy,
        lines: [
          { debitCredit: 'D', accountId: byCode('2110'), amount: Number(payment.amount ?? 0), partnerId: payment.partnerId },
          {
            debitCredit: 'C',
            accountId: byCode(payment.method === 'CASH' ? '1110' : '1120'),
            amount: Number(payment.amount ?? 0),
            partnerId: payment.partnerId,
          },
        ],
      });
      await tx.execute('UPDATE dbo.t_payment SET JournalId = @Jid WHERE PaymentId = @Id;',
        { Jid: journalId, Id: paymentId });
    }

    return { paymentId, appliedCount };
  });
}

/*----------------------------------------------------------------
 * 参照
 *--------------------------------------------------------------*/

export async function search({ segmentCode = null, partnerId = null, unpaidOnly = false, dueTo = null } = {}) {
  const rows = await db.query(
    `SELECT TOP (1000) p.*, pt.PartnerName
     FROM dbo.t_payable p
     INNER JOIN dbo.m_partner pt ON pt.PartnerId = p.PartnerId
     WHERE (@Seg IS NULL OR p.SegmentCode = @Seg)
       AND (@Partner IS NULL OR p.PartnerId = @Partner)
       AND (@Unpaid = 0 OR p.Status IN (N'OPEN', N'PARTIAL'))
       AND (@DueTo IS NULL OR p.DueDate <= @DueTo)
     ORDER BY p.DueDate, p.PayableId;`,
    { Seg: segmentCode, Partner: partnerId, Unpaid: unpaidOnly ? 1 : 0, DueTo: dueTo });

  const now = today();
  return rows.map((r) => {
    const due = dateOnly(r.DueDate);
    const unpaid = num(r.TotalAmount) - num(r.PaidAmount);
    return {
      payableId: int(r.PayableId),
      payableNo: text(r.PayableNo),
      payableDate: dateOnly(r.PayableDate),
      partnerId: int(r.PartnerId),
      partnerName: text(r.PartnerName),
      segmentCode: str(r.SegmentCode),
      sourceType: str(r.SourceType),
      sourceId: intOrNull(r.SourceId),
      subject: text(r.Subject),
      amount: num(r.Amount),
      taxAmount: num(r.TaxAmount),
      totalAmount: num(r.TotalAmount),
      paidAmount: num(r.PaidAmount),
      unpaidAmount: unpaid,
      dueDate: due,
      status: text(r.Status),
      statusName: name('payableStatuses', text(r.Status)),
      journalId: intOrNull(r.JournalId),
      isOverdue: unpaid > 0 && !!due && due < now,
    };
  });
}

export async function payments({ from = null, to = null, partnerId = null } = {}) {
  const rows = await db.query(
    `SELECT TOP (500) p.*, pt.PartnerName
     FROM dbo.t_payment p
     INNER JOIN dbo.m_partner pt ON pt.PartnerId = p.PartnerId
     WHERE (@From IS NULL OR p.PaymentDate >= @From)
       AND (@To   IS NULL OR p.PaymentDate <= @To)
       AND (@Partner IS NULL OR p.PartnerId = @Partner)
     ORDER BY p.PaymentDate DESC, p.PaymentId DESC;`,
    { From: from, To: to, Partner: partnerId });

  return rows.map((r) => ({
    paymentId: int(r.PaymentId),
    paymentNo: text(r.PaymentNo),
    paymentDate: dateOnly(r.PaymentDate),
    partnerId: int(r.PartnerId),
    partnerName: text(r.PartnerName),
    amount: num(r.Amount),
    method: text(r.Method),
    methodName: name('paymentMethods', text(r.Method)),
    journalId: intOrNull(r.JournalId),
    remarks: str(r.Remarks),
  }));
}
