/**
 * ① 戸建住宅販売事業のうち、物件と販売活動まわり。
 * 用地仕入 → 分譲地 → 区画 → 見込客・商談、という前半の流れを扱う。
 */

import { db } from '../db/index.js';
import { dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { name } from '../lib/codes.js';
import { nextNumber } from './numbering.js';

/*================ 分譲地 ================*/

export async function subdivisions(status = null) {
  const rows = await db.query(
    `SELECT s.*,
            ISNULL(l.LotCount, 0)       AS LotCount,
            ISNULL(l.SoldCount, 0)      AS SoldCount,
            ISNULL(l.TotalListPrice, 0) AS TotalListPrice
     FROM dbo.m_subdivision s
     OUTER APPLY (
       SELECT COUNT(*) AS LotCount,
              SUM(CASE WHEN x.Status IN (N'CONTRACTED', N'BUILDING', N'DELIVERED') THEN 1 ELSE 0 END) AS SoldCount,
              SUM(x.ListPrice) AS TotalListPrice
       FROM dbo.t_house_lot x WHERE x.SubdivisionId = s.SubdivisionId
     ) l
     WHERE (@Status IS NULL OR s.Status = @Status)
     ORDER BY s.SubdivisionCode;`,
    { Status: status });

  return rows.map((r) => ({
    subdivisionId: int(r.SubdivisionId),
    subdivisionCode: text(r.SubdivisionCode),
    subdivisionName: text(r.SubdivisionName),
    prefecture: str(r.Prefecture),
    address: str(r.Address),
    totalLots: int(r.TotalLots),
    salesStartDate: dateOnly(r.SalesStartDate),
    status: text(r.Status),
    statusName: name('subdivisionStatuses', text(r.Status)),
    departmentId: intOrNull(r.DepartmentId),
    remarks: str(r.Remarks),
    lotCount: int(r.LotCount),
    soldCount: int(r.SoldCount),
    totalListPrice: num(r.TotalListPrice),
  }));
}

export async function saveSubdivision(s) {
  if (!s.subdivisionCode || !s.subdivisionName) {
    throw new BusinessError('コードと分譲地名は必須です。');
  }

  const values = {
    Code: s.subdivisionCode, Name: s.subdivisionName, Pref: s.prefecture ?? null,
    Addr: s.address ?? null, Lots: s.totalLots ?? 0, Start: s.salesStartDate ?? null,
    Status: s.status || 'PLAN', Dept: s.departmentId ?? null, Remarks: s.remarks ?? null,
  };

  if (!s.subdivisionId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.m_subdivision
         (SubdivisionCode, SubdivisionName, Prefecture, Address, TotalLots, SalesStartDate,
          Status, DepartmentId, Remarks)
       VALUES (@Code, @Name, @Pref, @Addr, @Lots, @Start, @Status, @Dept, @Remarks);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.m_subdivision
     SET SubdivisionCode = @Code, SubdivisionName = @Name, Prefecture = @Pref, Address = @Addr,
         TotalLots = @Lots, SalesStartDate = @Start, Status = @Status,
         DepartmentId = @Dept, Remarks = @Remarks
     WHERE SubdivisionId = @Id;`,
    { ...values, Id: s.subdivisionId });
  return s.subdivisionId;
}

/*================ 用地仕入 ================*/

const LAND_SELECT = `
SELECT l.*, ISNULL(s.SubdivisionName, N'') AS SubdivisionName, ISNULL(p.PartnerName, N'') AS SellerName
FROM dbo.t_land_acquisition l
LEFT JOIN dbo.m_subdivision s ON s.SubdivisionId = l.SubdivisionId
LEFT JOIN dbo.m_partner p     ON p.PartnerId     = l.SellerPartnerId`;

function shapeLand(r) {
  const area = num(r.LandArea);
  const total = num(r.TotalCost);
  return {
    landId: int(r.LandId),
    landNo: text(r.LandNo),
    subdivisionId: intOrNull(r.SubdivisionId),
    subdivisionName: text(r.SubdivisionName),
    landName: text(r.LandName),
    address: str(r.Address),
    landArea: area,
    sellerPartnerId: intOrNull(r.SellerPartnerId),
    sellerName: text(r.SellerName),
    contractDate: dateOnly(r.ContractDate),
    settlementDate: dateOnly(r.SettlementDate),
    landPrice: num(r.LandPrice),
    brokerFee: num(r.BrokerFee),
    otherCost: num(r.OtherCost),
    totalCost: total,
    // 坪単価 (1 坪 = 3.305785 m2)
    pricePerTsubo: area <= 0 ? 0 : Math.round(total / (area / 3.305785)),
    status: text(r.Status),
    statusName: name('landStatuses', text(r.Status)),
    remarks: str(r.Remarks),
  };
}

export async function lands(status = null) {
  const rows = await db.query(
    `${LAND_SELECT} WHERE (@Status IS NULL OR l.Status = @Status) ORDER BY l.LandNo DESC;`,
    { Status: status });
  return rows.map(shapeLand);
}

export async function getLand(landId) {
  const r = await db.first(`${LAND_SELECT} WHERE l.LandId = @Id;`, { Id: landId });
  return r ? shapeLand(r) : null;
}

export async function saveLand(l, userId = null) {
  if (!l.landName) throw new BusinessError('用地名は必須です。');

  const values = {
    Sub: l.subdivisionId ?? null, Name: l.landName, Addr: l.address ?? null,
    Area: l.landArea ?? 0, Seller: l.sellerPartnerId ?? null,
    CDate: l.contractDate ?? null, SDate: l.settlementDate ?? null,
    Price: l.landPrice ?? 0, Broker: l.brokerFee ?? 0, Other: l.otherCost ?? 0,
    Status: l.status || 'PLAN', Remarks: l.remarks ?? null,
  };

  if (!l.landId) {
    return db.transaction(async (tx) => {
      const no = l.landNo || await nextNumber(tx, 'LND', l.contractDate);
      return int(await tx.scalar(
        `INSERT INTO dbo.t_land_acquisition
           (LandNo, SubdivisionId, LandName, Address, LandArea, SellerPartnerId,
            ContractDate, SettlementDate, LandPrice, BrokerFee, OtherCost, Status, Remarks, CreatedBy)
         VALUES (@No, @Sub, @Name, @Addr, @Area, @Seller,
                 @CDate, @SDate, @Price, @Broker, @Other, @Status, @Remarks, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no, By: userId }));
    });
  }

  await db.execute(
    `UPDATE dbo.t_land_acquisition
     SET SubdivisionId = @Sub, LandName = @Name, Address = @Addr, LandArea = @Area,
         SellerPartnerId = @Seller, ContractDate = @CDate, SettlementDate = @SDate,
         LandPrice = @Price, BrokerFee = @Broker, OtherCost = @Other, Status = @Status, Remarks = @Remarks
     WHERE LandId = @Id;`,
    { ...values, Id: l.landId });
  return l.landId;
}

/**
 * 用地の取得原価を、その用地に属する区画へ土地面積で按分する。
 * 端数は最後の区画に寄せ、合計が取得原価と一致するようにする。
 */
export async function allocateLandCost(landId) {
  const land = await getLand(landId);
  if (!land) throw new BusinessError('用地が見つかりません。');

  return db.transaction(async (tx) => {
    const lots = await tx.query(
      'SELECT LotId, LandArea FROM dbo.t_house_lot WHERE LandId = @Id ORDER BY LotId;', { Id: landId });
    if (lots.length === 0) return 0;

    const totalArea = lots.reduce((s, r) => s + num(r.LandArea), 0);
    if (totalArea <= 0) return 0;

    let remaining = land.totalCost;
    for (let i = 0; i < lots.length; i++) {
      const cost = i === lots.length - 1
        ? remaining
        : Math.round((land.totalCost * num(lots[i].LandArea)) / totalArea);
      remaining -= cost;

      await tx.execute('UPDATE dbo.t_house_lot SET LandCost = @Cost WHERE LotId = @Id;',
        { Cost: cost, Id: int(lots[i].LotId) });
    }
    return lots.length;
  });
}

/*================ 区画 (住宅物件) ================*/

const LOT_SELECT = `
SELECT l.*, ISNULL(s.SubdivisionName, N'') AS SubdivisionName,
       ISNULL(i.ItemName, N'') AS PlanName, ISNULL(u.UserName, N'') AS SalesUserName
FROM dbo.t_house_lot l
LEFT JOIN dbo.m_subdivision s ON s.SubdivisionId = l.SubdivisionId
LEFT JOIN dbo.m_item i        ON i.ItemId        = l.PlanItemId
LEFT JOIN dbo.m_user u        ON u.UserId        = l.SalesUserId`;

function shapeLot(r) {
  return {
    lotId: int(r.LotId),
    lotNo: text(r.LotNo),
    subdivisionId: intOrNull(r.SubdivisionId),
    subdivisionName: text(r.SubdivisionName),
    landId: intOrNull(r.LandId),
    lotName: text(r.LotName),
    saleType: text(r.SaleType),
    saleTypeName: name('saleTypes', text(r.SaleType)),
    address: str(r.Address),
    landArea: num(r.LandArea),
    buildingArea: num(r.BuildingArea),
    floorPlan: str(r.FloorPlan),
    planItemId: intOrNull(r.PlanItemId),
    planName: text(r.PlanName),
    listPrice: num(r.ListPrice),
    landCost: num(r.LandCost),
    buildingBudget: num(r.BuildingBudget),
    status: text(r.Status),
    statusName: name('lotStatuses', text(r.Status)),
    salesUserId: intOrNull(r.SalesUserId),
    salesUserName: text(r.SalesUserName),
    completionDate: dateOnly(r.CompletionDate),
    remarks: str(r.Remarks),
  };
}

export async function lots({ subdivisionId = null, status = null, saleType = null, keyword = null } = {}) {
  const rows = await db.query(
    `${LOT_SELECT}
     WHERE (@Sub IS NULL OR l.SubdivisionId = @Sub)
       AND (@Status IS NULL OR l.Status = @Status)
       AND (@SaleType IS NULL OR l.SaleType = @SaleType)
       AND (@Kw IS NULL OR l.LotName LIKE @Kw OR l.LotNo LIKE @Kw OR l.Address LIKE @Kw)
     ORDER BY l.LotNo;`,
    { Sub: subdivisionId, Status: status, SaleType: saleType, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shapeLot);
}

export async function getLot(lotId) {
  const r = await db.first(`${LOT_SELECT} WHERE l.LotId = @Id;`, { Id: lotId });
  return r ? shapeLot(r) : null;
}

export async function saveLot(l) {
  if (!l.lotName) throw new BusinessError('区画名は必須です。');

  const values = {
    Sub: l.subdivisionId ?? null, Land: l.landId ?? null, Name: l.lotName,
    SaleType: l.saleType || 'BUILT', Addr: l.address ?? null,
    LArea: l.landArea ?? 0, BArea: l.buildingArea ?? 0, Plan: l.floorPlan ?? null,
    Item: l.planItemId ?? null, Price: l.listPrice ?? 0, LCost: l.landCost ?? 0,
    Budget: l.buildingBudget ?? 0, Status: l.status || 'PLAN', User: l.salesUserId ?? null,
    Comp: l.completionDate ?? null, Remarks: l.remarks ?? null,
  };

  if (!l.lotId) {
    return db.transaction(async (tx) => {
      const no = l.lotNo || await nextNumber(tx, 'LOT');
      return int(await tx.scalar(
        `INSERT INTO dbo.t_house_lot
           (LotNo, SubdivisionId, LandId, LotName, SaleType, Address, LandArea, BuildingArea,
            FloorPlan, PlanItemId, ListPrice, LandCost, BuildingBudget, Status, SalesUserId,
            CompletionDate, Remarks)
         VALUES (@No, @Sub, @Land, @Name, @SaleType, @Addr, @LArea, @BArea,
                 @Plan, @Item, @Price, @LCost, @Budget, @Status, @User, @Comp, @Remarks);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no }));
    });
  }

  await db.execute(
    `UPDATE dbo.t_house_lot
     SET SubdivisionId = @Sub, LandId = @Land, LotName = @Name, SaleType = @SaleType,
         Address = @Addr, LandArea = @LArea, BuildingArea = @BArea, FloorPlan = @Plan,
         PlanItemId = @Item, ListPrice = @Price, LandCost = @LCost, BuildingBudget = @Budget,
         Status = @Status, SalesUserId = @User, CompletionDate = @Comp, Remarks = @Remarks
     WHERE LotId = @Id;`,
    { ...values, Id: l.lotId });
  return l.lotId;
}

/** 区画別の採算 (売上 - 土地原価 - 実際原価)。 */
export async function lotProfits(subdivisionId = null) {
  const rows = await db.query(
    `SELECT v.*
     FROM dbo.v_lot_profit v
     LEFT JOIN dbo.t_house_lot l ON l.LotId = v.LotId
     WHERE (@Sub IS NULL OR l.SubdivisionId = @Sub)
     ORDER BY v.LotNo;`,
    { Sub: subdivisionId });

  return rows.map((r) => {
    const contract = num(r.ContractAmount);
    const profit = num(r.GrossProfit);
    return {
      lotId: int(r.LotId),
      lotNo: text(r.LotNo),
      lotName: text(r.LotName),
      status: text(r.Status),
      statusName: name('lotStatuses', text(r.Status)),
      subdivisionName: text(r.SubdivisionName),
      listPrice: num(r.ListPrice),
      contractId: intOrNull(r.ContractId),
      contractNo: text(r.ContractNo),
      contractAmount: contract,
      landCost: num(r.LandCost),
      actualCost: num(r.ActualCost),
      totalCost: num(r.TotalCost),
      grossProfit: profit,
      profitRate: contract <= 0 ? 0 : Math.round((profit / contract) * 1000) / 10,
    };
  });
}

/*================ 見込客・商談 ================*/

function shapeLead(r) {
  return {
    leadId: int(r.LeadId),
    leadNo: text(r.LeadNo),
    leadName: text(r.LeadName),
    leadKana: str(r.LeadKana),
    tel: str(r.Tel),
    email: str(r.Email),
    address: str(r.Address),
    sourceType: text(r.SourceType),
    sourceTypeName: name('leadSources', text(r.SourceType)),
    inquiryDate: dateOnly(r.InquiryDate),
    desiredArea: str(r.DesiredArea),
    budgetAmount: num(r.BudgetAmount),
    familySize: int(r.FamilySize),
    rank: text(r.Rank),
    status: text(r.Status),
    statusName: name('leadStatuses', text(r.Status)),
    salesUserId: intOrNull(r.SalesUserId),
    salesUserName: text(r.SalesUserName),
    partnerId: intOrNull(r.PartnerId),
    lostReason: str(r.LostReason),
    remarks: str(r.Remarks),
    visitCount: int(r.VisitCount),
    lastVisitDate: dateOnly(r.LastVisitDate),
  };
}

export async function leads({ status = null, salesUserId = null, keyword = null } = {}) {
  const rows = await db.query(
    `SELECT l.*, ISNULL(u.UserName, N'') AS SalesUserName,
            ISNULL(v.VisitCount, 0) AS VisitCount, v.LastVisitDate
     FROM dbo.t_lead l
     LEFT JOIN dbo.m_user u ON u.UserId = l.SalesUserId
     OUTER APPLY (
       SELECT COUNT(*) AS VisitCount, MAX(x.VisitDate) AS LastVisitDate
       FROM dbo.t_visit_log x WHERE x.LeadId = l.LeadId
     ) v
     WHERE (@Status IS NULL OR l.Status = @Status)
       AND (@User IS NULL OR l.SalesUserId = @User)
       AND (@Kw IS NULL OR l.LeadName LIKE @Kw OR l.LeadKana LIKE @Kw OR l.Tel LIKE @Kw)
     ORDER BY l.InquiryDate DESC;`,
    { Status: status, User: salesUserId, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shapeLead);
}

export async function saveLead(l) {
  if (!l.leadName) throw new BusinessError('氏名は必須です。');

  const values = {
    Name: l.leadName, Kana: l.leadKana ?? null, Tel: l.tel ?? null, Mail: l.email ?? null,
    Addr: l.address ?? null, Src: l.sourceType || 'WEB', Date: l.inquiryDate,
    Area: l.desiredArea ?? null, Budget: l.budgetAmount ?? 0, Family: l.familySize ?? 0,
    Rank: l.rank || 'C', Status: l.status || 'OPEN', User: l.salesUserId ?? null,
    Partner: l.partnerId ?? null, Lost: l.lostReason ?? null, Remarks: l.remarks ?? null,
  };

  if (!l.leadId) {
    return db.transaction(async (tx) => {
      const no = l.leadNo || await nextNumber(tx, 'LD', l.inquiryDate);
      return int(await tx.scalar(
        `INSERT INTO dbo.t_lead
           (LeadNo, LeadName, LeadKana, Tel, Email, Address, SourceType, InquiryDate,
            DesiredArea, BudgetAmount, FamilySize, Rank, Status, SalesUserId, PartnerId,
            LostReason, Remarks)
         VALUES (@No, @Name, @Kana, @Tel, @Mail, @Addr, @Src, @Date,
                 @Area, @Budget, @Family, @Rank, @Status, @User, @Partner, @Lost, @Remarks);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no }));
    });
  }

  await db.execute(
    `UPDATE dbo.t_lead
     SET LeadName = @Name, LeadKana = @Kana, Tel = @Tel, Email = @Mail, Address = @Addr,
         SourceType = @Src, InquiryDate = @Date, DesiredArea = @Area, BudgetAmount = @Budget,
         FamilySize = @Family, Rank = @Rank, Status = @Status, SalesUserId = @User,
         PartnerId = @Partner, LostReason = @Lost, Remarks = @Remarks
     WHERE LeadId = @Id;`,
    { ...values, Id: l.leadId });
  return l.leadId;
}

export async function visits({ leadId = null, from = null, to = null } = {}) {
  const rows = await db.query(
    `SELECT v.*, ISNULL(l.LeadName, N'') AS LeadName, ISNULL(lot.LotName, N'') AS LotName,
            ISNULL(u.UserName, N'') AS StaffUserName
     FROM dbo.t_visit_log v
     INNER JOIN dbo.t_lead l        ON l.LeadId = v.LeadId
     LEFT  JOIN dbo.t_house_lot lot ON lot.LotId = v.LotId
     LEFT  JOIN dbo.m_user u        ON u.UserId = v.StaffUserId
     WHERE (@Lead IS NULL OR v.LeadId = @Lead)
       AND (@From IS NULL OR v.VisitDate >= @From)
       AND (@To   IS NULL OR v.VisitDate <= @To)
     ORDER BY v.VisitDate DESC, v.VisitId DESC;`,
    { Lead: leadId, From: from, To: to });

  return rows.map((r) => ({
    visitId: int(r.VisitId),
    leadId: int(r.LeadId),
    leadName: text(r.LeadName),
    visitDate: dateOnly(r.VisitDate),
    visitType: text(r.VisitType),
    visitTypeName: name('visitTypes', text(r.VisitType)),
    lotId: intOrNull(r.LotId),
    lotName: text(r.LotName),
    staffUserId: intOrNull(r.StaffUserId),
    staffUserName: text(r.StaffUserName),
    content: text(r.Content),
    nextAction: str(r.NextAction),
    nextActionDate: dateOnly(r.NextActionDate),
  }));
}

export async function saveVisit(v) {
  if (!v.leadId) throw new BusinessError('見込客が指定されていません。');
  if (!v.content) throw new BusinessError('商談の内容を入力してください。');

  const values = {
    Lead: v.leadId, Date: v.visitDate, Type: v.visitType || 'SHOWROOM',
    Lot: v.lotId ?? null, User: v.staffUserId ?? null, Content: v.content,
    Next: v.nextAction ?? null, NextDate: v.nextActionDate ?? null,
  };

  if (!v.visitId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.t_visit_log
         (LeadId, VisitDate, VisitType, LotId, StaffUserId, Content, NextAction, NextActionDate)
       VALUES (@Lead, @Date, @Type, @Lot, @User, @Content, @Next, @NextDate);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.t_visit_log
     SET LeadId = @Lead, VisitDate = @Date, VisitType = @Type, LotId = @Lot, StaffUserId = @User,
         Content = @Content, NextAction = @Next, NextActionDate = @NextDate
     WHERE VisitId = @Id;`,
    { ...values, Id: v.visitId });
  return v.visitId;
}

/** 反響元ごとの成約率。販促費の配分を見直すときの材料になる。 */
export async function leadConversion() {
  const rows = await db.query(
    `SELECT SourceType,
            COUNT(*) AS Total,
            SUM(CASE WHEN Status = N'CONTRACTED' THEN 1 ELSE 0 END) AS Contracted
     FROM dbo.t_lead
     GROUP BY SourceType
     ORDER BY COUNT(*) DESC;`);

  return rows.map((r) => {
    const total = int(r.Total);
    const contracted = int(r.Contracted);
    return {
      sourceType: text(r.SourceType),
      sourceTypeName: name('leadSources', text(r.SourceType)),
      total,
      contracted,
      rate: total === 0 ? 0 : Math.round((contracted / total) * 1000) / 10,
    };
  });
}
