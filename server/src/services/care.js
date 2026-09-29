/**
 * ④ 高齢者施設管理事業。
 *
 * 施設・居室 → 入居者 → 入居契約 → 介護サービス利用 → 月次請求。
 * 請求は「家賃 (非課税) + 管理費 (課税) + 食費 (軽減税率) + 介護サービス自己負担 (不課税)」で
 * 税区分が分かれるため、明細ごとに税区分を持たせている。
 */

import { db } from '../db/index.js';
import { dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { name } from '../lib/codes.js';
import { diffMonths, endOfNextMonth, today, toYm, ymLabel } from '../lib/dates.js';
import * as approval from './approval.js';
import * as invoices from './invoices.js';
import * as master from './master.js';
import { nextNumber } from './numbering.js';

export const SEGMENT = '04';

/*================ 施設・居室 ================*/

export async function facilities(activeOnly = true) {
  const rows = await db.query(
    `SELECT f.*, ISNULL(u.UserName, N'') AS ManagerUserName,
            ISNULL(o.RoomCount, 0) AS RoomCount, ISNULL(o.OccupiedCount, 0) AS OccupiedCount
     FROM dbo.m_care_facility f
     LEFT JOIN dbo.m_user u           ON u.UserId = f.ManagerUserId
     LEFT JOIN dbo.v_care_occupancy o ON o.FacilityId = f.FacilityId
     ${activeOnly ? 'WHERE f.IsActive = 1' : ''}
     ORDER BY f.FacilityCode;`);

  return rows.map((r) => {
    const roomCount = int(r.RoomCount);
    const occupied = int(r.OccupiedCount);
    const staff = int(r.StaffCount);
    return {
      facilityId: int(r.FacilityId),
      facilityCode: text(r.FacilityCode),
      facilityName: text(r.FacilityName),
      facilityType: text(r.FacilityType),
      facilityTypeName: name('facilityTypes', text(r.FacilityType)),
      address: str(r.Address),
      tel: str(r.Tel),
      openDate: dateOnly(r.OpenDate),
      capacity: int(r.Capacity),
      staffCount: staff,
      licenseNo: str(r.LicenseNo),
      managerUserId: intOrNull(r.ManagerUserId),
      managerUserName: text(r.ManagerUserName),
      isActive: String(r.IsActive) !== '0',
      roomCount,
      occupiedCount: occupied,
      occupancyRate: roomCount <= 0 ? 0 : Math.round((occupied / roomCount) * 1000) / 10,
      // 入居者数に対する職員数の比率 (「3 対 1」の 3 にあたる値)。常勤換算ではなく在籍人数での目安
      staffRatio: staff <= 0 ? 0 : Math.round((occupied / staff) * 100) / 100,
    };
  });
}

export async function saveFacility(f) {
  if (!f.facilityCode || !f.facilityName) throw new BusinessError('施設コードと施設名は必須です。');

  const values = {
    Code: f.facilityCode, Name: f.facilityName, Type: f.facilityType || 'SERVICED',
    Addr: f.address ?? null, Tel: f.tel ?? null, Open: f.openDate ?? null,
    Capacity: f.capacity ?? 0, Staff: f.staffCount ?? 0, License: f.licenseNo ?? null,
    User: f.managerUserId ?? null, Active: f.isActive !== false,
  };

  if (!f.facilityId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.m_care_facility
         (FacilityCode, FacilityName, FacilityType, Address, Tel, OpenDate, Capacity,
          StaffCount, LicenseNo, ManagerUserId, IsActive)
       VALUES (@Code, @Name, @Type, @Addr, @Tel, @Open, @Capacity, @Staff, @License, @User, @Active);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.m_care_facility
     SET FacilityCode = @Code, FacilityName = @Name, FacilityType = @Type, Address = @Addr,
         Tel = @Tel, OpenDate = @Open, Capacity = @Capacity, StaffCount = @Staff,
         LicenseNo = @License, ManagerUserId = @User, IsActive = @Active
     WHERE FacilityId = @Id;`,
    { ...values, Id: f.facilityId });
  return f.facilityId;
}

/** 施設別の入居率 (v_care_occupancy)。 */
export async function occupancy() {
  const rows = await db.query('SELECT * FROM dbo.v_care_occupancy ORDER BY FacilityCode;');
  return rows.map((r) => ({
    facilityId: int(r.FacilityId),
    facilityCode: text(r.FacilityCode),
    facilityName: text(r.FacilityName),
    facilityType: text(r.FacilityType),
    facilityTypeName: name('facilityTypes', text(r.FacilityType)),
    capacity: int(r.Capacity),
    roomCount: int(r.RoomCount),
    occupiedCount: int(r.OccupiedCount),
    occupancyRate: num(r.OccupancyRate),
    staffCount: int(r.StaffCount),
  }));
}

export async function rooms({ facilityId = null, status = null } = {}) {
  const rows = await db.query(
    `SELECT cr.*, f.FacilityName, ISNULL(res.ResidentName, N'') AS ResidentName
     FROM dbo.m_care_room cr
     INNER JOIN dbo.m_care_facility f ON f.FacilityId = cr.FacilityId
     OUTER APPLY (
       SELECT TOP (1) r.ResidentName
       FROM dbo.t_care_contract cc
       INNER JOIN dbo.t_resident r ON r.ResidentId = cc.ResidentId
       WHERE cc.CareRoomId = cr.CareRoomId AND cc.Status = N'ACTIVE'
       ORDER BY cc.MoveInDate DESC
     ) res
     WHERE (@Fac IS NULL OR cr.FacilityId = @Fac)
       AND (@Status IS NULL OR cr.Status = @Status)
     ORDER BY f.FacilityCode, cr.RoomNo;`,
    { Fac: facilityId, Status: status });

  return rows.map((r) => ({
    careRoomId: int(r.CareRoomId),
    facilityId: int(r.FacilityId),
    facilityName: text(r.FacilityName),
    roomNo: text(r.RoomNo),
    roomType: text(r.RoomType),
    roomTypeName: name('careRoomTypes', text(r.RoomType)),
    floorNo: int(r.FloorNo),
    area: num(r.Area),
    rent: num(r.Rent),
    commonFee: num(r.CommonFee),
    mealFee: num(r.MealFee),
    monthlyTotal: num(r.Rent) + num(r.CommonFee) + num(r.MealFee),
    status: text(r.Status),
    statusName: name('roomStatuses', text(r.Status)),
    residentName: text(r.ResidentName),
  }));
}

export async function saveRoom(room) {
  if (!room.facilityId) throw new BusinessError('施設を選んでください。');
  if (!room.roomNo) throw new BusinessError('居室番号は必須です。');

  const values = {
    Fac: room.facilityId, No: room.roomNo, Type: room.roomType || 'SINGLE',
    Floor: room.floorNo ?? 1, Area: room.area ?? 0, Rent: room.rent ?? 0,
    Cf: room.commonFee ?? 0, Meal: room.mealFee ?? 0, Status: room.status || 'VACANT',
  };

  if (!room.careRoomId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.m_care_room (FacilityId, RoomNo, RoomType, FloorNo, Area, Rent, CommonFee, MealFee, Status)
       VALUES (@Fac, @No, @Type, @Floor, @Area, @Rent, @Cf, @Meal, @Status);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.m_care_room
     SET RoomNo = @No, RoomType = @Type, FloorNo = @Floor, Area = @Area,
         Rent = @Rent, CommonFee = @Cf, MealFee = @Meal, Status = @Status
     WHERE CareRoomId = @Id;`,
    { ...values, Id: room.careRoomId });
  return room.careRoomId;
}

/*================ 入居者 ================*/

function shapeResident(r) {
  const birth = dateOnly(r.BirthDate);
  const copay = num(r.CopayRate);
  return {
    residentId: int(r.ResidentId),
    residentNo: text(r.ResidentNo),
    residentName: text(r.ResidentName),
    residentKana: str(r.ResidentKana),
    gender: str(r.Gender),
    genderName: text(r.Gender) === 'M' ? '男性' : text(r.Gender) === 'F' ? '女性' : '',
    birthDate: birth,
    age: birth ? Math.floor(diffMonths(today(), birth) / 12) : null,
    careLevel: text(r.CareLevel),
    careLevelName: name('careLevels', text(r.CareLevel)),
    insuranceNo: str(r.InsuranceNo),
    copayRate: copay,
    copayRateDisplay: `${Math.round(copay * 10)}割`,
    familyName: str(r.FamilyName),
    familyTel: str(r.FamilyTel),
    familyRelation: str(r.FamilyRelation),
    partnerId: intOrNull(r.PartnerId),
    partnerName: text(r.PartnerName),
    status: text(r.Status),
    statusName: name('residentStatuses', text(r.Status)),
    remarks: str(r.Remarks),
    facilityName: text(r.FacilityName),
    roomNo: text(r.RoomNo),
  };
}

export async function residents({ status = null, careLevel = null, keyword = null } = {}) {
  const rows = await db.query(
    `SELECT r.*, ISNULL(p.PartnerName, N'') AS PartnerName,
            ISNULL(x.FacilityName, N'') AS FacilityName, ISNULL(x.RoomNo, N'') AS RoomNo
     FROM dbo.t_resident r
     LEFT JOIN dbo.m_partner p ON p.PartnerId = r.PartnerId
     OUTER APPLY (
       SELECT TOP (1) f.FacilityName, cr.RoomNo
       FROM dbo.t_care_contract cc
       INNER JOIN dbo.m_care_room cr     ON cr.CareRoomId = cc.CareRoomId
       INNER JOIN dbo.m_care_facility f  ON f.FacilityId = cr.FacilityId
       WHERE cc.ResidentId = r.ResidentId AND cc.Status = N'ACTIVE'
       ORDER BY cc.MoveInDate DESC
     ) x
     WHERE (@Status IS NULL OR r.Status = @Status)
       AND (@Level IS NULL OR r.CareLevel = @Level)
       AND (@Kw IS NULL OR r.ResidentName LIKE @Kw OR r.ResidentKana LIKE @Kw OR r.ResidentNo LIKE @Kw)
     ORDER BY r.ResidentNo;`,
    { Status: status, Level: careLevel, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shapeResident);
}

export async function getResident(residentId) {
  const r = await db.first(
    `SELECT r.*, ISNULL(p.PartnerName, N'') AS PartnerName, N'' AS FacilityName, N'' AS RoomNo
     FROM dbo.t_resident r
     LEFT JOIN dbo.m_partner p ON p.PartnerId = r.PartnerId
     WHERE r.ResidentId = @Id;`,
    { Id: residentId });
  return r ? shapeResident(r) : null;
}

export async function saveResident(res) {
  if (!res.residentName) throw new BusinessError('氏名は必須です。');

  const values = {
    Name: res.residentName, Kana: res.residentKana ?? null, Gender: res.gender ?? null,
    Birth: res.birthDate ?? null, Level: res.careLevel || 'SELF', Insurance: res.insuranceNo ?? null,
    Copay: res.copayRate ?? 0.1, Family: res.familyName ?? null, FamilyTel: res.familyTel ?? null,
    Relation: res.familyRelation ?? null, Partner: res.partnerId ?? null,
    Status: res.status || 'ACTIVE', Remarks: res.remarks ?? null,
  };

  if (!res.residentId) {
    return db.transaction(async (tx) => {
      const no = res.residentNo || await nextNumber(tx, 'RS');
      return int(await tx.scalar(
        `INSERT INTO dbo.t_resident
           (ResidentNo, ResidentName, ResidentKana, Gender, BirthDate, CareLevel, InsuranceNo,
            CopayRate, FamilyName, FamilyTel, FamilyRelation, PartnerId, Status, Remarks)
         VALUES (@No, @Name, @Kana, @Gender, @Birth, @Level, @Insurance,
                 @Copay, @Family, @FamilyTel, @Relation, @Partner, @Status, @Remarks);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no }));
    });
  }

  await db.execute(
    `UPDATE dbo.t_resident
     SET ResidentName = @Name, ResidentKana = @Kana, Gender = @Gender, BirthDate = @Birth,
         CareLevel = @Level, InsuranceNo = @Insurance, CopayRate = @Copay, FamilyName = @Family,
         FamilyTel = @FamilyTel, FamilyRelation = @Relation, PartnerId = @Partner,
         Status = @Status, Remarks = @Remarks
     WHERE ResidentId = @Id;`,
    { ...values, Id: res.residentId });
  return res.residentId;
}

/*================ 入居契約 ================*/

const CONTRACT_SELECT = `
SELECT cc.*, r.ResidentName, r.CareLevel, r.CopayRate, r.PartnerId AS BillingPartnerId,
       ISNULL(p.PartnerName, N'') AS BillingPartnerName, f.FacilityName, cr.RoomNo
FROM dbo.t_care_contract cc
INNER JOIN dbo.t_resident r       ON r.ResidentId = cc.ResidentId
INNER JOIN dbo.m_care_room cr     ON cr.CareRoomId = cc.CareRoomId
INNER JOIN dbo.m_care_facility f  ON f.FacilityId = cr.FacilityId
LEFT  JOIN dbo.m_partner p        ON p.PartnerId = r.PartnerId`;

function shapeContract(r) {
  return {
    careContractId: int(r.CareContractId),
    contractNo: text(r.ContractNo),
    residentId: int(r.ResidentId),
    residentName: text(r.ResidentName),
    careLevel: text(r.CareLevel),
    careLevelName: name('careLevels', text(r.CareLevel)),
    copayRate: num(r.CopayRate),
    billingPartnerId: intOrNull(r.BillingPartnerId),
    billingPartnerName: text(r.BillingPartnerName),
    careRoomId: int(r.CareRoomId),
    facilityName: text(r.FacilityName),
    roomNo: text(r.RoomNo),
    contractDate: dateOnly(r.ContractDate),
    moveInDate: dateOnly(r.MoveInDate),
    moveOutDate: dateOnly(r.MoveOutDate),
    entranceFee: num(r.EntranceFee),
    rent: num(r.Rent),
    commonFee: num(r.CommonFee),
    mealFee: num(r.MealFee),
    monthlyBase: num(r.Rent) + num(r.CommonFee) + num(r.MealFee),
    status: text(r.Status),
    statusName: name('leaseStatuses', text(r.Status)),
    staffUserId: intOrNull(r.StaffUserId),
    remarks: str(r.Remarks),
  };
}

export async function contracts({ status = null, facilityId = null, keyword = null } = {}) {
  const rows = await db.query(
    `${CONTRACT_SELECT}
     WHERE (@Status IS NULL OR cc.Status = @Status)
       AND (@Fac IS NULL OR f.FacilityId = @Fac)
       AND (@Kw IS NULL OR r.ResidentName LIKE @Kw OR cc.ContractNo LIKE @Kw)
     ORDER BY f.FacilityCode, cr.RoomNo;`,
    { Status: status, Fac: facilityId, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shapeContract);
}

export async function getContract(contractId) {
  const r = await db.first(`${CONTRACT_SELECT} WHERE cc.CareContractId = @Id;`, { Id: contractId });
  return r ? shapeContract(r) : null;
}

export async function saveContract(c, userId = null) {
  if (!c.residentId) throw new BusinessError('入居者を選んでください。');
  if (!c.careRoomId) throw new BusinessError('居室を選んでください。');

  const values = {
    Resident: c.residentId, Room: c.careRoomId, CDate: c.contractDate ?? today(),
    MoveIn: c.moveInDate ?? today(), MoveOut: c.moveOutDate ?? null,
    Entrance: c.entranceFee ?? 0, Rent: c.rent ?? 0, Cf: c.commonFee ?? 0, Meal: c.mealFee ?? 0,
    Status: c.status || 'DRAFT', User: c.staffUserId ?? null, Remarks: c.remarks ?? null,
  };

  return db.transaction(async (tx) => {
    let id = c.careContractId ?? 0;

    if (!id) {
      const no = c.contractNo || await nextNumber(tx, 'CC', values.CDate);
      id = int(await tx.scalar(
        `INSERT INTO dbo.t_care_contract
           (ContractNo, ResidentId, CareRoomId, ContractDate, MoveInDate, MoveOutDate,
            EntranceFee, Rent, CommonFee, MealFee, Status, StaffUserId, Remarks, CreatedBy)
         VALUES (@No, @Resident, @Room, @CDate, @MoveIn, @MoveOut,
                 @Entrance, @Rent, @Cf, @Meal, @Status, @User, @Remarks, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no, By: userId }));
    } else {
      await tx.execute(
        `UPDATE dbo.t_care_contract
         SET ResidentId = @Resident, CareRoomId = @Room, ContractDate = @CDate, MoveInDate = @MoveIn,
             MoveOutDate = @MoveOut, EntranceFee = @Entrance, Rent = @Rent, CommonFee = @Cf,
             MealFee = @Meal, Status = @Status, StaffUserId = @User, Remarks = @Remarks
         WHERE CareContractId = @Id;`,
        { ...values, Id: id });
    }

    await updateRoomStatus(tx, c.careRoomId);
    return id;
  });
}

async function updateRoomStatus(tx, careRoomId) {
  await tx.execute(
    `UPDATE dbo.m_care_room
     SET Status = CASE
         WHEN EXISTS (SELECT 1 FROM dbo.t_care_contract cc
                      WHERE cc.CareRoomId = @Id AND cc.Status = N'ACTIVE') THEN N'OCCUPIED'
         WHEN EXISTS (SELECT 1 FROM dbo.t_care_contract cc
                      WHERE cc.CareRoomId = @Id AND cc.Status IN (N'PENDING', N'APPROVED')) THEN N'RESERVED'
         ELSE N'VACANT' END
     WHERE CareRoomId = @Id;`,
    { Id: careRoomId });
}

export async function submitContract(contractId, userId) {
  const c = await getContract(contractId);
  if (!c) throw new BusinessError('入居契約が見つかりません。');
  if (c.status !== 'DRAFT' && c.status !== 'PENDING') {
    throw new BusinessError('作成中の契約だけが申請できます。');
  }

  return db.transaction(async (tx) => {
    const routed = await approval.submit(tx, {
      targetType: 'CARE', targetId: contractId, targetNo: c.contractNo,
      title: `${c.facilityName} ${c.roomNo} ${c.residentName} 月額 ${c.monthlyBase.toLocaleString()}円`,
      amount: c.monthlyBase, segmentCode: SEGMENT, requestedBy: userId,
    });
    await tx.execute('UPDATE dbo.t_care_contract SET Status = @Status WHERE CareContractId = @Id;',
      { Status: routed ? 'PENDING' : 'ACTIVE', Id: contractId });
    await updateRoomStatus(tx, c.careRoomId);
    return { routed };
  });
}

export async function applyContractApproval(contractId, outcome) {
  const status = outcome === approval.OUTCOME.COMPLETED ? 'ACTIVE'
    : outcome === approval.OUTCOME.REJECTED ? 'DRAFT' : 'PENDING';

  await db.transaction(async (tx) => {
    await tx.execute('UPDATE dbo.t_care_contract SET Status = @Status WHERE CareContractId = @Id;',
      { Status: status, Id: contractId });
    const roomId = await tx.scalar(
      'SELECT CareRoomId FROM dbo.t_care_contract WHERE CareContractId = @Id;', { Id: contractId });
    if (roomId !== null && roomId !== undefined) await updateRoomStatus(tx, int(roomId));
  });
}

/** 退居。居室を空きに戻す。 */
export async function moveOut(contractId, moveOutDate, residentStatus = 'LEFT') {
  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE dbo.t_care_contract SET Status = N'TERMINATED', MoveOutDate = @Date
       WHERE CareContractId = @Id;`,
      { Date: moveOutDate, Id: contractId });

    await tx.execute(
      `UPDATE r SET Status = @Status
       FROM dbo.t_resident r
       INNER JOIN dbo.t_care_contract cc ON cc.ResidentId = r.ResidentId
       WHERE cc.CareContractId = @Id;`,
      { Status: residentStatus, Id: contractId });

    const roomId = await tx.scalar(
      'SELECT CareRoomId FROM dbo.t_care_contract WHERE CareContractId = @Id;', { Id: contractId });
    if (roomId !== null && roomId !== undefined) await updateRoomStatus(tx, int(roomId));
  });
}

/*================ 介護サービス利用 ================*/

export async function usages({ billingYm = null, contractId = null } = {}) {
  const rows = await db.query(
    `SELECT u.*, r.ResidentName, s.ServiceName, s.ServiceType
     FROM dbo.t_care_usage u
     INNER JOIN dbo.t_care_contract cc ON cc.CareContractId = u.CareContractId
     INNER JOIN dbo.t_resident r       ON r.ResidentId = cc.ResidentId
     INNER JOIN dbo.m_care_service s   ON s.CareServiceId = u.CareServiceId
     WHERE (@Ym IS NULL OR u.BillingYm = @Ym)
       AND (@Cid IS NULL OR u.CareContractId = @Cid)
     ORDER BY u.UsageDate DESC, u.UsageId DESC;`,
    { Ym: billingYm, Cid: contractId });

  return rows.map((r) => ({
    usageId: int(r.UsageId),
    careContractId: int(r.CareContractId),
    residentName: text(r.ResidentName),
    careServiceId: int(r.CareServiceId),
    serviceName: text(r.ServiceName),
    serviceType: text(r.ServiceType),
    serviceTypeName: name('careServiceTypes', text(r.ServiceType)),
    usageDate: dateOnly(r.UsageDate),
    quantity: num(r.Quantity),
    points: int(r.Points),
    amount: num(r.Amount),
    billingYm: text(r.BillingYm),
    invoiceId: intOrNull(r.InvoiceId),
    staffUserId: intOrNull(r.StaffUserId),
    note: str(r.Note),
  }));
}

/**
 * サービス利用の記録。自己負担額は入居者の負担割合から計算する。
 * 介護保険のサービスは「単位数 × 10 円 × 負担割合」、自費サービスは単価をそのまま使う。
 */
export async function registerUsage({ contractId, careServiceId, usageDate, quantity = 1, staffUserId = null, note = null }) {
  const contract = await getContract(contractId);
  if (!contract) throw new BusinessError('入居契約が見つかりません。');

  const service = (await master.careServices(false)).find((s) => s.careServiceId === careServiceId);
  if (!service) throw new BusinessError('サービス品目が見つかりません。');

  const unitAmount = master.calcCopay(service, contract.copayRate);
  const amount = Math.round(unitAmount * Number(quantity ?? 1));

  const usageId = await db.transaction(async (tx) => int(await tx.scalar(
    `INSERT INTO dbo.t_care_usage
       (CareContractId, CareServiceId, UsageDate, Quantity, Points, Amount, BillingYm, StaffUserId, Note)
     VALUES (@Cid, @Sid, @Date, @Qty, @Points, @Amount, @Ym, @User, @Note);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
    {
      Cid: contractId, Sid: careServiceId, Date: usageDate, Qty: Number(quantity ?? 1),
      Points: Math.trunc(service.unitPoint * Number(quantity ?? 1)), Amount: amount,
      Ym: toYm(usageDate), User: staffUserId, Note: note,
    })));

  return { usageId, amount, service, contract };
}

export async function deleteUsage(usageId) {
  await db.execute('DELETE FROM dbo.t_care_usage WHERE UsageId = @Id AND InvoiceId IS NULL;', { Id: usageId });
}

/*================ 月次請求 ================*/

/**
 * 指定月の施設利用料を請求する。
 * 家賃は非課税、管理費は課税 10%、食費は軽減税率 8%、介護サービスの自己負担は不課税。
 */
export async function createMonthlyInvoices(billingYm, invoiceDate, userId = null) {
  const taxes = await master.taxClasses();
  const taxFree = taxes.find((t) => t.taxClassCode === 'TFREE');
  const tax10 = taxes.find((t) => t.taxClassCode === 'T10');
  const tax8 = taxes.find((t) => t.taxClassCode === 'T08');
  const noTax = taxes.find((t) => t.taxClassCode === 'T00');

  const rentItem = await master.itemByCode('CARE-RENT');
  const feeItem = await master.itemByCode('CARE-CF');
  const mealItem = await master.itemByCode('CARE-MEAL');
  const svcItem = await master.itemByCode('CARE-SVC');

  const list = await contracts({ status: 'ACTIVE' });
  let created = 0;

  for (const c of list) {
    if (!c.billingPartnerId) continue;   // 請求先が未設定の契約は飛ばす
    if (await invoices.exists('CARE', c.careContractId, billingYm)) continue;

    const used = await usages({ billingYm, contractId: c.careContractId });
    const serviceAmount = used.reduce((s, u) => s + u.amount, 0);

    const lines = [{
      itemId: rentItem?.itemId ?? null, itemName: '居室家賃', quantity: 1, unitName: '月',
      unitPrice: c.rent, amount: c.rent,
      taxClassId: taxFree.taxClassId, accountId: rentItem?.accountId ?? null,
    }];

    if (c.commonFee > 0) {
      lines.push({
        itemId: feeItem?.itemId ?? null, itemName: '管理費', quantity: 1, unitName: '月',
        unitPrice: c.commonFee, amount: c.commonFee,
        taxClassId: tax10.taxClassId, accountId: feeItem?.accountId ?? null,
      });
    }
    if (c.mealFee > 0) {
      lines.push({
        itemId: mealItem?.itemId ?? null, itemName: '食費', quantity: 1, unitName: '月',
        unitPrice: c.mealFee, amount: c.mealFee,
        taxClassId: tax8.taxClassId, accountId: mealItem?.accountId ?? null,
      });
    }
    if (serviceAmount > 0) {
      lines.push({
        itemId: svcItem?.itemId ?? null,
        itemName: `介護サービス自己負担額 (${Math.round(c.copayRate * 10)}割 / ${used.length}件)`,
        quantity: 1, unitName: '月', unitPrice: serviceAmount, amount: serviceAmount,
        taxClassId: noTax.taxClassId, accountId: svcItem?.accountId ?? null,
      });
    }

    const invoiceId = await invoices.create({
      invoiceDate,
      segmentCode: SEGMENT,
      sourceType: 'CARE',
      sourceId: c.careContractId,
      partnerId: c.billingPartnerId,
      billingYm,
      subject: `${c.facilityName} ${c.roomNo} ${c.residentName} ${ymLabel(billingYm)}分`,
      dueDate: endOfNextMonth(invoiceDate),
      lines,
    }, { createdBy: userId });

    await db.execute(
      'UPDATE dbo.t_care_usage SET InvoiceId = @Inv WHERE CareContractId = @Cid AND BillingYm = @Ym;',
      { Inv: invoiceId, Cid: c.careContractId, Ym: billingYm });

    created++;
  }

  return created;
}

/*================ 職員シフト ================*/

export async function shifts(facilityId, from, to) {
  const rows = await db.query(
    `SELECT s.*, f.FacilityName, u.UserName
     FROM dbo.t_staff_shift s
     INNER JOIN dbo.m_care_facility f ON f.FacilityId = s.FacilityId
     INNER JOIN dbo.m_user u          ON u.UserId = s.UserId
     WHERE s.FacilityId = @Fac AND s.ShiftDate BETWEEN @From AND @To
     ORDER BY s.ShiftDate, u.UserName;`,
    { Fac: facilityId, From: from, To: to });

  return rows.map((r) => {
    const start = r.StartTime ? String(r.StartTime).slice(0, 5) : '';
    const end = r.EndTime ? String(r.EndTime).slice(0, 5) : '';
    return {
      shiftId: int(r.ShiftId),
      facilityId: int(r.FacilityId),
      facilityName: text(r.FacilityName),
      shiftDate: dateOnly(r.ShiftDate),
      userId: int(r.UserId),
      userName: text(r.UserName),
      shiftType: text(r.ShiftType),
      shiftTypeName: name('shiftTypes', text(r.ShiftType)),
      startTime: start,
      endTime: end,
      timeRange: start && end ? `${start}〜${end}` : '',
      jobType: str(r.JobType),
      note: str(r.Note),
    };
  });
}

/** シフトの登録。同じ施設・同じ日・同じ職員の行は上書きする。 */
export async function saveShift(s) {
  if (!s.facilityId) throw new BusinessError('施設を選んでください。');
  if (!s.userId) throw new BusinessError('職員を選んでください。');

  await db.execute(
    `UPDATE dbo.t_staff_shift
     SET ShiftType = @Type, StartTime = @Start, EndTime = @End, JobType = @Job, Note = @Note
     WHERE FacilityId = @Fac AND ShiftDate = @Date AND UserId = @User;

     IF @@ROWCOUNT = 0
     INSERT INTO dbo.t_staff_shift (FacilityId, ShiftDate, UserId, ShiftType, StartTime, EndTime, JobType, Note)
     VALUES (@Fac, @Date, @User, @Type, @Start, @End, @Job, @Note);`,
    {
      Fac: s.facilityId, Date: s.shiftDate, User: s.userId, Type: s.shiftType || 'DAY',
      Start: s.startTime || null, End: s.endTime || null, Job: s.jobType ?? null, Note: s.note ?? null,
    });
}

export async function deleteShift(shiftId) {
  await db.execute('DELETE FROM dbo.t_staff_shift WHERE ShiftId = @Id;', { Id: shiftId });
}
