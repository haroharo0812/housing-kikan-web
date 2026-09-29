/**
 * ⑤ アフター定期メンテナンス事業。
 *
 * 引渡し (①) を起点に、物件台帳・保証・定期点検の予定を作る。
 * そこから 不具合受付 → 補修工事 → (有償なら) 請求 へつなぐ。
 * 保証範囲内かどうかで無償・有償が変わるため、受付時点で保証の有効性を確認する。
 */

import { db } from '../db/index.js';
import { bool, dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { name, STANDARD_CHECK_PARTS } from '../lib/codes.js';
import { addDays, addMonths, diffDays, diffMonths, endOfNextMonth, today } from '../lib/dates.js';
import * as approval from './approval.js';
import * as invoices from './invoices.js';
import * as master from './master.js';
import { nextNumber } from './numbering.js';

export const SEGMENT = '05';

/*================ 引渡し物件台帳 ================*/

function shapeProperty(r) {
  const delivery = dateOnly(r.DeliveryDate);
  const months = delivery ? Math.max(diffMonths(today(), delivery), 0) : 0;
  return {
    propertyId: int(r.PropertyId),
    propertyNo: text(r.PropertyNo),
    lotId: intOrNull(r.LotId),
    handoverId: intOrNull(r.HandoverId),
    propertyName: text(r.PropertyName),
    address: str(r.Address),
    ownerPartnerId: int(r.OwnerPartnerId),
    ownerName: text(r.OwnerName),
    ownerTel: str(r.OwnerTel),
    deliveryDate: delivery,
    elapsedMonths: months,
    elapsedDisplay: `${Math.floor(months / 12)}年${months % 12}か月`,
    buildingArea: num(r.BuildingArea),
    floorPlan: str(r.FloorPlan),
    chargeUserId: intOrNull(r.ChargeUserId),
    chargeUserName: text(r.ChargeUserName),
    maintenanceFee: num(r.MaintenanceFee),
    isUnderContract: bool(r.IsUnderContract),
    status: text(r.Status),
    remarks: str(r.Remarks),
    openDefectCount: int(r.OpenDefectCount),
    nextInspectionDate: dateOnly(r.NextInspectionDate),
  };
}

export async function properties({ keyword = null, activeOnly = true } = {}) {
  const rows = await db.query(
    `SELECT d.*, p.PartnerName AS OwnerName, p.Tel AS OwnerTel,
            ISNULL(u.UserName, N'') AS ChargeUserName,
            ISNULL(x.OpenDefectCount, 0) AS OpenDefectCount, y.NextInspectionDate
     FROM dbo.t_delivered_property d
     INNER JOIN dbo.m_partner p ON p.PartnerId = d.OwnerPartnerId
     LEFT  JOIN dbo.m_user u    ON u.UserId = d.ChargeUserId
     OUTER APPLY (
       SELECT COUNT(*) AS OpenDefectCount FROM dbo.t_defect df
       WHERE df.PropertyId = d.PropertyId AND df.Status IN (N'RECEIVED', N'SURVEY', N'REPAIRING')
     ) x
     OUTER APPLY (
       SELECT MIN(i.ScheduledDate) AS NextInspectionDate FROM dbo.t_inspection i
       WHERE i.PropertyId = d.PropertyId AND i.Status IN (N'SCHEDULED', N'CONTACTED')
     ) y
     WHERE (@Kw IS NULL OR d.PropertyName LIKE @Kw OR d.PropertyNo LIKE @Kw
            OR d.Address LIKE @Kw OR p.PartnerName LIKE @Kw)
       ${activeOnly ? "AND d.Status = N'ACTIVE'" : ''}
     ORDER BY d.DeliveryDate DESC;`,
    { Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shapeProperty);
}

export async function getProperty(propertyId) {
  const r = await db.first(
    `SELECT d.*, p.PartnerName AS OwnerName, p.Tel AS OwnerTel,
            ISNULL(u.UserName, N'') AS ChargeUserName, 0 AS OpenDefectCount, NULL AS NextInspectionDate
     FROM dbo.t_delivered_property d
     INNER JOIN dbo.m_partner p ON p.PartnerId = d.OwnerPartnerId
     LEFT  JOIN dbo.m_user u    ON u.UserId = d.ChargeUserId
     WHERE d.PropertyId = @Id;`,
    { Id: propertyId });
  return r ? shapeProperty(r) : null;
}

export async function saveProperty(p) {
  if (!p.propertyName) throw new BusinessError('物件名は必須です。');
  if (!p.ownerPartnerId) throw new BusinessError('所有者を選んでください。');

  const values = {
    Lot: p.lotId ?? null, Handover: p.handoverId ?? null, Name: p.propertyName,
    Addr: p.address ?? null, Owner: p.ownerPartnerId, Date: p.deliveryDate ?? today(),
    Area: p.buildingArea ?? 0, Plan: p.floorPlan ?? null, User: p.chargeUserId ?? null,
    Fee: p.maintenanceFee ?? 0, Contract: !!p.isUnderContract, Status: p.status || 'ACTIVE',
    Remarks: p.remarks ?? null,
  };

  if (!p.propertyId) {
    return db.transaction(async (tx) => {
      const no = p.propertyNo || await nextNumber(tx, 'PR', values.Date);
      return int(await tx.scalar(
        `INSERT INTO dbo.t_delivered_property
           (PropertyNo, LotId, HandoverId, PropertyName, Address, OwnerPartnerId, DeliveryDate,
            BuildingArea, FloorPlan, ChargeUserId, MaintenanceFee, IsUnderContract, Status, Remarks)
         VALUES (@No, @Lot, @Handover, @Name, @Addr, @Owner, @Date,
                 @Area, @Plan, @User, @Fee, @Contract, @Status, @Remarks);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no }));
    });
  }

  await db.execute(
    `UPDATE dbo.t_delivered_property
     SET PropertyName = @Name, Address = @Addr, OwnerPartnerId = @Owner, DeliveryDate = @Date,
         BuildingArea = @Area, FloorPlan = @Plan, ChargeUserId = @User, MaintenanceFee = @Fee,
         IsUnderContract = @Contract, Status = @Status, Remarks = @Remarks
     WHERE PropertyId = @Id;`,
    { ...values, Id: p.propertyId });
  return p.propertyId;
}

/**
 * 引渡し (①) からアフター管理の対象を作る。
 * 物件台帳・保証・定期点検の予定を、この 1 回でまとめて用意する。
 * 既に登録済みの引渡しなら、その物件 ID をそのまま返す。
 */
export async function registerDeliveredProperty(handoverId, chargeUserId = null) {
  const existing = await db.scalar(
    'SELECT PropertyId FROM dbo.t_delivered_property WHERE HandoverId = @Id;', { Id: handoverId });
  if (existing !== null && existing !== undefined) {
    return { propertyId: int(existing), created: false, warranties: 0, inspections: 0 };
  }

  const source = await db.first(
    `SELECT h.HandoverId, h.HandoverDate, h.LotId,
            l.LotName, l.Address, l.BuildingArea, l.FloorPlan, c.PartnerId
     FROM dbo.t_handover h
     INNER JOIN dbo.t_house_lot l      ON l.LotId = h.LotId
     INNER JOIN dbo.t_sales_contract c ON c.ContractId = h.ContractId
     WHERE h.HandoverId = @Id;`,
    { Id: handoverId });
  if (!source) throw new BusinessError('引渡しが見つかりません。');

  const propertyId = await saveProperty({
    lotId: int(source.LotId),
    handoverId,
    propertyName: text(source.LotName),
    address: str(source.Address),
    ownerPartnerId: int(source.PartnerId),
    deliveryDate: dateOnly(source.HandoverDate),
    buildingArea: num(source.BuildingArea),
    floorPlan: str(source.FloorPlan),
    chargeUserId,
    status: 'ACTIVE',
  });

  const warranties = await createWarranties(propertyId);
  const inspections = await generateInspectionSchedule(propertyId);
  return { propertyId, created: true, warranties, inspections };
}

/*================ 保証 ================*/

export async function warranties(propertyId) {
  const rows = await db.query(
    `SELECT w.*, d.PropertyName, t.WarrantyName, t.IsStatutory
     FROM dbo.t_warranty w
     INNER JOIN dbo.t_delivered_property d ON d.PropertyId = w.PropertyId
     INNER JOIN dbo.m_warranty_type t      ON t.WarrantyTypeId = w.WarrantyTypeId
     WHERE w.PropertyId = @Id
     ORDER BY t.WarrantyTypeId;`,
    { Id: propertyId });

  const now = today();
  return rows.map((r) => {
    const end = dateOnly(r.EndDate);
    const valid = !!end && end >= now;
    return {
      warrantyId: int(r.WarrantyId),
      propertyId: int(r.PropertyId),
      propertyName: text(r.PropertyName),
      warrantyTypeId: int(r.WarrantyTypeId),
      warrantyName: text(r.WarrantyName),
      isStatutory: bool(r.IsStatutory),
      startDate: dateOnly(r.StartDate),
      endDate: end,
      remainingDays: end ? diffDays(end, now) : 0,
      isValid: valid,
      validityName: valid ? '有効' : '期間満了',
      certificateNo: str(r.CertificateNo),
      insurerName: str(r.InsurerName),
      note: str(r.Note),
    };
  });
}

/**
 * 標準の保証を付ける。引渡し日を起点に、保証種別ごとの期間で満了日を決める。
 * 構造と雨水の 10 年保証は品確法に基づく法定の保証。
 */
export async function createWarranties(propertyId) {
  const property = await getProperty(propertyId);
  if (!property) throw new BusinessError('物件が見つかりません。');

  const types = await master.warrantyTypes();

  return db.transaction(async (tx) => {
    let created = 0;
    for (const t of types) {
      const exists = await tx.scalar(
        'SELECT COUNT(*) AS C FROM dbo.t_warranty WHERE PropertyId = @P AND WarrantyTypeId = @T;',
        { P: propertyId, T: t.warrantyTypeId });
      if (int(exists) > 0) continue;

      await tx.execute(
        `INSERT INTO dbo.t_warranty
           (PropertyId, WarrantyTypeId, StartDate, EndDate, CertificateNo, InsurerName)
         VALUES (@P, @T, @Start, @End, @Cert, @Insurer);`,
        {
          P: propertyId, T: t.warrantyTypeId, Start: property.deliveryDate,
          End: addMonths(property.deliveryDate, t.warrantyMonths),
          Cert: `W-${property.propertyNo}-${t.warrantyCode}`,
          Insurer: t.isStatutory ? '住宅保証機構 (デモ)' : null,
        });
      created++;
    }
    return created;
  });
}

/**
 * ある日付の時点で、その部位の保証が生きているか。
 * 不具合を無償対応にするかどうかの判断に使う。
 */
export async function findValidWarranty(propertyId, warrantyTypeId, asOf = null) {
  const date = asOf ?? today();
  const list = await warranties(propertyId);
  return list.find((w) => w.warrantyTypeId === warrantyTypeId
    && w.startDate <= date && w.endDate >= date) ?? null;
}

/*================ 定期点検 ================*/

function shapeInspection(r) {
  const scheduled = dateOnly(r.ScheduledDate);
  const status = text(r.Status);
  const elapsed = scheduled ? diffDays(today(), scheduled) : 0;
  return {
    inspectionId: int(r.InspectionId),
    inspectionNo: text(r.InspectionNo),
    propertyId: int(r.PropertyId),
    propertyNo: text(r.PropertyNo),
    propertyName: text(r.PropertyName),
    address: str(r.Address),
    ownerName: text(r.OwnerName),
    ownerTel: str(r.OwnerTel),
    planId: intOrNull(r.PlanId),
    planName: text(r.PlanName),
    scheduledDate: scheduled,
    actualDate: dateOnly(r.ActualDate),
    elapsedDays: elapsed,
    isOverdue: (status === 'SCHEDULED' || status === 'CONTACTED') && elapsed > 0,
    staffUserId: intOrNull(r.StaffUserId),
    staffName: text(r.StaffName),
    status,
    statusName: name('inspectionStatuses', status),
    resultSummary: str(r.ResultSummary),
    defectFound: int(r.DefectFound),
    feeAmount: num(r.FeeAmount),
    invoiceId: intOrNull(r.InvoiceId),
  };
}

export async function inspections({ status = null, from = null, to = null, propertyId = null, overdueOnly = false } = {}) {
  const rows = await db.query(
    `SELECT * FROM dbo.v_inspection_due
     WHERE (@Status IS NULL OR Status = @Status)
       AND (@From IS NULL OR ScheduledDate >= @From)
       AND (@To   IS NULL OR ScheduledDate <= @To)
       AND (@Prop IS NULL OR PropertyId = @Prop)
       ${overdueOnly ? "AND Status IN (N'SCHEDULED', N'CONTACTED') AND ScheduledDate < CAST(SYSDATETIME() AS DATE)" : ''}
     ORDER BY ScheduledDate;`,
    { Status: status, From: from, To: to, Prop: propertyId });
  return rows.map(shapeInspection);
}

export async function getInspection(inspectionId) {
  const r = await db.first(
    `SELECT i.*, d.PropertyNo, d.PropertyName, d.Address, p.PartnerName AS OwnerName, p.Tel AS OwnerTel,
            pl.PlanName, ISNULL(u.UserName, N'') AS StaffName
     FROM dbo.t_inspection i
     INNER JOIN dbo.t_delivered_property d ON d.PropertyId = i.PropertyId
     INNER JOIN dbo.m_partner p            ON p.PartnerId = d.OwnerPartnerId
     INNER JOIN dbo.m_inspection_plan pl   ON pl.PlanId = i.PlanId
     LEFT  JOIN dbo.m_user u               ON u.UserId = i.StaffUserId
     WHERE i.InspectionId = @Id;`,
    { Id: inspectionId });
  if (!r) return null;

  const inspection = shapeInspection(r);
  inspection.items = await inspectionItems(inspectionId);
  return inspection;
}

export async function inspectionItems(inspectionId) {
  const rows = await db.query(
    'SELECT * FROM dbo.t_inspection_item WHERE InspectionId = @Id ORDER BY LineNumber;',
    { Id: inspectionId });

  return rows.map((r) => ({
    itemId: int(r.ItemId),
    inspectionId: int(r.InspectionId),
    lineNumber: int(r.LineNumber),
    partName: text(r.PartName),
    checkResult: text(r.CheckResult),
    checkResultName: name('checkResults', text(r.CheckResult)),
    isNg: text(r.CheckResult) === 'NG',
    note: str(r.Note),
  }));
}

/**
 * 引渡し日を起点に、定期点検の予定をまとめて作る。
 * 既に同じ点検 (物件 × 点検計画) がある場合は作らないので、何度呼んでも増えない。
 */
export async function generateInspectionSchedule(propertyId) {
  const property = await getProperty(propertyId);
  if (!property) throw new BusinessError('物件が見つかりません。');

  const plans = await master.inspectionPlans();

  return db.transaction(async (tx) => {
    let created = 0;
    for (const plan of plans) {
      const exists = await tx.scalar(
        'SELECT COUNT(*) AS C FROM dbo.t_inspection WHERE PropertyId = @P AND PlanId = @Plan;',
        { P: propertyId, Plan: plan.planId });
      if (int(exists) > 0) continue;

      await tx.execute(
        `INSERT INTO dbo.t_inspection (InspectionNo, PropertyId, PlanId, ScheduledDate, Status, FeeAmount)
         VALUES (@No, @P, @Plan, @Date, N'SCHEDULED', @Fee);`,
        {
          No: `INS-${property.propertyNo}-${plan.planCode}`,
          P: propertyId, Plan: plan.planId,
          Date: addMonths(property.deliveryDate, plan.elapsedMonths),
          Fee: plan.isFree ? 0 : plan.standardFee,
        });
      created++;
    }
    return created;
  });
}

/** まだ予定が作られていない物件について、点検予定をまとめて生成する。 */
export async function generateAllInspectionSchedules() {
  const list = await properties();
  let total = 0;
  for (const p of list) total += await generateInspectionSchedule(p.propertyId);
  return total;
}

/** 訪問日程が決まったときに状態だけを進める。 */
export async function setContacted(inspectionId, scheduledDate, staffUserId) {
  await db.execute(
    `UPDATE dbo.t_inspection
     SET Status = N'CONTACTED', ScheduledDate = @Date, StaffUserId = @User
     WHERE InspectionId = @Id AND Status IN (N'SCHEDULED', N'CONTACTED');`,
    { Date: scheduledDate, User: staffUserId ?? null, Id: inspectionId });
}

/**
 * 点検の実施を記録する。
 * 要是正の項目があれば、その件数を不具合発見数として残す。有償点検なら請求も起こす。
 */
export async function completeInspection(inspectionId, { actualDate, staffUserId, items, summary, billingUserId = null }) {
  const inspection = await getInspection(inspectionId);
  if (!inspection) throw new BusinessError('点検が見つかりません。');

  const list = items ?? [];
  const ngCount = list.filter((i) => i.checkResult === 'NG').length;

  await db.transaction(async (tx) => {
    await tx.execute('DELETE FROM dbo.t_inspection_item WHERE InspectionId = @Id;', { Id: inspectionId });

    let lineNo = 0;
    for (const item of list) {
      lineNo++;
      await tx.execute(
        `INSERT INTO dbo.t_inspection_item (InspectionId, LineNumber, PartName, CheckResult, Note)
         VALUES (@Id, @LineNo, @Part, @Result, @Note);`,
        {
          Id: inspectionId, LineNo: lineNo, Part: item.partName,
          Result: item.checkResult || 'OK', Note: item.note ?? null,
        });
    }

    await tx.execute(
      `UPDATE dbo.t_inspection
       SET Status = N'DONE', ActualDate = @Date, StaffUserId = @User,
           ResultSummary = @Summary, DefectFound = @Ng
       WHERE InspectionId = @Id;`,
      {
        Date: actualDate, User: staffUserId ?? null, Summary: summary ?? null,
        Ng: ngCount, Id: inspectionId,
      });
  });

  // 有償点検は請求する
  let invoiceId = null;
  if (inspection.feeAmount > 0 && !inspection.invoiceId) {
    const property = await getProperty(inspection.propertyId);
    const tax10 = await master.taxClassByCode('T10');
    const item = await master.itemByCode('AF-INSP');

    invoiceId = await invoices.create({
      invoiceDate: actualDate,
      segmentCode: SEGMENT,
      sourceType: 'INSPECTION',
      sourceId: inspectionId,
      partnerId: property.ownerPartnerId,
      subject: `${property.propertyName} ${inspection.planName}`,
      dueDate: endOfNextMonth(actualDate),
      lines: [{
        itemId: item?.itemId ?? null, itemName: inspection.planName,
        quantity: 1, unitName: '回', unitPrice: inspection.feeAmount, amount: inspection.feeAmount,
        taxClassId: tax10.taxClassId, accountId: item?.accountId ?? null,
      }],
    }, { createdBy: billingUserId ?? staffUserId });

    await db.execute('UPDATE dbo.t_inspection SET InvoiceId = @Inv WHERE InspectionId = @Id;',
      { Inv: invoiceId, Id: inspectionId });
  }

  return { ngCount, invoiceId };
}

export { STANDARD_CHECK_PARTS };

/*================ 不具合受付 ================*/

function shapeDefect(r) {
  const status = text(r.Status);
  const due = dateOnly(r.DueDate);
  const open = status === 'RECEIVED' || status === 'SURVEY' || status === 'REPAIRING';
  return {
    defectId: int(r.DefectId),
    defectNo: text(r.DefectNo),
    propertyId: int(r.PropertyId),
    propertyNo: text(r.PropertyNo),
    propertyName: text(r.PropertyName),
    ownerName: text(r.OwnerName),
    inspectionId: intOrNull(r.InspectionId),
    receivedDate: dateOnly(r.ReceivedDate),
    receivedBy: intOrNull(r.ReceivedBy),
    receivedByName: text(r.ReceivedByName),
    receiveType: text(r.ReceiveType),
    receiveTypeName: name('receiveTypes', text(r.ReceiveType)),
    partName: str(r.PartName),
    description: text(r.Description),
    severity: text(r.Severity),
    severityName: name('severities', text(r.Severity)),
    isWarranty: bool(r.IsWarranty),
    chargeName: bool(r.IsWarranty) ? '無償 (保証内)' : '有償',
    warrantyTypeId: intOrNull(r.WarrantyTypeId),
    warrantyName: text(r.WarrantyName),
    status,
    statusName: name('defectStatuses', status),
    isOpen: open,
    isOverdue: open && !!due && due < today(),
    chargeUserId: intOrNull(r.ChargeUserId),
    chargeUserName: text(r.ChargeUserName),
    dueDate: due,
    closedDate: dateOnly(r.ClosedDate),
    remarks: str(r.Remarks),
  };
}

export async function defects({ status = null, propertyId = null, openOnly = false, keyword = null } = {}) {
  const rows = await db.query(
    `SELECT df.*, d.PropertyNo, d.PropertyName, p.PartnerName AS OwnerName,
            ISNULL(w.WarrantyName, N'') AS WarrantyName,
            ISNULL(ru.UserName, N'') AS ReceivedByName, ISNULL(cu.UserName, N'') AS ChargeUserName
     FROM dbo.t_defect df
     INNER JOIN dbo.t_delivered_property d ON d.PropertyId = df.PropertyId
     INNER JOIN dbo.m_partner p            ON p.PartnerId = d.OwnerPartnerId
     LEFT  JOIN dbo.m_warranty_type w      ON w.WarrantyTypeId = df.WarrantyTypeId
     LEFT  JOIN dbo.m_user ru              ON ru.UserId = df.ReceivedBy
     LEFT  JOIN dbo.m_user cu              ON cu.UserId = df.ChargeUserId
     WHERE (@Status IS NULL OR df.Status = @Status)
       AND (@Prop IS NULL OR df.PropertyId = @Prop)
       AND (@Kw IS NULL OR df.Description LIKE @Kw OR d.PropertyName LIKE @Kw OR df.DefectNo LIKE @Kw)
       ${openOnly ? "AND df.Status IN (N'RECEIVED', N'SURVEY', N'REPAIRING')" : ''}
     ORDER BY df.ReceivedDate DESC, df.DefectId DESC;`,
    { Status: status, Prop: propertyId, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shapeDefect);
}

export async function getDefect(defectId) {
  const list = await defects();
  return list.find((d) => d.defectId === defectId) ?? null;
}

/**
 * 不具合の対応期限。緊急度で日数が変わる。
 * 高 = 3 日以内 (漏水など生活に支障が出るもの)、中 = 14 日、低 = 30 日。
 */
export function defectDueDate(receivedDate, severity) {
  const days = severity === 'HIGH' ? 3 : severity === 'LOW' ? 30 : 14;
  return addDays(receivedDate, days);
}

/**
 * 不具合を受け付ける。
 * 部位に対応する保証が生きていれば、無償対応 (保証内) として登録する。
 * 対応期限は緊急度から決める (高: 3 日 / 中: 14 日 / 低: 30 日)。
 */
export async function registerDefect(d) {
  if (!d.propertyId) throw new BusinessError('物件を選んでください。');
  if (!d.description) throw new BusinessError('内容を入力してください。');

  const receivedDate = d.receivedDate ?? today();
  let isWarranty = !!d.isWarranty;

  if (d.warrantyTypeId && !d.defectId) {
    const warranty = await findValidWarranty(d.propertyId, d.warrantyTypeId, receivedDate);
    isWarranty = !!warranty;
  }

  const dueDate = d.dueDate ?? defectDueDate(receivedDate, d.severity);

  const values = {
    Prop: d.propertyId, Insp: d.inspectionId ?? null, Date: receivedDate,
    By: d.receivedBy ?? null, Type: d.receiveType || 'CALL', Part: d.partName ?? null,
    Desc: d.description, Sev: d.severity || 'MIDDLE', Warranty: isWarranty,
    WarrantyType: d.warrantyTypeId ?? null, Status: d.status || 'RECEIVED',
    Charge: d.chargeUserId ?? null, Due: dueDate, Closed: d.closedDate ?? null,
    Remarks: d.remarks ?? null,
  };

  if (!d.defectId) {
    return db.transaction(async (tx) => {
      const no = d.defectNo || await nextNumber(tx, 'DF', receivedDate);
      return int(await tx.scalar(
        `INSERT INTO dbo.t_defect
           (DefectNo, PropertyId, InspectionId, ReceivedDate, ReceivedBy, ReceiveType, PartName,
            Description, Severity, IsWarranty, WarrantyTypeId, Status, ChargeUserId,
            DueDate, ClosedDate, Remarks)
         VALUES (@No, @Prop, @Insp, @Date, @By, @Type, @Part,
                 @Desc, @Sev, @Warranty, @WarrantyType, @Status, @Charge,
                 @Due, @Closed, @Remarks);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no }));
    });
  }

  await db.execute(
    `UPDATE dbo.t_defect
     SET PropertyId = @Prop, InspectionId = @Insp, ReceivedDate = @Date, ReceivedBy = @By,
         ReceiveType = @Type, PartName = @Part, Description = @Desc, Severity = @Sev,
         IsWarranty = @Warranty, WarrantyTypeId = @WarrantyType, Status = @Status,
         ChargeUserId = @Charge, DueDate = @Due, ClosedDate = @Closed, Remarks = @Remarks
     WHERE DefectId = @Id;`,
    { ...values, Id: d.defectId });
  return d.defectId;
}

export async function closeDefect(defectId, closedDate) {
  await db.execute(
    "UPDATE dbo.t_defect SET Status = N'DONE', ClosedDate = @Date WHERE DefectId = @Id;",
    { Date: closedDate, Id: defectId });
}

/*================ 補修工事 ================*/

function shapeRepair(r) {
  const billing = num(r.BillingAmount);
  const cost = num(r.CostAmount);
  const chargeable = bool(r.IsChargeable);
  return {
    repairOrderId: int(r.RepairOrderId),
    repairNo: text(r.RepairNo),
    defectId: intOrNull(r.DefectId),
    defectNo: text(r.DefectNo),
    propertyId: int(r.PropertyId),
    propertyName: text(r.PropertyName),
    ownerName: text(r.OwnerName),
    orderDate: dateOnly(r.OrderDate),
    subconId: intOrNull(r.SubconId),
    subconName: text(r.SubconName),
    description: text(r.Description),
    plannedDate: dateOnly(r.PlannedDate),
    completedDate: dateOnly(r.CompletedDate),
    isChargeable: chargeable,
    chargeName: chargeable ? '有償' : '無償 (保証内)',
    estimateAmount: num(r.EstimateAmount),
    costAmount: cost,
    billingAmount: billing,
    grossProfit: billing - cost,
    invoiceId: intOrNull(r.InvoiceId),
    status: text(r.Status),
    statusName: name('repairStatuses', text(r.Status)),
    chargeUserId: intOrNull(r.ChargeUserId),
    remarks: str(r.Remarks),
  };
}

export async function repairs({ status = null, propertyId = null, openOnly = false } = {}) {
  const rows = await db.query(
    `SELECT ro.*, ISNULL(df.DefectNo, N'') AS DefectNo, d.PropertyName, p.PartnerName AS OwnerName,
            ISNULL(s.PartnerName, N'') AS SubconName
     FROM dbo.t_repair_order ro
     INNER JOIN dbo.t_delivered_property d ON d.PropertyId = ro.PropertyId
     INNER JOIN dbo.m_partner p            ON p.PartnerId = d.OwnerPartnerId
     LEFT  JOIN dbo.t_defect df            ON df.DefectId = ro.DefectId
     LEFT  JOIN dbo.m_partner s            ON s.PartnerId = ro.SubconId
     WHERE (@Status IS NULL OR ro.Status = @Status)
       AND (@Prop IS NULL OR ro.PropertyId = @Prop)
       ${openOnly ? "AND ro.Status IN (N'DRAFT', N'PENDING', N'APPROVED', N'WORKING')" : ''}
     ORDER BY ro.OrderDate DESC, ro.RepairOrderId DESC;`,
    { Status: status, Prop: propertyId });
  return rows.map(shapeRepair);
}

export async function getRepair(repairOrderId) {
  const list = await repairs();
  return list.find((r) => r.repairOrderId === repairOrderId) ?? null;
}

export async function saveRepair(ro, userId = null) {
  if (!ro.propertyId) throw new BusinessError('物件を選んでください。');
  if (!ro.description) throw new BusinessError('工事内容を入力してください。');

  const values = {
    Defect: ro.defectId ?? null, Prop: ro.propertyId, Date: ro.orderDate ?? today(),
    Subcon: ro.subconId ?? null, Desc: ro.description, Planned: ro.plannedDate ?? null,
    Completed: ro.completedDate ?? null, Chargeable: !!ro.isChargeable,
    Estimate: ro.estimateAmount ?? 0, Cost: ro.costAmount ?? 0, Billing: ro.billingAmount ?? 0,
    Status: ro.status || 'DRAFT', Charge: ro.chargeUserId ?? null, Remarks: ro.remarks ?? null,
  };

  if (!ro.repairOrderId) {
    return db.transaction(async (tx) => {
      const no = ro.repairNo || await nextNumber(tx, 'RP', values.Date);
      const id = int(await tx.scalar(
        `INSERT INTO dbo.t_repair_order
           (RepairNo, DefectId, PropertyId, OrderDate, SubconId, Description, PlannedDate,
            CompletedDate, IsChargeable, EstimateAmount, CostAmount, BillingAmount,
            Status, ChargeUserId, Remarks, CreatedBy)
         VALUES (@No, @Defect, @Prop, @Date, @Subcon, @Desc, @Planned,
                 @Completed, @Chargeable, @Estimate, @Cost, @Billing,
                 @Status, @Charge, @Remarks, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no, By: userId }));

      if (ro.defectId) {
        await tx.execute(
          `UPDATE dbo.t_defect SET Status = N'REPAIRING'
           WHERE DefectId = @Id AND Status IN (N'RECEIVED', N'SURVEY');`,
          { Id: ro.defectId });
      }
      return id;
    });
  }

  await db.execute(
    `UPDATE dbo.t_repair_order
     SET DefectId = @Defect, OrderDate = @Date, SubconId = @Subcon, Description = @Desc,
         PlannedDate = @Planned, CompletedDate = @Completed, IsChargeable = @Chargeable,
         EstimateAmount = @Estimate, CostAmount = @Cost, BillingAmount = @Billing,
         Status = @Status, ChargeUserId = @Charge, Remarks = @Remarks
     WHERE RepairOrderId = @Id;`,
    { ...values, Id: ro.repairOrderId });
  return ro.repairOrderId;
}

/**
 * 補修工事の申請。有償工事は金額に応じて承認を回す。
 * 無償 (保証内) の工事も、課長承認だけは通す運用を想定している。
 */
export async function submitRepair(repairOrderId, userId) {
  const ro = await getRepair(repairOrderId);
  if (!ro) throw new BusinessError('補修工事が見つかりません。');
  if (ro.status !== 'DRAFT' && ro.status !== 'PENDING') {
    throw new BusinessError('作成中の工事だけが申請できます。');
  }

  const amount = ro.isChargeable ? ro.billingAmount : ro.costAmount;

  return db.transaction(async (tx) => {
    const routed = await approval.submit(tx, {
      targetType: 'REPAIR', targetId: repairOrderId, targetNo: ro.repairNo,
      title: `${ro.propertyName} ${ro.chargeName} ${amount.toLocaleString()}円`,
      amount, segmentCode: SEGMENT, requestedBy: userId,
    });
    await tx.execute('UPDATE dbo.t_repair_order SET Status = @Status WHERE RepairOrderId = @Id;',
      { Status: routed ? 'PENDING' : 'APPROVED', Id: repairOrderId });
    return { routed };
  });
}

export async function applyRepairApproval(repairOrderId, outcome) {
  const status = outcome === approval.OUTCOME.COMPLETED ? 'APPROVED'
    : outcome === approval.OUTCOME.REJECTED ? 'DRAFT' : 'PENDING';
  await db.execute('UPDATE dbo.t_repair_order SET Status = @Status WHERE RepairOrderId = @Id;',
    { Status: status, Id: repairOrderId });
}

/** 補修工事の完了。元の不具合を完了にし、有償なら請求を起こす。 */
export async function completeRepair(repairOrderId, completedDate, costAmount, userId = null) {
  const ro = await getRepair(repairOrderId);
  if (!ro) throw new BusinessError('補修工事が見つかりません。');

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE dbo.t_repair_order
       SET Status = N'COMPLETED', CompletedDate = @Date, CostAmount = @Cost
       WHERE RepairOrderId = @Id;`,
      { Date: completedDate, Cost: Number(costAmount ?? 0), Id: repairOrderId });

    if (ro.defectId) {
      await tx.execute(
        "UPDATE dbo.t_defect SET Status = N'DONE', ClosedDate = @Date WHERE DefectId = @Id;",
        { Date: completedDate, Id: ro.defectId });
    }
  });

  if (!ro.isChargeable || ro.billingAmount <= 0 || ro.invoiceId) return null;

  const property = await getProperty(ro.propertyId);
  const tax10 = await master.taxClassByCode('T10');
  const item = await master.itemByCode('AF-REPAIR');

  const invoiceId = await invoices.create({
    invoiceDate: completedDate,
    segmentCode: SEGMENT,
    sourceType: 'REPAIR',
    sourceId: repairOrderId,
    partnerId: property.ownerPartnerId,
    subject: `${property.propertyName} 補修工事 (${ro.repairNo})`,
    dueDate: endOfNextMonth(completedDate),
    lines: [{
      itemId: item?.itemId ?? null, itemName: ro.description,
      quantity: 1, unitName: '式', unitPrice: ro.billingAmount, amount: ro.billingAmount,
      taxClassId: tax10.taxClassId, accountId: item?.accountId ?? null,
    }],
  }, { createdBy: userId });

  await db.execute('UPDATE dbo.t_repair_order SET InvoiceId = @Inv WHERE RepairOrderId = @Id;',
    { Inv: invoiceId, Id: repairOrderId });

  return invoiceId;
}
