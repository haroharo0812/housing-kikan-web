/**
 * ② 大型モール開発事業。
 *
 * 開発プロジェクト (用地取得〜開業) の投資管理と、開業後のテナント運営
 * (リーシング・歩合賃料) を扱う。施工そのものは construction.js と同じ仕組みを使い、
 * DevProjectId で紐づける。
 */

import { db } from '../db/index.js';
import { dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { name, STANDARD_PHASES } from '../lib/codes.js';
import { addMonths, endOfNextMonth, today, ymLabel } from '../lib/dates.js';
import * as approval from './approval.js';
import * as invoices from './invoices.js';
import * as master from './master.js';
import { nextNumber } from './numbering.js';

export const SEGMENT = '02';

/*================ 開発プロジェクト ================*/

function shapeProject(r) {
  const investment = num(r.TotalInvestment);
  const cost = num(r.ActualCost);
  const noi = num(r.TargetNoi);
  return {
    devProjectId: int(r.DevProjectId),
    projectNo: text(r.ProjectNo),
    projectName: text(r.ProjectName),
    prefecture: str(r.Prefecture),
    address: str(r.Address),
    siteArea: num(r.SiteArea),
    totalFloorArea: num(r.TotalFloorArea),
    leasableArea: num(r.LeasableArea),
    plannedOpenDate: dateOnly(r.PlannedOpenDate),
    actualOpenDate: dateOnly(r.ActualOpenDate),
    totalInvestment: investment,
    actualCost: cost,
    // 投資額に対する原価の消化率 (%)
    costRate: investment <= 0 ? 0 : Math.round((cost / investment) * 1000) / 10,
    targetNoi: noi,
    // 目標 NOI に対する投資利回り (%)。開発段階の採算判断に使う
    targetYield: investment <= 0 ? 0 : Math.round((noi / investment) * 10000) / 100,
    status: text(r.Status),
    statusName: name('devStatuses', text(r.Status)),
    managerUserId: intOrNull(r.ManagerUserId),
    managerUserName: text(r.ManagerUserName),
    departmentId: intOrNull(r.DepartmentId),
    remarks: str(r.Remarks),
  };
}

export async function projects(status = null) {
  const rows = await db.query(
    `SELECT d.*, ISNULL(u.UserName, N'') AS ManagerUserName
     FROM dbo.t_dev_project d
     LEFT JOIN dbo.m_user u ON u.UserId = d.ManagerUserId
     WHERE (@Status IS NULL OR d.Status = @Status)
     ORDER BY d.ProjectNo;`,
    { Status: status });
  return rows.map(shapeProject);
}

export async function getProject(projectId) {
  const r = await db.first(
    `SELECT d.*, ISNULL(u.UserName, N'') AS ManagerUserName
     FROM dbo.t_dev_project d
     LEFT JOIN dbo.m_user u ON u.UserId = d.ManagerUserId
     WHERE d.DevProjectId = @Id;`,
    { Id: projectId });
  if (!r) return null;

  const project = shapeProject(r);
  project.phases = await phases(projectId);
  project.fundings = await fundings(projectId);
  return project;
}

export async function saveProject(p, userId = null) {
  if (!p.projectName) throw new BusinessError('プロジェクト名は必須です。');

  const values = {
    Name: p.projectName, Pref: p.prefecture ?? null, Addr: p.address ?? null,
    Site: p.siteArea ?? 0, Gfa: p.totalFloorArea ?? 0, Gla: p.leasableArea ?? 0,
    PlannedOpen: p.plannedOpenDate ?? null, ActualOpen: p.actualOpenDate ?? null,
    Investment: p.totalInvestment ?? 0, Cost: p.actualCost ?? 0, Noi: p.targetNoi ?? 0,
    Status: p.status || 'PLAN', Manager: p.managerUserId ?? null, Dept: p.departmentId ?? null,
    Remarks: p.remarks ?? null,
  };

  if (!p.devProjectId) {
    return db.transaction(async (tx) => {
      const no = p.projectNo || await nextNumber(tx, 'DEV');
      return int(await tx.scalar(
        `INSERT INTO dbo.t_dev_project
           (ProjectNo, ProjectName, Prefecture, Address, SiteArea, TotalFloorArea, LeasableArea,
            PlannedOpenDate, ActualOpenDate, TotalInvestment, ActualCost, TargetNoi, Status,
            ManagerUserId, DepartmentId, Remarks, CreatedBy)
         VALUES (@No, @Name, @Pref, @Addr, @Site, @Gfa, @Gla,
                 @PlannedOpen, @ActualOpen, @Investment, @Cost, @Noi, @Status,
                 @Manager, @Dept, @Remarks, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no, By: userId }));
    });
  }

  await db.execute(
    `UPDATE dbo.t_dev_project
     SET ProjectName = @Name, Prefecture = @Pref, Address = @Addr, SiteArea = @Site,
         TotalFloorArea = @Gfa, LeasableArea = @Gla, PlannedOpenDate = @PlannedOpen,
         ActualOpenDate = @ActualOpen, TotalInvestment = @Investment, ActualCost = @Cost,
         TargetNoi = @Noi, Status = @Status, ManagerUserId = @Manager, DepartmentId = @Dept,
         Remarks = @Remarks
     WHERE DevProjectId = @Id;`,
    { ...values, Id: p.devProjectId });
  return p.devProjectId;
}

/**
 * 投資決裁を申請する。
 * 金額が大きいため、承認ルートは事業部長 → 取締役会決議の 2 段階を想定している。
 */
export async function submitProject(projectId, userId) {
  const p = await getProject(projectId);
  if (!p) throw new BusinessError('プロジェクトが見つかりません。');
  if (p.status !== 'PLAN' && p.status !== 'PENDING') {
    throw new BusinessError('構想中のプロジェクトだけが申請できます。');
  }

  return db.transaction(async (tx) => {
    const routed = await approval.submit(tx, {
      targetType: 'DEVELOP', targetId: projectId, targetNo: p.projectNo,
      title: `${p.projectName} 投資額 ${p.totalInvestment.toLocaleString()}円 (目標NOI利回り ${p.targetYield.toFixed(2)}%)`,
      amount: p.totalInvestment, segmentCode: SEGMENT, requestedBy: userId,
    });
    await tx.execute('UPDATE dbo.t_dev_project SET Status = @Status WHERE DevProjectId = @Id;',
      { Status: routed ? 'PENDING' : 'APPROVED', Id: projectId });
    return { routed };
  });
}

export async function applyProjectApproval(projectId, outcome) {
  const status = outcome === approval.OUTCOME.COMPLETED ? 'APPROVED'
    : outcome === approval.OUTCOME.REJECTED ? 'PLAN' : 'PENDING';
  await db.execute('UPDATE dbo.t_dev_project SET Status = @Status WHERE DevProjectId = @Id;',
    { Status: status, Id: projectId });
}

/** 投資消化とテナント賃料の対比 (v_dev_project_cost)。 */
export async function projectCosts() {
  const rows = await db.query('SELECT * FROM dbo.v_dev_project_cost ORDER BY ProjectNo;');
  return rows.map((r) => ({
    devProjectId: int(r.DevProjectId),
    projectNo: text(r.ProjectNo),
    projectName: text(r.ProjectName),
    status: text(r.Status),
    statusName: name('devStatuses', text(r.Status)),
    totalInvestment: num(r.TotalInvestment),
    actualCost: num(r.ActualCost),
    remainingBudget: num(r.RemainingBudget),
    costRate: num(r.CostRate),
    fundingAmount: num(r.FundingAmount),
    tenantCount: int(r.TenantCount),
    monthlyRent: num(r.MonthlyRent),
    annualRent: num(r.MonthlyRent) * 12,
    targetNoi: num(r.TargetNoi),
  }));
}

/*================ フェーズ ================*/

export async function phases(projectId) {
  const rows = await db.query(
    'SELECT * FROM dbo.t_dev_phase WHERE DevProjectId = @Id ORDER BY StepNo;', { Id: projectId });

  return rows.map((r) => ({
    phaseId: int(r.PhaseId),
    devProjectId: int(r.DevProjectId),
    stepNo: int(r.StepNo),
    phaseName: text(r.PhaseName),
    plannedStart: dateOnly(r.PlannedStart),
    plannedEnd: dateOnly(r.PlannedEnd),
    actualStart: dateOnly(r.ActualStart),
    actualEnd: dateOnly(r.ActualEnd),
    budgetAmount: num(r.BudgetAmount),
    actualAmount: num(r.ActualAmount),
    variance: num(r.BudgetAmount) - num(r.ActualAmount),
    progressRate: num(r.ProgressRate),
    status: text(r.Status),
    statusName: name('phaseStatuses', text(r.Status)),
    note: str(r.Note),
  }));
}

/** 標準フェーズを作る。既にフェーズがある場合は何もしない。 */
export async function createStandardPhases(projectId) {
  const p = await getProject(projectId);
  if (!p) throw new BusinessError('プロジェクトが見つかりません。');
  if (p.phases.length > 0) return 0;

  const openDate = p.plannedOpenDate ?? addMonths(today(), 24);

  return db.transaction(async (tx) => {
    for (const phase of STANDARD_PHASES) {
      await tx.execute(
        `INSERT INTO dbo.t_dev_phase
           (DevProjectId, StepNo, PhaseName, PlannedStart, PlannedEnd, BudgetAmount, Status)
         VALUES (@Pid, @Step, @Name, @Start, @End, @Budget, N'PLAN');`,
        {
          Pid: projectId, Step: phase.stepNo, Name: phase.phaseName,
          Start: addMonths(openDate, phase.startOffset),
          End: addMonths(openDate, phase.endOffset),
          Budget: Math.round(p.totalInvestment * phase.ratio),
        });
    }
    return STANDARD_PHASES.length;
  });
}

export async function savePhase(phase) {
  await db.execute(
    `UPDATE dbo.t_dev_phase
     SET PhaseName = @Name, PlannedStart = @PStart, PlannedEnd = @PEnd, ActualStart = @AStart,
         ActualEnd = @AEnd, BudgetAmount = @Budget, ActualAmount = @Actual, ProgressRate = @Rate,
         Status = @Status, Note = @Note
     WHERE PhaseId = @Id;`,
    {
      Name: phase.phaseName, PStart: phase.plannedStart ?? null, PEnd: phase.plannedEnd ?? null,
      AStart: phase.actualStart ?? null, AEnd: phase.actualEnd ?? null,
      Budget: phase.budgetAmount ?? 0, Actual: phase.actualAmount ?? 0,
      Rate: phase.progressRate ?? 0, Status: phase.status || 'PLAN',
      Note: phase.note ?? null, Id: phase.phaseId,
    });
}

/*================ 資金調達 ================*/

/** 元利均等の概算月次返済額。金利 0 なら元金の均等割り。 */
export function monthlyRepayment(amount, interestRate, repayMonths) {
  const n = Number(repayMonths ?? 0);
  const p = Number(amount ?? 0);
  const rate = Number(interestRate ?? 0);
  if (n <= 0) return 0;
  if (rate <= 0) return Math.round(p / n);

  const r = rate / 12;
  return Math.round((p * r * (1 + r) ** n) / ((1 + r) ** n - 1));
}

export async function fundings(projectId = null) {
  const rows = await db.query(
    `SELECT f.*, d.ProjectName, ISNULL(p.PartnerName, N'') AS PartnerName
     FROM dbo.t_dev_funding f
     INNER JOIN dbo.t_dev_project d ON d.DevProjectId = f.DevProjectId
     LEFT  JOIN dbo.m_partner p     ON p.PartnerId = f.PartnerId
     WHERE (@Pid IS NULL OR f.DevProjectId = @Pid)
     ORDER BY f.DevProjectId, f.FundingId;`,
    { Pid: projectId });

  return rows.map((r) => ({
    fundingId: int(r.FundingId),
    devProjectId: int(r.DevProjectId),
    projectName: text(r.ProjectName),
    fundingType: text(r.FundingType),
    fundingTypeName: name('fundingTypes', text(r.FundingType)),
    partnerId: intOrNull(r.PartnerId),
    partnerName: text(r.PartnerName),
    amount: num(r.Amount),
    interestRate: num(r.InterestRate),
    executeDate: dateOnly(r.ExecuteDate),
    repayStartDate: dateOnly(r.RepayStartDate),
    repayMonths: int(r.RepayMonths),
    monthlyRepayment: monthlyRepayment(num(r.Amount), num(r.InterestRate), int(r.RepayMonths)),
    status: text(r.Status),
    statusName: name('fundingStatuses', text(r.Status)),
    note: str(r.Note),
  }));
}

export async function saveFunding(f) {
  if (!f.devProjectId) throw new BusinessError('プロジェクトを選んでください。');

  const values = {
    Pid: f.devProjectId, Type: f.fundingType || 'LOAN', Partner: f.partnerId ?? null,
    Amount: f.amount ?? 0, Rate: f.interestRate ?? 0, Exec: f.executeDate ?? null,
    RepayStart: f.repayStartDate ?? null, Months: f.repayMonths ?? 0,
    Status: f.status || 'PLAN', Note: f.note ?? null,
  };

  if (!f.fundingId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.t_dev_funding
         (DevProjectId, FundingType, PartnerId, Amount, InterestRate, ExecuteDate,
          RepayStartDate, RepayMonths, Status, Note)
       VALUES (@Pid, @Type, @Partner, @Amount, @Rate, @Exec, @RepayStart, @Months, @Status, @Note);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.t_dev_funding
     SET FundingType = @Type, PartnerId = @Partner, Amount = @Amount, InterestRate = @Rate,
         ExecuteDate = @Exec, RepayStartDate = @RepayStart, RepayMonths = @Months,
         Status = @Status, Note = @Note
     WHERE FundingId = @Id;`,
    { ...values, Id: f.fundingId });
  return f.fundingId;
}

/*================ モール・区画 ================*/

export async function malls() {
  const rows = await db.query(
    `SELECT m.*, ISNULL(d.ProjectName, N'') AS ProjectName, ISNULL(u.UserName, N'') AS ManagerUserName,
            ISNULL(x.UnitCount, 0) AS UnitCount, ISNULL(x.OccupiedCount, 0) AS OccupiedCount,
            ISNULL(x.MonthlyRent, 0) AS MonthlyRent
     FROM dbo.m_mall m
     LEFT JOIN dbo.t_dev_project d ON d.DevProjectId = m.DevProjectId
     LEFT JOIN dbo.m_user u        ON u.UserId = m.ManagerUserId
     OUTER APPLY (
       SELECT COUNT(*) AS UnitCount,
              SUM(CASE WHEN u2.Status = N'OCCUPIED' THEN 1 ELSE 0 END) AS OccupiedCount,
              (SELECT ISNULL(SUM(tc.BaseRent + tc.CommonFee), 0)
               FROM dbo.t_tenant_contract tc
               INNER JOIN dbo.m_mall_unit u3 ON u3.UnitId = tc.UnitId
               WHERE u3.MallId = m.MallId AND tc.Status = N'ACTIVE') AS MonthlyRent
       FROM dbo.m_mall_unit u2 WHERE u2.MallId = m.MallId
     ) x
     ORDER BY m.MallCode;`);

  return rows.map((r) => {
    const units = int(r.UnitCount);
    const occupied = int(r.OccupiedCount);
    return {
      mallId: int(r.MallId),
      mallCode: text(r.MallCode),
      mallName: text(r.MallName),
      devProjectId: intOrNull(r.DevProjectId),
      projectName: text(r.ProjectName),
      address: str(r.Address),
      openDate: dateOnly(r.OpenDate),
      floorCount: int(r.FloorCount),
      leasableArea: num(r.LeasableArea),
      parkingCount: int(r.ParkingCount),
      managerUserId: intOrNull(r.ManagerUserId),
      managerUserName: text(r.ManagerUserName),
      isActive: !!int(r.IsActive) || String(r.IsActive) === '1',
      unitCount: units,
      occupiedCount: occupied,
      occupancyRate: units <= 0 ? 0 : Math.round((occupied / units) * 1000) / 10,
      monthlyRent: num(r.MonthlyRent),
    };
  });
}

export async function units({ mallId = null, status = null } = {}) {
  const rows = await db.query(
    `SELECT u.*, m.MallName, ISNULL(tc.ShopName, N'') AS ShopName
     FROM dbo.m_mall_unit u
     INNER JOIN dbo.m_mall m ON m.MallId = u.MallId
     OUTER APPLY (
       SELECT TOP (1) x.ShopName FROM dbo.t_tenant_contract x
       WHERE x.UnitId = u.UnitId AND x.Status IN (N'ACTIVE', N'APPROVED')
       ORDER BY x.StartDate DESC
     ) tc
     WHERE (@Mall IS NULL OR u.MallId = @Mall)
       AND (@Status IS NULL OR u.Status = @Status)
     ORDER BY u.MallId, u.UnitCode;`,
    { Mall: mallId, Status: status });

  return rows.map((r) => ({
    unitId: int(r.UnitId),
    mallId: int(r.MallId),
    mallName: text(r.MallName),
    unitCode: text(r.UnitCode),
    unitName: text(r.UnitName),
    floorNo: str(r.FloorNo),
    area: num(r.Area),
    categoryName: str(r.CategoryName),
    baseRentPerSqm: num(r.BaseRentPerSqm),
    standardRent: Math.round(num(r.Area) * num(r.BaseRentPerSqm)),
    status: text(r.Status),
    statusName: name('unitStatuses', text(r.Status)),
    shopName: text(r.ShopName),
  }));
}

export async function saveUnit(u) {
  if (!u.mallId) throw new BusinessError('モールを選んでください。');
  if (!u.unitCode || !u.unitName) throw new BusinessError('区画コードと区画名は必須です。');

  const values = {
    Mall: u.mallId, Code: u.unitCode, Name: u.unitName, Floor: u.floorNo ?? null,
    Area: u.area ?? 0, Cat: u.categoryName ?? null, Rent: u.baseRentPerSqm ?? 0,
    Status: u.status || 'VACANT',
  };

  if (!u.unitId) {
    return db.transaction(async (tx) => int(await tx.scalar(
      `INSERT INTO dbo.m_mall_unit (MallId, UnitCode, UnitName, FloorNo, Area, CategoryName, BaseRentPerSqm, Status)
       VALUES (@Mall, @Code, @Name, @Floor, @Area, @Cat, @Rent, @Status);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`, values)));
  }

  await db.execute(
    `UPDATE dbo.m_mall_unit
     SET UnitCode = @Code, UnitName = @Name, FloorNo = @Floor, Area = @Area,
         CategoryName = @Cat, BaseRentPerSqm = @Rent, Status = @Status
     WHERE UnitId = @Id;`,
    { ...values, Id: u.unitId });
  return u.unitId;
}

/*================ テナント契約 ================*/

/**
 * 売上に応じた賃料を求める。
 * 歩合賃料が固定賃料を上回ればその額、下回れば固定賃料 (最低保証)。
 * 歩合率 0 の契約は常に固定賃料。
 */
export function calcRent(contract, monthlySales) {
  if (!contract.salesRatePct || contract.salesRatePct <= 0) return contract.baseRent;
  const percentage = Math.round((Number(monthlySales ?? 0) * contract.salesRatePct) / 100);
  const floor = contract.minGuaranteeRent > 0 ? contract.minGuaranteeRent : contract.baseRent;
  return Math.max(percentage, floor);
}

function shapeTenant(r) {
  const base = num(r.BaseRent);
  const common = num(r.CommonFee);
  return {
    tenantContractId: int(r.TenantContractId),
    contractNo: text(r.ContractNo),
    unitId: int(r.UnitId),
    unitCode: text(r.UnitCode),
    unitArea: num(r.UnitArea),
    mallName: text(r.MallName),
    partnerId: int(r.PartnerId),
    partnerName: text(r.PartnerName),
    shopName: text(r.ShopName),
    contractDate: dateOnly(r.ContractDate),
    startDate: dateOnly(r.StartDate),
    endDate: dateOnly(r.EndDate),
    openDate: dateOnly(r.OpenDate),
    baseRent: base,
    commonFee: common,
    monthlyTotal: base + common,
    salesRatePct: num(r.SalesRatePct),
    isPercentageRent: num(r.SalesRatePct) > 0,
    minGuaranteeRent: num(r.MinGuaranteeRent),
    depositAmount: num(r.DepositAmount),
    keyMoney: num(r.KeyMoney),
    status: text(r.Status),
    statusName: name('tenantStatuses', text(r.Status)),
    terminateDate: dateOnly(r.TerminateDate),
    remarks: str(r.Remarks),
  };
}

const TENANT_SELECT = `
SELECT tc.*, u.UnitCode, u.Area AS UnitArea, m.MallName, p.PartnerName
FROM dbo.t_tenant_contract tc
INNER JOIN dbo.m_mall_unit u ON u.UnitId = tc.UnitId
INNER JOIN dbo.m_mall m      ON m.MallId = u.MallId
INNER JOIN dbo.m_partner p   ON p.PartnerId = tc.PartnerId`;

export async function tenantContracts({ mallId = null, status = null, keyword = null } = {}) {
  const rows = await db.query(
    `${TENANT_SELECT}
     WHERE (@Mall IS NULL OR m.MallId = @Mall)
       AND (@Status IS NULL OR tc.Status = @Status)
       AND (@Kw IS NULL OR tc.ShopName LIKE @Kw OR p.PartnerName LIKE @Kw OR tc.ContractNo LIKE @Kw)
     ORDER BY m.MallCode, u.UnitCode;`,
    { Mall: mallId, Status: status, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shapeTenant);
}

export async function getTenantContract(contractId) {
  const r = await db.first(`${TENANT_SELECT} WHERE tc.TenantContractId = @Id;`, { Id: contractId });
  return r ? shapeTenant(r) : null;
}

export async function saveTenantContract(c, userId = null) {
  if (!c.unitId) throw new BusinessError('区画を選んでください。');
  if (!c.partnerId) throw new BusinessError('テナントを選んでください。');
  if (!c.shopName) throw new BusinessError('店舗名は必須です。');

  const values = {
    Unit: c.unitId, Partner: c.partnerId, Shop: c.shopName,
    CDate: c.contractDate ?? today(), Start: c.startDate ?? today(), End: c.endDate ?? null,
    Open: c.openDate ?? null, Rent: c.baseRent ?? 0, Cf: c.commonFee ?? 0,
    Rate: c.salesRatePct ?? 0, Min: c.minGuaranteeRent ?? 0, Deposit: c.depositAmount ?? 0,
    KeyMoney: c.keyMoney ?? 0, Status: c.status || 'DRAFT',
    Terminate: c.terminateDate ?? null, Remarks: c.remarks ?? null,
  };

  const id = await db.transaction(async (tx) => {
    if (!c.tenantContractId) {
      const no = c.contractNo || await nextNumber(tx, 'TC', values.CDate);
      return int(await tx.scalar(
        `INSERT INTO dbo.t_tenant_contract
           (ContractNo, UnitId, PartnerId, ShopName, ContractDate, StartDate, EndDate, OpenDate,
            BaseRent, CommonFee, SalesRatePct, MinGuaranteeRent, DepositAmount, KeyMoney,
            Status, TerminateDate, Remarks, CreatedBy)
         VALUES (@No, @Unit, @Partner, @Shop, @CDate, @Start, @End, @Open,
                 @Rent, @Cf, @Rate, @Min, @Deposit, @KeyMoney,
                 @Status, @Terminate, @Remarks, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no, By: userId }));
    }

    await tx.execute(
      `UPDATE dbo.t_tenant_contract
       SET UnitId = @Unit, PartnerId = @Partner, ShopName = @Shop, ContractDate = @CDate,
           StartDate = @Start, EndDate = @End, OpenDate = @Open, BaseRent = @Rent, CommonFee = @Cf,
           SalesRatePct = @Rate, MinGuaranteeRent = @Min, DepositAmount = @Deposit,
           KeyMoney = @KeyMoney, Status = @Status, TerminateDate = @Terminate, Remarks = @Remarks
       WHERE TenantContractId = @Id;`,
      { ...values, Id: c.tenantContractId });
    return c.tenantContractId;
  });

  await db.transaction((tx) => updateUnitStatus(tx, c.unitId));
  return id;
}

export async function submitTenantContract(contractId, userId) {
  const c = await getTenantContract(contractId);
  if (!c) throw new BusinessError('テナント契約が見つかりません。');
  if (c.status !== 'DRAFT' && c.status !== 'PENDING') {
    throw new BusinessError('作成中の契約だけが申請できます。');
  }

  return db.transaction(async (tx) => {
    const routed = await approval.submit(tx, {
      targetType: 'TENANT', targetId: contractId, targetNo: c.contractNo,
      title: `${c.mallName} ${c.unitCode} ${c.shopName} 月額 ${c.monthlyTotal.toLocaleString()}円`,
      amount: c.monthlyTotal, segmentCode: SEGMENT, requestedBy: userId,
    });
    await tx.execute('UPDATE dbo.t_tenant_contract SET Status = @Status WHERE TenantContractId = @Id;',
      { Status: routed ? 'PENDING' : 'APPROVED', Id: contractId });
    await updateUnitStatus(tx, c.unitId);
    return { routed };
  });
}

export async function applyTenantApproval(contractId, outcome) {
  const status = outcome === approval.OUTCOME.COMPLETED ? 'APPROVED'
    : outcome === approval.OUTCOME.REJECTED ? 'DRAFT' : 'PENDING';

  await db.transaction(async (tx) => {
    await tx.execute('UPDATE dbo.t_tenant_contract SET Status = @Status WHERE TenantContractId = @Id;',
      { Status: status, Id: contractId });

    const unitId = await tx.scalar(
      'SELECT UnitId FROM dbo.t_tenant_contract WHERE TenantContractId = @Id;', { Id: contractId });
    if (unitId !== null && unitId !== undefined) await updateUnitStatus(tx, int(unitId));
  });
}

/** 契約開始日が来た契約を「契約中」にし、区画を入居中にする。 */
export async function activateStartedContracts(asOf = null) {
  const date = asOf ?? today();
  return db.transaction(async (tx) => {
    const count = await tx.execute(
      `UPDATE dbo.t_tenant_contract SET Status = N'ACTIVE'
       WHERE Status = N'APPROVED' AND StartDate <= @Today;`,
      { Today: date });

    await tx.execute(
      `UPDATE u SET Status = N'OCCUPIED'
       FROM dbo.m_mall_unit u
       WHERE EXISTS (SELECT 1 FROM dbo.t_tenant_contract tc
                     WHERE tc.UnitId = u.UnitId AND tc.Status = N'ACTIVE');`);
    return count;
  });
}

async function updateUnitStatus(tx, unitId) {
  await tx.execute(
    `UPDATE dbo.m_mall_unit
     SET Status = CASE
         WHEN EXISTS (SELECT 1 FROM dbo.t_tenant_contract tc
                      WHERE tc.UnitId = @Id AND tc.Status = N'ACTIVE') THEN N'OCCUPIED'
         WHEN EXISTS (SELECT 1 FROM dbo.t_tenant_contract tc
                      WHERE tc.UnitId = @Id AND tc.Status IN (N'PENDING', N'APPROVED')) THEN N'RESERVED'
         ELSE N'VACANT' END
     WHERE UnitId = @Id;`,
    { Id: unitId });
}

/** テナントの解約。区画を空きに戻す。 */
export async function terminateTenantContract(contractId, terminateDate) {
  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE dbo.t_tenant_contract SET Status = N'TERMINATED', TerminateDate = @Date
       WHERE TenantContractId = @Id;`,
      { Date: terminateDate, Id: contractId });

    const unitId = await tx.scalar(
      'SELECT UnitId FROM dbo.t_tenant_contract WHERE TenantContractId = @Id;', { Id: contractId });
    if (unitId !== null && unitId !== undefined) await updateUnitStatus(tx, int(unitId));
  });
}

/*================ テナント売上と歩合賃料 ================*/

export async function tenantSales({ salesYm = null, contractId = null } = {}) {
  const rows = await db.query(
    `SELECT s.*, tc.ShopName, u.UnitCode
     FROM dbo.t_tenant_sales s
     INNER JOIN dbo.t_tenant_contract tc ON tc.TenantContractId = s.TenantContractId
     INNER JOIN dbo.m_mall_unit u        ON u.UnitId = tc.UnitId
     WHERE (@Ym IS NULL OR s.SalesYm = @Ym)
       AND (@Cid IS NULL OR s.TenantContractId = @Cid)
     ORDER BY s.SalesYm DESC, u.UnitCode;`,
    { Ym: salesYm, Cid: contractId });

  return rows.map((r) => ({
    salesId: int(r.SalesId),
    tenantContractId: int(r.TenantContractId),
    shopName: text(r.ShopName),
    unitCode: text(r.UnitCode),
    salesYm: text(r.SalesYm),
    salesYmDisplay: ymLabel(text(r.SalesYm)),
    salesAmount: num(r.SalesAmount),
    reportedDate: dateOnly(r.ReportedDate),
    rentAmount: num(r.RentAmount),
    invoiceId: intOrNull(r.InvoiceId),
    note: str(r.Note),
  }));
}

/**
 * テナントの売上報告を登録し、確定賃料 (固定賃料と歩合賃料の高い方) を計算する。
 * 同じ月の報告があれば上書きする。
 */
export async function reportSales(tenantContractId, salesYm, salesAmount, reportedDate = null) {
  const contract = await getTenantContract(tenantContractId);
  if (!contract) throw new BusinessError('テナント契約が見つかりません。');
  if (!/^\d{6}$/.test(String(salesYm))) {
    throw new BusinessError('対象年月は YYYYMM 形式で入力してください。');
  }

  const rent = calcRent(contract, salesAmount);

  await db.execute(
    `UPDATE dbo.t_tenant_sales
     SET SalesAmount = @Sales, ReportedDate = @Date, RentAmount = @Rent
     WHERE TenantContractId = @Cid AND SalesYm = @Ym;

     IF @@ROWCOUNT = 0
     INSERT INTO dbo.t_tenant_sales (TenantContractId, SalesYm, SalesAmount, ReportedDate, RentAmount)
     VALUES (@Cid, @Ym, @Sales, @Date, @Rent);`,
    {
      Cid: tenantContractId, Ym: salesYm, Sales: Number(salesAmount ?? 0),
      Date: reportedDate ?? today(), Rent: rent,
    });

  return { rent, contract };
}

/**
 * 指定月のテナント賃料を請求にする。
 * 売上報告があればその確定賃料を、無ければ固定賃料を使う。共益費は別明細で立てる。
 */
export async function createMonthlyInvoices(billingYm, invoiceDate, userId = null) {
  const taxes = await master.taxClasses();
  const tax10 = taxes.find((t) => t.taxClassCode === 'T10');
  const rentItem = await master.itemByCode('MALL-RENT');
  const feeItem = await master.itemByCode('MALL-CF');

  const contracts = await tenantContracts({ status: 'ACTIVE' });
  let created = 0;

  for (const c of contracts) {
    if (await invoices.exists('TENANT', c.tenantContractId, billingYm)) continue;

    const sales = (await tenantSales({ salesYm: billingYm, contractId: c.tenantContractId }))[0] ?? null;
    const rent = sales && sales.rentAmount > 0 ? sales.rentAmount : c.baseRent;

    const lines = [{
      itemId: rentItem?.itemId ?? null,
      itemName: sales && c.isPercentageRent ? 'テナント賃料 (歩合精算後)' : 'テナント賃料',
      quantity: 1, unitName: '月', unitPrice: rent, amount: rent,
      taxClassId: tax10.taxClassId, accountId: rentItem?.accountId ?? null,
      note: sales ? `報告売上 ${sales.salesAmount.toLocaleString()}円 / 歩合率 ${c.salesRatePct}%` : null,
    }];

    if (c.commonFee > 0) {
      lines.push({
        itemId: feeItem?.itemId ?? null, itemName: '共益費',
        quantity: 1, unitName: '月', unitPrice: c.commonFee, amount: c.commonFee,
        taxClassId: tax10.taxClassId, accountId: feeItem?.accountId ?? null,
      });
    }

    const invoiceId = await invoices.create({
      invoiceDate,
      segmentCode: SEGMENT,
      sourceType: 'TENANT',
      sourceId: c.tenantContractId,
      partnerId: c.partnerId,
      billingYm,
      subject: `${c.mallName} ${c.unitCode} ${c.shopName} ${ymLabel(billingYm)}分`,
      dueDate: endOfNextMonth(invoiceDate),
      lines,
    }, { createdBy: userId });

    if (sales) {
      await db.execute('UPDATE dbo.t_tenant_sales SET InvoiceId = @Inv WHERE SalesId = @Id;',
        { Inv: invoiceId, Id: sales.salesId });
    }
    created++;
  }

  return created;
}
