/**
 * ③ 賃貸事業。
 *
 * 物件・部屋 → 入居申込・審査 → 賃貸借契約 → 月次賃料請求 → 入金 → 更新・解約。
 * 住宅の家賃は消費税が非課税、駐車場使用料は課税という違いがあるため、
 * 請求明細で税区分を分ける。
 */

import { db } from '../db/index.js';
import { dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { name } from '../lib/codes.js';
import { addMonths, dayInMonth, diffDays, today, ymLabel } from '../lib/dates.js';
import * as approval from './approval.js';
import * as invoices from './invoices.js';
import * as master from './master.js';
import { nextNumber } from './numbering.js';

export const SEGMENT = '03';

/*================ 建物・部屋 ================*/

export async function buildings(activeOnly = true) {
  const rows = await db.query(
    `SELECT b.*, ISNULL(p.PartnerName, N'') AS OwnerName, ISNULL(u.UserName, N'') AS ManagerUserName,
            ISNULL(o.OccupiedCount, 0) AS OccupiedCount, ISNULL(o.VacantCount, 0) AS VacantCount,
            ISNULL(o.MonthlyRentTotal, 0) AS MonthlyRentTotal,
            ISNULL(o.PotentialRentTotal, 0) AS PotentialRentTotal
     FROM dbo.m_rental_building b
     LEFT JOIN dbo.m_partner p          ON p.PartnerId = b.OwnerPartnerId
     LEFT JOIN dbo.m_user u             ON u.UserId = b.ManagerUserId
     LEFT JOIN dbo.v_rental_occupancy o ON o.BuildingId = b.BuildingId
     ${activeOnly ? 'WHERE b.IsActive = 1' : ''}
     ORDER BY b.BuildingCode;`);

  return rows.map((r) => {
    const rooms = int(r.RoomCount);
    const occupied = int(r.OccupiedCount);
    return {
      buildingId: int(r.BuildingId),
      buildingCode: text(r.BuildingCode),
      buildingName: text(r.BuildingName),
      address: str(r.Address),
      buildingType: text(r.BuildingType),
      buildingTypeName: name('buildingTypes', text(r.BuildingType)),
      structureName: str(r.StructureName),
      builtYear: int(r.BuiltYear),
      roomCount: rooms,
      ownerPartnerId: intOrNull(r.OwnerPartnerId),
      ownerName: text(r.OwnerName),
      manageType: text(r.ManageType),
      manageTypeName: name('manageTypes', text(r.ManageType)),
      managerUserId: intOrNull(r.ManagerUserId),
      managerUserName: text(r.ManagerUserName),
      isActive: String(r.IsActive) !== '0',
      occupiedCount: occupied,
      vacantCount: int(r.VacantCount),
      occupancyRate: rooms <= 0 ? 0 : Math.round((occupied / rooms) * 1000) / 10,
      monthlyRentTotal: num(r.MonthlyRentTotal),
      potentialRentTotal: num(r.PotentialRentTotal),
      vacancyLoss: num(r.PotentialRentTotal) - num(r.MonthlyRentTotal),
    };
  });
}

export async function saveBuilding(b) {
  if (!b.buildingCode || !b.buildingName) throw new BusinessError('建物コードと建物名は必須です。');

  const values = {
    Code: b.buildingCode, Name: b.buildingName, Addr: b.address ?? null,
    Type: b.buildingType || 'APARTMENT', Structure: b.structureName ?? null,
    Year: b.builtYear ?? 0, Rooms: b.roomCount ?? 0, Owner: b.ownerPartnerId ?? null,
    Manage: b.manageType || 'OWNED', User: b.managerUserId ?? null, Active: b.isActive !== false,
  };

  if (!b.buildingId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.m_rental_building
         (BuildingCode, BuildingName, Address, BuildingType, StructureName, BuiltYear,
          RoomCount, OwnerPartnerId, ManageType, ManagerUserId, IsActive)
       VALUES (@Code, @Name, @Addr, @Type, @Structure, @Year, @Rooms, @Owner, @Manage, @User, @Active);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.m_rental_building
     SET BuildingCode = @Code, BuildingName = @Name, Address = @Addr, BuildingType = @Type,
         StructureName = @Structure, BuiltYear = @Year, RoomCount = @Rooms,
         OwnerPartnerId = @Owner, ManageType = @Manage, ManagerUserId = @User, IsActive = @Active
     WHERE BuildingId = @Id;`,
    { ...values, Id: b.buildingId });
  return b.buildingId;
}

/** 建物別の稼働率 (v_rental_occupancy)。 */
export async function occupancy() {
  const rows = await db.query('SELECT * FROM dbo.v_rental_occupancy ORDER BY BuildingCode;');
  return rows.map((r) => ({
    buildingId: int(r.BuildingId),
    buildingCode: text(r.BuildingCode),
    buildingName: text(r.BuildingName),
    roomCount: int(r.RoomCount),
    occupiedCount: int(r.OccupiedCount),
    vacantCount: int(r.VacantCount),
    occupancyRate: num(r.OccupancyRate),
    monthlyRentTotal: num(r.MonthlyRentTotal),
    potentialRentTotal: num(r.PotentialRentTotal),
    vacancyLoss: num(r.PotentialRentTotal) - num(r.MonthlyRentTotal),
  }));
}

export async function rooms({ buildingId = null, status = null } = {}) {
  const rows = await db.query(
    `SELECT r.*, b.BuildingName, ISNULL(p.PartnerName, N'') AS TenantName
     FROM dbo.m_rental_room r
     INNER JOIN dbo.m_rental_building b ON b.BuildingId = r.BuildingId
     OUTER APPLY (
       SELECT TOP (1) pt.PartnerName
       FROM dbo.t_lease_contract lc
       INNER JOIN dbo.m_partner pt ON pt.PartnerId = lc.PartnerId
       WHERE lc.RoomId = r.RoomId AND lc.Status = N'ACTIVE'
       ORDER BY lc.StartDate DESC
     ) p
     WHERE (@Bld IS NULL OR r.BuildingId = @Bld)
       AND (@Status IS NULL OR r.Status = @Status)
     ORDER BY b.BuildingCode, r.RoomNo;`,
    { Bld: buildingId, Status: status });

  return rows.map((r) => ({
    roomId: int(r.RoomId),
    buildingId: int(r.BuildingId),
    buildingName: text(r.BuildingName),
    roomNo: text(r.RoomNo),
    floorPlan: str(r.FloorPlan),
    area: num(r.Area),
    floorNo: int(r.FloorNo),
    rent: num(r.Rent),
    commonFee: num(r.CommonFee),
    parkingFee: num(r.ParkingFee),
    monthlyTotal: num(r.Rent) + num(r.CommonFee) + num(r.ParkingFee),
    depositMonths: num(r.DepositMonths),
    keyMoneyMonths: num(r.KeyMoneyMonths),
    status: text(r.Status),
    statusName: name('roomStatuses', text(r.Status)),
    remarks: str(r.Remarks),
    tenantName: text(r.TenantName),
  }));
}

export async function saveRoom(room) {
  if (!room.buildingId) throw new BusinessError('建物を選んでください。');
  if (!room.roomNo) throw new BusinessError('部屋番号は必須です。');

  const values = {
    Bld: room.buildingId, No: room.roomNo, Plan: room.floorPlan ?? null, Area: room.area ?? 0,
    Floor: room.floorNo ?? 1, Rent: room.rent ?? 0, Cf: room.commonFee ?? 0,
    Parking: room.parkingFee ?? 0, Dep: room.depositMonths ?? 1, KeyMoney: room.keyMoneyMonths ?? 1,
    Status: room.status || 'VACANT', Remarks: room.remarks ?? null,
  };

  if (!room.roomId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.m_rental_room
         (BuildingId, RoomNo, FloorPlan, Area, FloorNo, Rent, CommonFee, ParkingFee,
          DepositMonths, KeyMoneyMonths, Status, Remarks)
       VALUES (@Bld, @No, @Plan, @Area, @Floor, @Rent, @Cf, @Parking, @Dep, @KeyMoney, @Status, @Remarks);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.m_rental_room
     SET RoomNo = @No, FloorPlan = @Plan, Area = @Area, FloorNo = @Floor, Rent = @Rent,
         CommonFee = @Cf, ParkingFee = @Parking, DepositMonths = @Dep, KeyMoneyMonths = @KeyMoney,
         Status = @Status, Remarks = @Remarks
     WHERE RoomId = @Id;`,
    { ...values, Id: room.roomId });
  return room.roomId;
}

/*================ 入居申込・審査 ================*/

export async function applications({ screeningResult = null, buildingId = null } = {}) {
  const rows = await db.query(
    `SELECT a.*, b.BuildingName, r.RoomNo, r.Rent AS RoomRent,
            ISNULL(g.PartnerName, N'') AS GuaranteeCompanyName, ISNULL(u.UserName, N'') AS StaffUserName
     FROM dbo.t_rental_application a
     INNER JOIN dbo.m_rental_room r     ON r.RoomId = a.RoomId
     INNER JOIN dbo.m_rental_building b ON b.BuildingId = r.BuildingId
     LEFT  JOIN dbo.m_partner g         ON g.PartnerId = a.GuaranteeCompanyId
     LEFT  JOIN dbo.m_user u            ON u.UserId = a.StaffUserId
     WHERE (@Result IS NULL OR a.ScreeningResult = @Result)
       AND (@Bld IS NULL OR b.BuildingId = @Bld)
     ORDER BY a.ApplicationDate DESC, a.ApplicationId DESC;`,
    { Result: screeningResult, Bld: buildingId });

  return rows.map((r) => {
    const income = num(r.AnnualIncome);
    const rent = num(r.RoomRent);
    return {
      applicationId: int(r.ApplicationId),
      applicationNo: text(r.ApplicationNo),
      roomId: int(r.RoomId),
      buildingName: text(r.BuildingName),
      roomNo: text(r.RoomNo),
      applicantName: text(r.ApplicantName),
      applicantKana: str(r.ApplicantKana),
      tel: str(r.Tel),
      email: str(r.Email),
      occupation: str(r.Occupation),
      annualIncome: income,
      roomRent: rent,
      // 年収に対する家賃負担率 (%)。入居審査の目安に使う
      rentBurdenRate: income <= 0 ? 0 : Math.round(((rent * 12) / income) * 1000) / 10,
      guarantorName: str(r.GuarantorName),
      guaranteeCompanyId: intOrNull(r.GuaranteeCompanyId),
      guaranteeCompanyName: text(r.GuaranteeCompanyName),
      applicationDate: dateOnly(r.ApplicationDate),
      desiredMoveIn: dateOnly(r.DesiredMoveIn),
      screeningResult: text(r.ScreeningResult),
      screeningResultName: name('screeningResults', text(r.ScreeningResult)),
      screeningDate: dateOnly(r.ScreeningDate),
      screeningNote: str(r.ScreeningNote),
      staffUserId: intOrNull(r.StaffUserId),
      staffUserName: text(r.StaffUserName),
    };
  });
}

export async function saveApplication(a) {
  if (!a.roomId) throw new BusinessError('部屋を選んでください。');
  if (!a.applicantName) throw new BusinessError('申込者は必須です。');

  const values = {
    Room: a.roomId, Name: a.applicantName, Kana: a.applicantKana ?? null, Tel: a.tel ?? null,
    Mail: a.email ?? null, Job: a.occupation ?? null, Income: a.annualIncome ?? 0,
    Guarantor: a.guarantorName ?? null, Guarantee: a.guaranteeCompanyId ?? null,
    Date: a.applicationDate ?? today(), MoveIn: a.desiredMoveIn ?? null,
    Result: a.screeningResult || 'PENDING', ScreenDate: a.screeningDate ?? null,
    Note: a.screeningNote ?? null, User: a.staffUserId ?? null,
  };

  return db.transaction(async (tx) => {
    if (!a.applicationId) {
      const no = a.applicationNo || await nextNumber(tx, 'RA', values.Date);
      const id = int(await tx.scalar(
        `INSERT INTO dbo.t_rental_application
           (ApplicationNo, RoomId, ApplicantName, ApplicantKana, Tel, Email, Occupation,
            AnnualIncome, GuarantorName, GuaranteeCompanyId, ApplicationDate, DesiredMoveIn,
            ScreeningResult, ScreeningDate, ScreeningNote, StaffUserId)
         VALUES (@No, @Room, @Name, @Kana, @Tel, @Mail, @Job,
                 @Income, @Guarantor, @Guarantee, @Date, @MoveIn,
                 @Result, @ScreenDate, @Note, @User);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no }));

      // 申込が入った部屋は「申込あり」にして、他の案内を止める
      await tx.execute(
        "UPDATE dbo.m_rental_room SET Status = N'RESERVED' WHERE RoomId = @Id AND Status = N'VACANT';",
        { Id: a.roomId });
      return id;
    }

    await tx.execute(
      `UPDATE dbo.t_rental_application
       SET RoomId = @Room, ApplicantName = @Name, ApplicantKana = @Kana, Tel = @Tel, Email = @Mail,
           Occupation = @Job, AnnualIncome = @Income, GuarantorName = @Guarantor,
           GuaranteeCompanyId = @Guarantee, ApplicationDate = @Date, DesiredMoveIn = @MoveIn,
           ScreeningResult = @Result, ScreeningDate = @ScreenDate, ScreeningNote = @Note, StaffUserId = @User
       WHERE ApplicationId = @Id;`,
      { ...values, Id: a.applicationId });
    return a.applicationId;
  });
}

/**
 * 入居審査の結果を登録する。否決なら部屋を空室に戻す。
 * 年収に対する家賃負担率が 30% を超える場合は、参考として審査メモに残す。
 */
export async function screen(applicationId, passed, note, userId) {
  const app = (await applications()).find((a) => a.applicationId === applicationId);
  if (!app) throw new BusinessError('入居申込が見つかりません。');

  let memo = note ?? null;
  if (passed && app.rentBurdenRate > 30) {
    memo = `${memo ?? ''} (家賃負担率 ${app.rentBurdenRate.toFixed(1)}% / 目安30%超)`.trim();
  }

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE dbo.t_rental_application
       SET ScreeningResult = @Result, ScreeningDate = @Date, ScreeningNote = @Note, StaffUserId = @User
       WHERE ApplicationId = @Id;`,
      {
        Result: passed ? 'PASSED' : 'REJECTED', Date: today(), Note: memo,
        User: userId, Id: applicationId,
      });

    if (!passed) {
      await tx.execute(
        `UPDATE r SET Status = N'VACANT'
         FROM dbo.m_rental_room r
         WHERE r.RoomId = @Room AND r.Status = N'RESERVED'
           AND NOT EXISTS (SELECT 1 FROM dbo.t_lease_contract lc
                           WHERE lc.RoomId = r.RoomId AND lc.Status IN (N'ACTIVE', N'APPROVED'));`,
        { Room: app.roomId });
    }
  });

  return { rentBurdenRate: app.rentBurdenRate, note: memo };
}

/*================ 賃貸借契約 ================*/

const LEASE_SELECT = `
SELECT lc.*, b.BuildingName, r.RoomNo, p.PartnerName, ISNULL(u.UserName, N'') AS StaffUserName
FROM dbo.t_lease_contract lc
INNER JOIN dbo.m_rental_room r     ON r.RoomId = lc.RoomId
INNER JOIN dbo.m_rental_building b ON b.BuildingId = r.BuildingId
INNER JOIN dbo.m_partner p         ON p.PartnerId = lc.PartnerId
LEFT  JOIN dbo.m_user u            ON u.UserId = lc.StaffUserId`;

function shapeLease(r) {
  const end = dateOnly(r.EndDate);
  const days = end ? diffDays(end, today()) : 0;
  const status = text(r.Status);
  return {
    leaseId: int(r.LeaseId),
    contractNo: text(r.ContractNo),
    roomId: int(r.RoomId),
    buildingName: text(r.BuildingName),
    roomNo: text(r.RoomNo),
    applicationId: intOrNull(r.ApplicationId),
    partnerId: int(r.PartnerId),
    partnerName: text(r.PartnerName),
    contractDate: dateOnly(r.ContractDate),
    startDate: dateOnly(r.StartDate),
    endDate: end,
    daysToExpiry: days,
    isRenewalDue: status === 'ACTIVE' && days <= 90 && days >= 0,
    contractMonths: int(r.ContractMonths),
    rent: num(r.Rent),
    commonFee: num(r.CommonFee),
    parkingFee: num(r.ParkingFee),
    monthlyTotal: num(r.Rent) + num(r.CommonFee) + num(r.ParkingFee),
    depositAmount: num(r.DepositAmount),
    keyMoney: num(r.KeyMoney),
    paymentDay: int(r.PaymentDay),
    renewalCount: int(r.RenewalCount),
    status,
    statusName: name('leaseStatuses', status),
    staffUserId: intOrNull(r.StaffUserId),
    staffUserName: text(r.StaffUserName),
    remarks: str(r.Remarks),
  };
}

export async function leases({ status = null, buildingId = null, keyword = null, renewalDue = false } = {}) {
  const rows = await db.query(
    `${LEASE_SELECT}
     WHERE (@Status IS NULL OR lc.Status = @Status)
       AND (@Bld IS NULL OR b.BuildingId = @Bld)
       AND (@Kw IS NULL OR p.PartnerName LIKE @Kw OR lc.ContractNo LIKE @Kw OR b.BuildingName LIKE @Kw)
     ORDER BY b.BuildingCode, r.RoomNo;`,
    { Status: renewalDue ? 'ACTIVE' : status, Bld: buildingId, Kw: keyword ? `%${keyword}%` : null });

  const list = rows.map(shapeLease);
  return renewalDue ? list.filter((l) => l.isRenewalDue) : list;
}

export async function getLease(leaseId) {
  const r = await db.first(`${LEASE_SELECT} WHERE lc.LeaseId = @Id;`, { Id: leaseId });
  return r ? shapeLease(r) : null;
}

export async function saveLease(c, userId = null) {
  if (!c.roomId) throw new BusinessError('部屋を選んでください。');
  if (!c.partnerId) throw new BusinessError('入居者を選んでください。');

  const values = {
    Room: c.roomId, App: c.applicationId ?? null, Partner: c.partnerId,
    CDate: c.contractDate ?? today(), Start: c.startDate ?? today(),
    End: c.endDate ?? addMonths(c.startDate ?? today(), c.contractMonths ?? 24),
    Months: c.contractMonths ?? 24, Rent: c.rent ?? 0, Cf: c.commonFee ?? 0,
    Parking: c.parkingFee ?? 0, Deposit: c.depositAmount ?? 0, KeyMoney: c.keyMoney ?? 0,
    PayDay: c.paymentDay ?? 27, Renewal: c.renewalCount ?? 0, Status: c.status || 'DRAFT',
    User: c.staffUserId ?? null, Remarks: c.remarks ?? null,
  };

  return db.transaction(async (tx) => {
    let leaseId = c.leaseId ?? 0;

    if (!leaseId) {
      const no = c.contractNo || await nextNumber(tx, 'LC', values.CDate);
      leaseId = int(await tx.scalar(
        `INSERT INTO dbo.t_lease_contract
           (ContractNo, RoomId, ApplicationId, PartnerId, ContractDate, StartDate, EndDate,
            ContractMonths, Rent, CommonFee, ParkingFee, DepositAmount, KeyMoney, PaymentDay,
            RenewalCount, Status, StaffUserId, Remarks, CreatedBy)
         VALUES (@No, @Room, @App, @Partner, @CDate, @Start, @End,
                 @Months, @Rent, @Cf, @Parking, @Deposit, @KeyMoney, @PayDay,
                 @Renewal, @Status, @User, @Remarks, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no, By: userId }));
    } else {
      await tx.execute(
        `UPDATE dbo.t_lease_contract
         SET RoomId = @Room, ApplicationId = @App, PartnerId = @Partner, ContractDate = @CDate,
             StartDate = @Start, EndDate = @End, ContractMonths = @Months, Rent = @Rent,
             CommonFee = @Cf, ParkingFee = @Parking, DepositAmount = @Deposit, KeyMoney = @KeyMoney,
             PaymentDay = @PayDay, RenewalCount = @Renewal, Status = @Status,
             StaffUserId = @User, Remarks = @Remarks
         WHERE LeaseId = @Id;`,
        { ...values, Id: leaseId });
    }

    await updateRoomStatus(tx, c.roomId);
    return leaseId;
  });
}

async function updateRoomStatus(tx, roomId) {
  await tx.execute(
    `UPDATE dbo.m_rental_room
     SET Status = CASE
         WHEN EXISTS (SELECT 1 FROM dbo.t_lease_contract lc
                      WHERE lc.RoomId = @Id AND lc.Status = N'ACTIVE') THEN N'OCCUPIED'
         WHEN EXISTS (SELECT 1 FROM dbo.t_lease_contract lc
                      WHERE lc.RoomId = @Id AND lc.Status IN (N'PENDING', N'APPROVED')) THEN N'RESERVED'
         WHEN EXISTS (SELECT 1 FROM dbo.t_rental_application a
                      WHERE a.RoomId = @Id AND a.ScreeningResult = N'PENDING') THEN N'RESERVED'
         ELSE N'VACANT' END
     WHERE RoomId = @Id;`,
    { Id: roomId });
}

export async function submitLease(leaseId, userId) {
  const c = await getLease(leaseId);
  if (!c) throw new BusinessError('賃貸借契約が見つかりません。');
  if (c.status !== 'DRAFT' && c.status !== 'PENDING') {
    throw new BusinessError('作成中の契約だけが申請できます。');
  }

  return db.transaction(async (tx) => {
    const routed = await approval.submit(tx, {
      targetType: 'LEASE', targetId: leaseId, targetNo: c.contractNo,
      title: `${c.buildingName} ${c.roomNo} ${c.partnerName}様 月額 ${c.monthlyTotal.toLocaleString()}円`,
      amount: c.monthlyTotal, segmentCode: SEGMENT, requestedBy: userId,
    });
    await tx.execute('UPDATE dbo.t_lease_contract SET Status = @Status WHERE LeaseId = @Id;',
      { Status: routed ? 'PENDING' : 'ACTIVE', Id: leaseId });
    await updateRoomStatus(tx, c.roomId);
    return { routed };
  });
}

export async function applyLeaseApproval(leaseId, outcome) {
  const status = outcome === approval.OUTCOME.COMPLETED ? 'ACTIVE'
    : outcome === approval.OUTCOME.REJECTED ? 'DRAFT' : 'PENDING';

  await db.transaction(async (tx) => {
    await tx.execute('UPDATE dbo.t_lease_contract SET Status = @Status WHERE LeaseId = @Id;',
      { Status: status, Id: leaseId });
    const roomId = await tx.scalar('SELECT RoomId FROM dbo.t_lease_contract WHERE LeaseId = @Id;',
      { Id: leaseId });
    if (roomId !== null && roomId !== undefined) await updateRoomStatus(tx, int(roomId));
  });
}

/** 契約を更新する。期間を延長し、更新回数を 1 つ増やす。 */
export async function renew(leaseId, months = 24) {
  const c = await getLease(leaseId);
  if (!c) throw new BusinessError('賃貸借契約が見つかりません。');

  await db.execute(
    `UPDATE dbo.t_lease_contract
     SET EndDate = @End, RenewalCount = RenewalCount + 1, ContractMonths = @Months
     WHERE LeaseId = @Id;`,
    { End: addMonths(c.endDate, months), Months: months, Id: leaseId });
}

/**
 * 入居申込から、入居者の取引先登録と賃貸借契約をまとめて作る。
 * 画面では「契約を作成」の 1 操作にあたる。
 */
export async function createLeaseFromApplication(applicationId, options, userId) {
  const app = (await applications()).find((a) => a.applicationId === applicationId);
  if (!app) throw new BusinessError('入居申込が見つかりません。');
  if (app.screeningResult !== 'PASSED') {
    throw new BusinessError('審査を承認した申込だけが契約に進めます。');
  }

  const partnerId = await master.savePartner({
    partnerName: app.applicantName,
    partnerKana: app.applicantKana,
    partnerType: 'CUSTOMER',
    isIndividual: true,
    tel: app.tel,
    email: app.email,
    closingDay: 31,
    paymentMonths: 0,
    paymentDay: options.paymentDay ?? 27,
  });

  const startDate = options.startDate ?? app.desiredMoveIn ?? today();
  const months = options.contractMonths ?? 24;

  return saveLease({
    roomId: app.roomId,
    applicationId,
    partnerId,
    contractDate: options.contractDate ?? today(),
    startDate,
    endDate: addMonths(startDate, months),
    contractMonths: months,
    rent: options.rent ?? 0,
    commonFee: options.commonFee ?? 0,
    parkingFee: options.parkingFee ?? 0,
    depositAmount: options.depositAmount ?? 0,
    keyMoney: options.keyMoney ?? 0,
    paymentDay: options.paymentDay ?? 27,
    status: 'DRAFT',
    staffUserId: userId,
  }, userId);
}

/*================ 月次賃料請求 ================*/

export async function billings({ billingYm = null, buildingId = null } = {}) {
  const rows = await db.query(
    `SELECT lb.*, lc.ContractNo, p.PartnerName, b.BuildingName, r.RoomNo,
            ISNULL(i.InvoiceNo, N'') AS InvoiceNo, ISNULL(i.Status, N'') AS InvoiceStatus
     FROM dbo.t_lease_billing lb
     INNER JOIN dbo.t_lease_contract lc ON lc.LeaseId = lb.LeaseId
     INNER JOIN dbo.m_rental_room r     ON r.RoomId = lc.RoomId
     INNER JOIN dbo.m_rental_building b ON b.BuildingId = r.BuildingId
     INNER JOIN dbo.m_partner p         ON p.PartnerId = lc.PartnerId
     LEFT  JOIN dbo.t_invoice i         ON i.InvoiceId = lb.InvoiceId
     WHERE (@Ym IS NULL OR lb.BillingYm = @Ym)
       AND (@Bld IS NULL OR b.BuildingId = @Bld)
     ORDER BY lb.BillingYm DESC, b.BuildingCode, r.RoomNo;`,
    { Ym: billingYm, Bld: buildingId });

  return rows.map((r) => ({
    billingId: int(r.BillingId),
    leaseId: int(r.LeaseId),
    contractNo: text(r.ContractNo),
    partnerName: text(r.PartnerName),
    buildingName: text(r.BuildingName),
    roomNo: text(r.RoomNo),
    billingYm: text(r.BillingYm),
    billingYmDisplay: ymLabel(text(r.BillingYm)),
    rent: num(r.Rent),
    commonFee: num(r.CommonFee),
    parkingFee: num(r.ParkingFee),
    otherAmount: num(r.OtherAmount),
    totalAmount: num(r.TotalAmount),
    invoiceId: intOrNull(r.InvoiceId),
    invoiceNo: text(r.InvoiceNo),
    invoiceStatus: text(r.InvoiceStatus),
    invoiceStatusName: name('invoiceStatuses', text(r.InvoiceStatus)),
  }));
}

/** 賃料の支払期日。前月の指定日 (翌月分前払いが一般的) とする。 */
export function paymentDueDate(billingYm, paymentDay) {
  const year = Number(String(billingYm).slice(0, 4));
  const month = Number(String(billingYm).slice(4));
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  return dayInMonth(prev.y, prev.m, paymentDay || 27);
}

/**
 * 指定月の賃料を、契約中のすべての部屋について請求する。
 *
 * 住宅としての家賃・共益費は非課税、駐車場使用料は課税として明細を分ける。
 * 既に同じ月の請求がある契約は飛ばすので、何度実行しても二重にならない。
 */
export async function createMonthlyBillings(billingYm, invoiceDate, userId = null) {
  const taxes = await master.taxClasses();
  const taxFree = taxes.find((t) => t.taxClassCode === 'TFREE');
  const tax10 = taxes.find((t) => t.taxClassCode === 'T10');
  const rentItem = await master.itemByCode('RENT-HOME');
  const feeItem = await master.itemByCode('RENT-CF');
  const parkItem = await master.itemByCode('RENT-PARK');

  const list = await leases({ status: 'ACTIVE' });
  let created = 0;

  for (const lease of list) {
    if (await invoices.exists('LEASE', lease.leaseId, billingYm)) continue;

    const lines = [{
      itemId: rentItem?.itemId ?? null, itemName: '賃料', quantity: 1, unitName: '月',
      unitPrice: lease.rent, amount: lease.rent,
      taxClassId: taxFree.taxClassId, accountId: rentItem?.accountId ?? null,
    }];

    if (lease.commonFee > 0) {
      lines.push({
        itemId: feeItem?.itemId ?? null, itemName: '共益費', quantity: 1, unitName: '月',
        unitPrice: lease.commonFee, amount: lease.commonFee,
        taxClassId: taxFree.taxClassId, accountId: feeItem?.accountId ?? null,
      });
    }

    if (lease.parkingFee > 0) {
      lines.push({
        itemId: parkItem?.itemId ?? null, itemName: '駐車場使用料', quantity: 1, unitName: '月',
        unitPrice: lease.parkingFee, amount: lease.parkingFee,
        taxClassId: tax10.taxClassId, accountId: parkItem?.accountId ?? null,
      });
    }

    const invoice = {
      invoiceDate,
      segmentCode: SEGMENT,
      sourceType: 'LEASE',
      sourceId: lease.leaseId,
      partnerId: lease.partnerId,
      billingYm,
      subject: `${lease.buildingName} ${lease.roomNo} ${ymLabel(billingYm)}分 賃料`,
      dueDate: paymentDueDate(billingYm, lease.paymentDay),
      lines,
    };

    const invoiceId = await invoices.create(invoice, { createdBy: userId });

    await db.execute(
      `INSERT INTO dbo.t_lease_billing
         (LeaseId, BillingYm, Rent, CommonFee, ParkingFee, OtherAmount, TotalAmount, InvoiceId)
       VALUES (@Lease, @Ym, @Rent, @Cf, @Parking, 0, @Total, @Inv);`,
      {
        Lease: lease.leaseId, Ym: billingYm, Rent: lease.rent, Cf: lease.commonFee,
        Parking: lease.parkingFee, Total: invoice.totalAmount, Inv: invoiceId,
      });

    created++;
  }

  return created;
}

/*================ 解約・敷金精算 ================*/

export async function terminations(status = null) {
  const rows = await db.query(
    `SELECT t.*, lc.ContractNo, p.PartnerName, b.BuildingName, r.RoomNo
     FROM dbo.t_lease_termination t
     INNER JOIN dbo.t_lease_contract lc ON lc.LeaseId = t.LeaseId
     INNER JOIN dbo.m_rental_room r     ON r.RoomId = lc.RoomId
     INNER JOIN dbo.m_rental_building b ON b.BuildingId = r.BuildingId
     INNER JOIN dbo.m_partner p         ON p.PartnerId = lc.PartnerId
     WHERE (@Status IS NULL OR t.Status = @Status)
     ORDER BY t.MoveOutDate DESC;`,
    { Status: status });

  return rows.map((r) => {
    const refund = num(r.DepositAmount) - num(r.RestorationCost) - num(r.UnpaidAmount);
    return {
      terminationId: int(r.TerminationId),
      leaseId: int(r.LeaseId),
      contractNo: text(r.ContractNo),
      partnerName: text(r.PartnerName),
      buildingName: text(r.BuildingName),
      roomNo: text(r.RoomNo),
      noticeDate: dateOnly(r.NoticeDate),
      moveOutDate: dateOnly(r.MoveOutDate),
      reason: str(r.Reason),
      depositAmount: num(r.DepositAmount),
      restorationCost: num(r.RestorationCost),
      unpaidAmount: num(r.UnpaidAmount),
      refundAmount: num(r.RefundAmount),
      calcRefund: refund,
      isAdditionalCharge: refund < 0,
      settledDate: dateOnly(r.SettledDate),
      status: text(r.Status),
      statusName: name('terminationStatuses', text(r.Status)),
      staffUserId: intOrNull(r.StaffUserId),
      remarks: str(r.Remarks),
    };
  });
}

/** 解約予告を登録する。敷金は契約から引き継ぐ。 */
export async function registerTermination(t) {
  let deposit = Number(t.depositAmount ?? 0);
  if (!deposit) {
    const lease = await getLease(t.leaseId);
    if (lease) deposit = lease.depositAmount;
  }
  const refund = deposit - Number(t.restorationCost ?? 0) - Number(t.unpaidAmount ?? 0);

  const values = {
    Lease: t.leaseId, Notice: t.noticeDate ?? today(), MoveOut: t.moveOutDate ?? today(),
    Reason: t.reason ?? null, Deposit: deposit, Restore: t.restorationCost ?? 0,
    Unpaid: t.unpaidAmount ?? 0, Refund: refund, Settled: t.settledDate ?? null,
    Status: t.status || 'NOTICE', User: t.staffUserId ?? null, Remarks: t.remarks ?? null,
  };

  if (!t.terminationId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.t_lease_termination
         (LeaseId, NoticeDate, MoveOutDate, Reason, DepositAmount, RestorationCost,
          UnpaidAmount, RefundAmount, SettledDate, Status, StaffUserId, Remarks)
       VALUES (@Lease, @Notice, @MoveOut, @Reason, @Deposit, @Restore,
               @Unpaid, @Refund, @Settled, @Status, @User, @Remarks);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.t_lease_termination
     SET NoticeDate = @Notice, MoveOutDate = @MoveOut, Reason = @Reason, DepositAmount = @Deposit,
         RestorationCost = @Restore, UnpaidAmount = @Unpaid, RefundAmount = @Refund,
         SettledDate = @Settled, Status = @Status, StaffUserId = @User, Remarks = @Remarks
     WHERE TerminationId = @Id;`,
    { ...values, Id: t.terminationId });
  return t.terminationId;
}

/**
 * 退去の確定。契約を解約済にし、部屋を原状回復中にする。
 * 原状回復が終わったら部屋の状態を手で空室に戻す運用を想定している。
 */
export async function completeMoveOut(terminationId) {
  await db.transaction(async (tx) => {
    const leaseId = int(await tx.scalar(
      'SELECT LeaseId FROM dbo.t_lease_termination WHERE TerminationId = @Id;', { Id: terminationId }));

    await tx.execute("UPDATE dbo.t_lease_termination SET Status = N'MOVEOUT' WHERE TerminationId = @Id;",
      { Id: terminationId });
    await tx.execute("UPDATE dbo.t_lease_contract SET Status = N'TERMINATED' WHERE LeaseId = @Id;",
      { Id: leaseId });
    await tx.execute(
      `UPDATE r SET Status = N'REPAIR'
       FROM dbo.m_rental_room r
       INNER JOIN dbo.t_lease_contract lc ON lc.RoomId = r.RoomId
       WHERE lc.LeaseId = @Id;`,
      { Id: leaseId });
  });
}

/** 敷金精算の確定。 */
export async function settleDeposit(terminationId, settledDate) {
  await db.execute(
    `UPDATE dbo.t_lease_termination
     SET Status = N'SETTLED', SettledDate = @Date,
         RefundAmount = DepositAmount - RestorationCost - UnpaidAmount
     WHERE TerminationId = @Id;`,
    { Date: settledDate, Id: terminationId });
}
