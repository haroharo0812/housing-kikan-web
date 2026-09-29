/**
 * 仕訳。請求・入金・支払・原価計上から自動で起こす。
 * 貸借が一致しない仕訳は登録できない。
 */

import { db } from '../db/index.js';
import { dateOnly, dateTime, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { today } from '../lib/dates.js';
import { nextNumber } from './numbering.js';

/**
 * 仕訳を 1 件作る。必ず伝票の登録と同じトランザクションで呼ぶ。
 *
 * @param tx トランザクション
 * @param journal {{journalDate, segmentCode, sourceType, sourceId, summary, createdBy, lines}}
 * @returns 仕訳 ID
 */
export async function create(tx, journal) {
  const lines = journal.lines ?? [];
  if (lines.length === 0) throw new BusinessError('仕訳明細がありません。');

  const debit = lines.filter((l) => l.debitCredit === 'D').reduce((s, l) => s + Number(l.amount ?? 0), 0);
  const credit = lines.filter((l) => l.debitCredit === 'C').reduce((s, l) => s + Number(l.amount ?? 0), 0);
  if (debit !== credit) {
    throw new BusinessError(
      `貸借が一致していません。借方 ${debit.toLocaleString()} 円 / 貸方 ${credit.toLocaleString()} 円`);
  }

  const journalDate = journal.journalDate ?? today();
  const journalNo = journal.journalNo || await nextNumber(tx, 'JNL', journalDate);

  const journalId = int(await tx.scalar(
    `INSERT INTO dbo.t_journal
       (JournalNo, JournalDate, SegmentCode, SourceType, SourceId, Summary, TotalAmount, Status, CreatedBy)
     VALUES (@No, @Date, @Seg, @SrcType, @SrcId, @Summary, @Total, N'FIXED', @By);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
    {
      No: journalNo, Date: journalDate, Seg: journal.segmentCode ?? null,
      SrcType: journal.sourceType ?? null, SrcId: journal.sourceId ?? null,
      Summary: journal.summary ?? '', Total: debit, By: journal.createdBy ?? null,
    }));

  let lineNo = 0;
  for (const line of lines) {
    lineNo++;
    await tx.execute(
      `INSERT INTO dbo.t_journal_line
         (JournalId, LineNumber, DebitCredit, AccountId, Amount, TaxClassId, TaxAmount,
          PartnerId, DepartmentId, Note)
       VALUES (@Jid, @LineNo, @Dc, @Account, @Amount, @Tax, @TaxAmount, @Partner, @Dept, @Note);`,
      {
        Jid: journalId, LineNo: lineNo, Dc: line.debitCredit, Account: line.accountId,
        Amount: Number(line.amount ?? 0), Tax: line.taxClassId ?? null,
        TaxAmount: Number(line.taxAmount ?? 0), Partner: line.partnerId ?? null,
        Dept: line.departmentId ?? null, Note: line.note ?? null,
      });
  }

  return journalId;
}

/** 仕訳を取り消す。元の行は消さずに状態だけ変える。 */
export async function cancel(journalId) {
  await db.execute("UPDATE dbo.t_journal SET Status = N'CANCELED' WHERE JournalId = @Id;", { Id: journalId });
}

function shape(r) {
  return {
    journalId: int(r.JournalId),
    journalNo: text(r.JournalNo),
    journalDate: dateOnly(r.JournalDate),
    segmentCode: str(r.SegmentCode),
    segmentName: text(r.SegmentName),
    sourceType: str(r.SourceType),
    sourceId: intOrNull(r.SourceId),
    summary: text(r.Summary),
    totalAmount: num(r.TotalAmount),
    status: text(r.Status),
    createdBy: intOrNull(r.CreatedBy),
    createdAt: dateTime(r.CreatedAt),
  };
}

export async function search({ from = null, to = null, segmentCode = null, keyword = null } = {}) {
  const rows = await db.query(
    `SELECT TOP (1000) j.*, ISNULL(g.SegmentName, N'') AS SegmentName
     FROM dbo.t_journal j
     LEFT JOIN dbo.m_segment g ON g.SegmentCode = j.SegmentCode
     WHERE (@From IS NULL OR j.JournalDate >= @From)
       AND (@To   IS NULL OR j.JournalDate <= @To)
       AND (@Seg  IS NULL OR j.SegmentCode = @Seg)
       AND (@Kw   IS NULL OR j.Summary LIKE @Kw OR j.JournalNo LIKE @Kw)
     ORDER BY j.JournalDate DESC, j.JournalId DESC;`,
    { From: from, To: to, Seg: segmentCode, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shape);
}

export async function lines(journalId) {
  const rows = await db.query(
    `SELECT l.*, a.AccountCode, a.AccountName
     FROM dbo.t_journal_line l
     INNER JOIN dbo.m_account a ON a.AccountId = l.AccountId
     WHERE l.JournalId = @Id
     ORDER BY l.LineNumber;`,
    { Id: journalId });

  return rows.map((r) => ({
    lineId: int(r.LineId),
    journalId: int(r.JournalId),
    lineNumber: int(r.LineNumber),
    debitCredit: text(r.DebitCredit),
    debitCreditName: text(r.DebitCredit) === 'D' ? '借方' : '貸方',
    accountId: int(r.AccountId),
    accountCode: text(r.AccountCode),
    accountName: text(r.AccountName),
    amount: num(r.Amount),
    taxClassId: intOrNull(r.TaxClassId),
    taxAmount: num(r.TaxAmount),
    partnerId: intOrNull(r.PartnerId),
    departmentId: intOrNull(r.DepartmentId),
    note: str(r.Note),
  }));
}

export async function get(journalId) {
  const r = await db.first(
    `SELECT j.*, ISNULL(g.SegmentName, N'') AS SegmentName
     FROM dbo.t_journal j
     LEFT JOIN dbo.m_segment g ON g.SegmentCode = j.SegmentCode
     WHERE j.JournalId = @Id;`,
    { Id: journalId });
  if (!r) return null;

  const journal = shape(r);
  journal.lines = await lines(journalId);
  journal.debitTotal = journal.lines.filter((l) => l.debitCredit === 'D').reduce((s, l) => s + l.amount, 0);
  journal.creditTotal = journal.lines.filter((l) => l.debitCredit === 'C').reduce((s, l) => s + l.amount, 0);
  journal.isBalanced = journal.debitTotal === journal.creditTotal;
  return journal;
}

/** 試算表。期間内の科目別の借方・貸方合計。 */
export async function trialBalance(from, to, segmentCode = null) {
  const rows = await db.query(
    `SELECT a.AccountCode, a.AccountName, a.AccountType,
            SUM(CASE WHEN l.DebitCredit = N'D' THEN l.Amount ELSE 0 END) AS Debit,
            SUM(CASE WHEN l.DebitCredit = N'C' THEN l.Amount ELSE 0 END) AS Credit
     FROM dbo.t_journal j
     INNER JOIN dbo.t_journal_line l ON l.JournalId = j.JournalId
     INNER JOIN dbo.m_account a      ON a.AccountId = l.AccountId
     WHERE j.Status = N'FIXED'
       AND j.JournalDate BETWEEN @From AND @To
       AND (@Seg IS NULL OR j.SegmentCode = @Seg)
     GROUP BY a.AccountCode, a.AccountName, a.AccountType
     ORDER BY a.AccountCode;`,
    { From: from, To: to, Seg: segmentCode });

  return rows.map((r) => ({
    accountCode: text(r.AccountCode),
    accountName: text(r.AccountName),
    accountType: text(r.AccountType),
    debit: num(r.Debit),
    credit: num(r.Credit),
  }));
}
