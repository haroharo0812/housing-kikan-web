/**
 * ① 戸建住宅販売事業の契約まわり。
 *
 * 契約 → 承認 → 資金計画 (手付金・中間金・最終金) → 請求 → 入金 → 引渡し、という流れ。
 * 契約が承認されると区画の状態が「契約済」に変わり、引渡しで「引渡し済」になる。
 */

import { db } from '../db/index.js';
import { bool, dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { name, STANDARD_SCHEDULE } from '../lib/codes.js';
import { addDays, today } from '../lib/dates.js';
import { taxOf } from '../lib/tax.js';
import * as approval from './approval.js';
import * as invoices from './invoices.js';
import * as master from './master.js';
import { nextNumber } from './numbering.js';

export const TARGET_TYPE = 'CONTRACT';
export const SEGMENT = '01';

/*================ 金額 ================*/

/** 建物・オプションにのみ消費税を掛け、総額を組み立てる (土地の譲渡は非課税)。 */
export function calcAmounts(c) {
  const taxable = Number(c.buildingPrice ?? 0) + Number(c.optionPrice ?? 0);
  const taxAmount = taxOf(taxable, 0.10);
  const totalAmount = Number(c.landPrice ?? 0) + taxable + taxAmount;
  return {
    taxAmount,
    totalAmount,
    // 契約金額のうち、借入でまかなえない分。資金計画の確認に使う。
    ownFunds: totalAmount - Number(c.loanAmount ?? 0),
  };
}

/*================ 参照 ================*/

const SELECT = `
SELECT c.*, l.LotNo, l.LotName, p.PartnerName,
       ISNULL(b.PartnerName, N'') AS LoanBankName, ISNULL(u.UserName, N'') AS SalesUserName
FROM dbo.t_sales_contract c
INNER JOIN dbo.t_house_lot l ON l.LotId = c.LotId
INNER JOIN dbo.m_partner p   ON p.PartnerId = c.PartnerId
LEFT  JOIN dbo.m_partner b   ON b.PartnerId = c.LoanBankId
LEFT  JOIN dbo.m_user u      ON u.UserId = c.SalesUserId`;

function shape(r) {
  const total = num(r.TotalAmount);
  const loan = num(r.LoanAmount);
  return {
    contractId: int(r.ContractId),
    contractNo: text(r.ContractNo),
    contractDate: dateOnly(r.ContractDate),
    lotId: int(r.LotId),
    lotNo: text(r.LotNo),
    lotName: text(r.LotName),
    leadId: intOrNull(r.LeadId),
    partnerId: int(r.PartnerId),
    partnerName: text(r.PartnerName),
    contractType: text(r.ContractType),
    contractTypeName: name('contractTypes', text(r.ContractType)),
    landPrice: num(r.LandPrice),
    buildingPrice: num(r.BuildingPrice),
    optionPrice: num(r.OptionPrice),
    taxAmount: num(r.TaxAmount),
    totalAmount: total,
    depositAmount: num(r.DepositAmount),
    loanAmount: loan,
    ownFunds: total - loan,
    loanBankId: intOrNull(r.LoanBankId),
    loanBankName: text(r.LoanBankName),
    loanApproved: bool(r.LoanApproved),
    plannedHandover: dateOnly(r.PlannedHandover),
    salesUserId: intOrNull(r.SalesUserId),
    salesUserName: text(r.SalesUserName),
    status: text(r.Status),
    statusName: name('contractStatuses', text(r.Status)),
    cancelReason: str(r.CancelReason),
    remarks: str(r.Remarks),
  };
}

export async function search({ status = null, salesUserId = null, keyword = null, from = null, to = null } = {}) {
  const rows = await db.query(
    `${SELECT}
     WHERE (@Status IS NULL OR c.Status = @Status)
       AND (@User IS NULL OR c.SalesUserId = @User)
       AND (@From IS NULL OR c.ContractDate >= @From)
       AND (@To   IS NULL OR c.ContractDate <= @To)
       AND (@Kw IS NULL OR c.ContractNo LIKE @Kw OR p.PartnerName LIKE @Kw OR l.LotName LIKE @Kw)
     ORDER BY c.ContractDate DESC, c.ContractId DESC;`,
    { Status: status, User: salesUserId, From: from, To: to, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shape);
}

export async function get(contractId) {
  const r = await db.first(`${SELECT} WHERE c.ContractId = @Id;`, { Id: contractId });
  if (!r) return null;
  const contract = shape(r);
  contract.schedules = await schedules(contractId);
  return contract;
}

export async function schedules(contractId) {
  const rows = await db.query(
    'SELECT * FROM dbo.t_contract_schedule WHERE ContractId = @Id ORDER BY SeqNo;', { Id: contractId });

  return rows.map((r) => ({
    scheduleId: int(r.ScheduleId),
    contractId: int(r.ContractId),
    seqNo: int(r.SeqNo),
    paymentType: text(r.PaymentType),
    paymentTypeName: name('scheduleTypes', text(r.PaymentType)),
    plannedDate: dateOnly(r.PlannedDate),
    plannedAmount: num(r.PlannedAmount),
    invoiceId: intOrNull(r.InvoiceId),
    receivedAmount: num(r.ReceivedAmount),
    receivedDate: dateOnly(r.ReceivedDate),
    status: text(r.Status),
    statusName: name('scheduleStatuses', text(r.Status)),
    note: str(r.Note),
  }));
}

/*================ 登録 ================*/

export async function save(c, userId = null) {
  if (!c.lotId) throw new BusinessError('区画を選んでください。');
  if (!c.partnerId) throw new BusinessError('契約者を選んでください。');

  const { taxAmount, totalAmount } = calcAmounts(c);

  const values = {
    Date: c.contractDate ?? today(), Lot: c.lotId, Lead: c.leadId ?? null, Partner: c.partnerId,
    Type: c.contractType || 'SALE', Land: c.landPrice ?? 0, Bldg: c.buildingPrice ?? 0,
    Opt: c.optionPrice ?? 0, Tax: taxAmount, Total: totalAmount, Deposit: c.depositAmount ?? 0,
    Loan: c.loanAmount ?? 0, Bank: c.loanBankId ?? null, LoanOk: !!c.loanApproved,
    Handover: c.plannedHandover ?? null, User: c.salesUserId ?? null,
    Status: c.status || 'DRAFT', Cancel: c.cancelReason ?? null, Remarks: c.remarks ?? null,
  };

  if (!c.contractId) {
    const id = await db.transaction(async (tx) => {
      const no = c.contractNo || await nextNumber(tx, 'SC', values.Date);
      return int(await tx.scalar(
        `INSERT INTO dbo.t_sales_contract
           (ContractNo, ContractDate, LotId, LeadId, PartnerId, ContractType,
            LandPrice, BuildingPrice, OptionPrice, TaxAmount, TotalAmount, DepositAmount,
            LoanAmount, LoanBankId, LoanApproved, PlannedHandover, SalesUserId, Status,
            CancelReason, Remarks, CreatedBy)
         VALUES (@No, @Date, @Lot, @Lead, @Partner, @Type,
                 @Land, @Bldg, @Opt, @Tax, @Total, @Deposit,
                 @Loan, @Bank, @LoanOk, @Handover, @User, @Status,
                 @Cancel, @Remarks, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no, By: userId }));
    });
    return { contractId: id, taxAmount, totalAmount };
  }

  await db.execute(
    `UPDATE dbo.t_sales_contract
     SET ContractDate = @Date, LotId = @Lot, LeadId = @Lead, PartnerId = @Partner,
         ContractType = @Type, LandPrice = @Land, BuildingPrice = @Bldg, OptionPrice = @Opt,
         TaxAmount = @Tax, TotalAmount = @Total, DepositAmount = @Deposit, LoanAmount = @Loan,
         LoanBankId = @Bank, LoanApproved = @LoanOk, PlannedHandover = @Handover,
         SalesUserId = @User, Status = @Status, CancelReason = @Cancel, Remarks = @Remarks
     WHERE ContractId = @Id;`,
    { ...values, Id: c.contractId });
  return { contractId: c.contractId, taxAmount, totalAmount };
}

/*================ 資金計画 ================*/

/**
 * 標準の資金計画を作る。手付金 → 着工金 → 上棟金 → 最終金の 4 回。
 * 既に明細がある場合は作り直さない。
 */
export async function createStandardSchedule(contractId) {
  const contract = await get(contractId);
  if (!contract) throw new BusinessError('契約が見つかりません。');
  if (contract.schedules.length > 0) return 0;

  return db.transaction(async (tx) => {
    let seq = 0;
    let remaining = contract.totalAmount;

    for (const plan of STANDARD_SCHEDULE) {
      seq++;
      const amount = seq === STANDARD_SCHEDULE.length
        ? remaining
        : Math.round(contract.totalAmount * plan.ratio);
      remaining -= amount;

      await tx.execute(
        `INSERT INTO dbo.t_contract_schedule
           (ContractId, SeqNo, PaymentType, PlannedDate, PlannedAmount, Status, Note)
         VALUES (@Cid, @Seq, @Type, @Date, @Amount, N'PLAN', @Note);`,
        {
          Cid: contractId, Seq: seq, Type: plan.paymentType,
          Date: addDays(contract.contractDate, plan.offsetDays), Amount: amount, Note: plan.note,
        });
    }
    return seq;
  });
}

/**
 * 資金計画の 1 回分を請求にする。
 * 契約時に消費税を計算済みのため、ここでは総額をそのまま 1 明細で起票する。
 */
export async function billSchedule(scheduleId, userId = null) {
  const s = await db.first('SELECT * FROM dbo.t_contract_schedule WHERE ScheduleId = @Id;', { Id: scheduleId });
  if (!s) throw new BusinessError('資金計画が見つかりません。');
  if (s.InvoiceId !== null && s.InvoiceId !== undefined) {
    throw new BusinessError('この回は既に請求済です。');
  }

  const contract = await get(int(s.ContractId));
  if (!contract) throw new BusinessError('契約が見つかりません。');

  const account = (await master.accounts(false))
    .find((a) => a.accountCode === (contract.contractType === 'BUILD' ? '4120' : '4110'));
  const noTax = await master.taxClassByCode('T00');
  const typeName = name('scheduleTypes', text(s.PaymentType));

  const invoiceId = await invoices.create({
    invoiceDate: dateOnly(s.PlannedDate),
    segmentCode: SEGMENT,
    sourceType: 'CONTRACT',
    sourceId: contract.contractId,
    partnerId: contract.partnerId,
    subject: `${contract.lotName} ${typeName}`,
    dueDate: dateOnly(s.PlannedDate),
    remarks: str(s.Note),
    lines: [{
      itemName: `${contract.contractNo} ${typeName}`,
      quantity: 1,
      unitName: '式',
      unitPrice: num(s.PlannedAmount),
      amount: num(s.PlannedAmount),
      // 契約総額に消費税を含めているため、ここでは課税しない
      taxClassId: noTax.taxClassId,
      accountId: account?.accountId ?? null,
    }],
  }, { createdBy: userId });

  await db.execute(
    "UPDATE dbo.t_contract_schedule SET InvoiceId = @Inv, Status = N'BILLED' WHERE ScheduleId = @Id;",
    { Inv: invoiceId, Id: scheduleId });

  return invoiceId;
}

/*================ 承認 ================*/

/** 契約を申請する。承認ルートが無ければその場で承認済にする。 */
export async function submit(contractId, userId) {
  const c = await get(contractId);
  if (!c) throw new BusinessError('契約が見つかりません。');
  if (c.status !== 'DRAFT' && c.status !== 'PENDING') {
    throw new BusinessError('作成中の契約だけが申請できます。');
  }

  return db.transaction(async (tx) => {
    const routed = await approval.submit(tx, {
      targetType: TARGET_TYPE,
      targetId: contractId,
      targetNo: c.contractNo,
      title: `${c.lotName} ${c.partnerName}様 ${c.totalAmount.toLocaleString()}円`,
      amount: c.totalAmount,
      segmentCode: SEGMENT,
      requestedBy: userId,
    });

    await tx.execute('UPDATE dbo.t_sales_contract SET Status = @Status WHERE ContractId = @Id;',
      { Status: routed ? 'PENDING' : 'APPROVED', Id: contractId });

    if (!routed) await markLotContracted(tx, c.lotId);
    return { routed };
  });
}

/** 承認結果を契約へ反映する。承認一覧の画面から呼ぶ。 */
export async function applyApproval(contractId, outcome) {
  const status = outcome === approval.OUTCOME.COMPLETED ? 'APPROVED'
    : outcome === approval.OUTCOME.REJECTED ? 'DRAFT'
      : 'PENDING';

  await db.transaction(async (tx) => {
    await tx.execute('UPDATE dbo.t_sales_contract SET Status = @Status WHERE ContractId = @Id;',
      { Status: status, Id: contractId });

    if (outcome === approval.OUTCOME.COMPLETED) {
      const lotId = await tx.scalar('SELECT LotId FROM dbo.t_sales_contract WHERE ContractId = @Id;',
        { Id: contractId });
      if (lotId !== null && lotId !== undefined) await markLotContracted(tx, int(lotId));
    }
  });
}

/** 区画を契約済にする。既に建築中・引渡し済のものは触らない。 */
async function markLotContracted(tx, lotId) {
  await tx.execute(
    `UPDATE dbo.t_house_lot SET Status = N'CONTRACTED'
     WHERE LotId = @Id AND Status IN (N'PLAN', N'SELLING', N'RESERVED');`,
    { Id: lotId });
}

/** 契約の解約。区画は販売中に戻す。 */
export async function cancelContract(contractId, reason, userId) {
  if (!reason) throw new BusinessError('解約理由を入力してください。');

  await db.transaction(async (tx) => {
    await tx.execute(
      "UPDATE dbo.t_sales_contract SET Status = N'CANCELED', CancelReason = @Reason WHERE ContractId = @Id;",
      { Reason: reason, Id: contractId });

    await tx.execute(
      `UPDATE l SET Status = N'SELLING'
       FROM dbo.t_house_lot l
       INNER JOIN dbo.t_sales_contract c ON c.LotId = l.LotId
       WHERE c.ContractId = @Id AND l.Status IN (N'CONTRACTED', N'RESERVED');`,
      { Id: contractId });

    await approval.cancel(tx, TARGET_TYPE, contractId, userId, reason);
  });
}

/*================ 引渡し ================*/

export async function handovers({ from = null, to = null } = {}) {
  const rows = await db.query(
    `SELECT h.*, c.ContractNo, l.LotName, p.PartnerName, ISNULL(u.UserName, N'') AS StaffUserName,
            ISNULL(d.PropertyId, 0) AS PropertyId
     FROM dbo.t_handover h
     INNER JOIN dbo.t_sales_contract c ON c.ContractId = h.ContractId
     INNER JOIN dbo.t_house_lot l      ON l.LotId = h.LotId
     INNER JOIN dbo.m_partner p        ON p.PartnerId = c.PartnerId
     LEFT  JOIN dbo.m_user u           ON u.UserId = h.StaffUserId
     LEFT  JOIN dbo.t_delivered_property d ON d.HandoverId = h.HandoverId
     WHERE (@From IS NULL OR h.HandoverDate >= @From)
       AND (@To   IS NULL OR h.HandoverDate <= @To)
     ORDER BY h.HandoverDate DESC;`,
    { From: from, To: to });

  return rows.map((r) => ({
    handoverId: int(r.HandoverId),
    handoverNo: text(r.HandoverNo),
    contractId: int(r.ContractId),
    contractNo: text(r.ContractNo),
    lotId: int(r.LotId),
    lotName: text(r.LotName),
    partnerName: text(r.PartnerName),
    handoverDate: dateOnly(r.HandoverDate),
    inspectionDate: dateOnly(r.InspectionDate),
    defectCount: int(r.DefectCount),
    staffUserId: intOrNull(r.StaffUserId),
    staffUserName: text(r.StaffUserName),
    keyCount: int(r.KeyCount),
    status: text(r.Status),
    statusName: text(r.Status) === 'DONE' ? '実施済' : '予定',
    propertyId: int(r.PropertyId) || null,
    remarks: str(r.Remarks),
  }));
}

/**
 * 引渡しを登録する。契約と区画の状態を「引渡し済」に進める。
 * このあと after.registerDeliveredProperty を呼ぶと、
 * アフター事業側の物件台帳・保証・定期点検の予定が作られる。
 */
export async function registerHandover(h) {
  return db.transaction(async (tx) => {
    const handoverDate = h.handoverDate ?? today();
    let handoverId = h.handoverId ?? 0;

    if (!handoverId) {
      const no = h.handoverNo || await nextNumber(tx, 'HO', handoverDate);
      handoverId = int(await tx.scalar(
        `INSERT INTO dbo.t_handover
           (HandoverNo, ContractId, LotId, HandoverDate, InspectionDate, DefectCount,
            StaffUserId, KeyCount, Status, Remarks)
         VALUES (@No, @Cid, @Lot, @Date, @Inspect, @Defect, @User, @Keys, @Status, @Remarks);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        {
          No: no, Cid: h.contractId, Lot: h.lotId, Date: handoverDate,
          Inspect: h.inspectionDate ?? null, Defect: h.defectCount ?? 0,
          User: h.staffUserId ?? null, Keys: h.keyCount ?? 0,
          Status: h.status || 'DONE', Remarks: h.remarks ?? null,
        }));
    } else {
      await tx.execute(
        `UPDATE dbo.t_handover
         SET HandoverDate = @Date, InspectionDate = @Inspect, DefectCount = @Defect,
             StaffUserId = @User, KeyCount = @Keys, Status = @Status, Remarks = @Remarks
         WHERE HandoverId = @Id;`,
        {
          Date: handoverDate, Inspect: h.inspectionDate ?? null, Defect: h.defectCount ?? 0,
          User: h.staffUserId ?? null, Keys: h.keyCount ?? 0, Status: h.status || 'DONE',
          Remarks: h.remarks ?? null, Id: handoverId,
        });
    }

    if ((h.status || 'DONE') === 'DONE') {
      await tx.execute(
        `UPDATE dbo.t_sales_contract SET Status = N'DELIVERED'
         WHERE ContractId = @Id AND Status = N'APPROVED';`,
        { Id: h.contractId });
      await tx.execute("UPDATE dbo.t_house_lot SET Status = N'DELIVERED' WHERE LotId = @Id;",
        { Id: h.lotId });
    }

    return handoverId;
  });
}
