/**
 * ダッシュボード。5 事業の状況を 1 画面で見るための集計。
 * 一覧画面を開かなくても「今日どこに手を打つべきか」が分かることを狙っている。
 */

import { db } from '../db/index.js';
import { dateOnly, int, num, text } from '../db/values.js';
import { name } from '../lib/codes.js';
import { diffDays, today } from '../lib/dates.js';

/** セグメント別の損益 (請求ベースの売上と原価実績)。 */
export async function segmentPl() {
  const rows = await db.query('SELECT * FROM dbo.v_segment_pl ORDER BY SegmentCode;');
  return rows.map((r) => ({
    segmentCode: text(r.SegmentCode),
    segmentName: text(r.SegmentName),
    salesAmount: num(r.SalesAmount),
    costAmount: num(r.CostAmount),
    grossProfit: num(r.GrossProfit),
    grossMargin: num(r.SalesAmount) === 0 ? 0
      : Math.round((1000 * num(r.GrossProfit)) / num(r.SalesAmount)) / 10,
    invoiceCount: int(r.InvoiceCount),
    unpaidAmount: num(r.UnpaidAmount),
  }));
}

function kpi(group, title, value, note = '', alert = false) {
  return { group, title, value, note, isAlert: alert };
}

const yen = (v) => `${Math.round(Number(v ?? 0)).toLocaleString('ja-JP')} 円`;
const pct = (part, whole) => (whole === 0 ? 0 : Math.round((1000 * part) / whole) / 10);

/** 事業ごとの主要指標。 */
export async function kpis() {
  const list = [];

  /*---- ① 戸建 ----*/
  const lot = await db.first(
    `SELECT
        SUM(CASE WHEN Status = N'SELLING'    THEN 1 ELSE 0 END) AS Selling,
        SUM(CASE WHEN Status = N'CONTRACTED' THEN 1 ELSE 0 END) AS Contracted,
        SUM(CASE WHEN Status = N'BUILDING'   THEN 1 ELSE 0 END) AS Building,
        SUM(CASE WHEN Status = N'DELIVERED'  THEN 1 ELSE 0 END) AS Delivered,
        SUM(CASE WHEN Status = N'SELLING'    THEN ListPrice ELSE 0 END) AS SellingPrice
     FROM dbo.t_house_lot;`);

  if (lot) {
    list.push(kpi('① 戸建', '販売中の区画', `${int(lot.Selling)} 区画`,
      `販売価格合計 ${yen(num(lot.SellingPrice))}`));
    list.push(kpi('① 戸建', '契約済 / 建築中', `${int(lot.Contracted)} / ${int(lot.Building)} 区画`,
      `引渡し済 ${int(lot.Delivered)} 区画`));
  }

  const lead = await db.first(
    `SELECT COUNT(*) AS Total,
            SUM(CASE WHEN Status IN (N'OPEN', N'NEGOTIATE') THEN 1 ELSE 0 END) AS Active,
            SUM(CASE WHEN Status = N'CONTRACTED' THEN 1 ELSE 0 END) AS Contracted
     FROM dbo.t_lead;`);

  if (lead && int(lead.Total) > 0) {
    list.push(kpi('① 戸建', '追客中の見込客', `${int(lead.Active)} 件`,
      `通算成約率 ${pct(int(lead.Contracted), int(lead.Total)).toFixed(1)}%`));
  }

  const delayed = int(await db.scalar(
    `SELECT COUNT(*) AS C FROM dbo.t_construction_progress p
     INNER JOIN dbo.t_construction c ON c.ConstructionId = p.ConstructionId
     WHERE p.ActualDate IS NULL AND p.PlannedDate < CAST(SYSDATETIME() AS DATE)
       AND c.Status IN (N'PLAN', N'STARTED');`));
  list.push(kpi('① 戸建', '遅延している工程', `${delayed} 件`,
    delayed > 0 ? '工事進捗の画面で確認してください' : '予定どおり', delayed > 0));

  /*---- ② モール開発 ----*/
  const dev = await db.first(
    `SELECT COUNT(*) AS Total,
            SUM(CASE WHEN Status = N'OPENED' THEN 1 ELSE 0 END) AS Opened,
            ISNULL(SUM(TotalInvestment), 0) AS Investment,
            ISNULL(SUM(ActualCost), 0) AS Cost
     FROM dbo.t_dev_project;`);

  if (dev) {
    list.push(kpi('② モール', '開発プロジェクト', `${int(dev.Total)} 件`, `うち開業済 ${int(dev.Opened)} 件`));
    list.push(kpi('② モール', '投資消化', yen(num(dev.Cost)),
      `計画 ${yen(num(dev.Investment))} (${pct(num(dev.Cost), num(dev.Investment)).toFixed(1)}%)`));
  }

  const unit = await db.first(
    `SELECT COUNT(*) AS Total, SUM(CASE WHEN Status = N'OCCUPIED' THEN 1 ELSE 0 END) AS Occupied
     FROM dbo.m_mall_unit;`);

  if (unit && int(unit.Total) > 0) {
    const rate = pct(int(unit.Occupied), int(unit.Total));
    list.push(kpi('② モール', 'テナント区画の稼働', `${rate.toFixed(1)}%`,
      `${int(unit.Occupied)} / ${int(unit.Total)} 区画`, rate < 80));
  }

  /*---- ③ 賃貸 ----*/
  const room = await db.first(
    `SELECT COUNT(*) AS Total,
            SUM(CASE WHEN Status = N'OCCUPIED' THEN 1 ELSE 0 END) AS Occupied,
            ISNULL(SUM(CASE WHEN Status = N'OCCUPIED' THEN Rent + CommonFee ELSE 0 END), 0) AS MonthlyRent,
            ISNULL(SUM(Rent + CommonFee), 0) AS Potential
     FROM dbo.m_rental_room;`);

  if (room && int(room.Total) > 0) {
    const rate = pct(int(room.Occupied), int(room.Total));
    list.push(kpi('③ 賃貸', '入居率', `${rate.toFixed(1)}%`,
      `${int(room.Occupied)} / ${int(room.Total)} 室`, rate < 90));
    list.push(kpi('③ 賃貸', '月額賃料収入', yen(num(room.MonthlyRent)),
      `満室想定 ${yen(num(room.Potential))} (空室損 ${yen(num(room.Potential) - num(room.MonthlyRent))})`));
  }

  const renewal = int(await db.scalar(
    `SELECT COUNT(*) AS C FROM dbo.t_lease_contract
     WHERE Status = N'ACTIVE'
       AND EndDate BETWEEN CAST(SYSDATETIME() AS DATE) AND DATEADD(DAY, 90, CAST(SYSDATETIME() AS DATE));`));
  list.push(kpi('③ 賃貸', '90日以内に更新期限', `${renewal} 件`,
    renewal > 0 ? '更新案内の対象です' : '', renewal > 0));

  /*---- ④ 高齢者施設 ----*/
  const care = await db.first(
    `SELECT COUNT(*) AS Total, SUM(CASE WHEN Status = N'OCCUPIED' THEN 1 ELSE 0 END) AS Occupied
     FROM dbo.m_care_room;`);

  if (care && int(care.Total) > 0) {
    const rate = pct(int(care.Occupied), int(care.Total));
    list.push(kpi('④ 施設', '入居率', `${rate.toFixed(1)}%`,
      `${int(care.Occupied)} / ${int(care.Total)} 室`, rate < 85));
  }

  const careLevel = int(await db.scalar(
    `SELECT COUNT(*) AS C FROM dbo.t_resident
     WHERE Status = N'ACTIVE' AND CareLevel IN (N'CARE3', N'CARE4', N'CARE5');`));
  list.push(kpi('④ 施設', '要介護3以上の入居者', `${careLevel} 名`, '人員配置の目安に使います'));

  /*---- ⑤ アフター ----*/
  const inspection = await db.first(
    `SELECT
        SUM(CASE WHEN Status IN (N'SCHEDULED', N'CONTACTED')
                  AND ScheduledDate BETWEEN CAST(SYSDATETIME() AS DATE)
                                        AND DATEADD(DAY, 30, CAST(SYSDATETIME() AS DATE))
             THEN 1 ELSE 0 END) AS Upcoming,
        SUM(CASE WHEN Status IN (N'SCHEDULED', N'CONTACTED')
                  AND ScheduledDate < CAST(SYSDATETIME() AS DATE)
             THEN 1 ELSE 0 END) AS Overdue
     FROM dbo.t_inspection;`);

  if (inspection) {
    list.push(kpi('⑤ アフター', '30日以内の点検予定', `${int(inspection.Upcoming)} 件`));
    list.push(kpi('⑤ アフター', '期日を過ぎた点検', `${int(inspection.Overdue)} 件`,
      int(inspection.Overdue) > 0 ? '日程調整が必要です' : '', int(inspection.Overdue) > 0));
  }

  const defect = await db.first(
    `SELECT COUNT(*) AS OpenCount,
            SUM(CASE WHEN DueDate < CAST(SYSDATETIME() AS DATE) THEN 1 ELSE 0 END) AS Overdue
     FROM dbo.t_defect
     WHERE Status IN (N'RECEIVED', N'SURVEY', N'REPAIRING');`);

  if (defect) {
    const over = int(defect.Overdue);
    list.push(kpi('⑤ アフター', '対応中の不具合', `${int(defect.OpenCount)} 件`,
      over > 0 ? `うち期限超過 ${over} 件` : '', over > 0));
  }

  /*---- 会計 ----*/
  const arrears = await db.first(
    'SELECT COUNT(*) AS Cnt, ISNULL(SUM(UnpaidAmount), 0) AS Amount FROM dbo.v_arrears;');
  if (arrears) {
    list.push(kpi('会計', '滞納 (期日超過の未入金)', `${int(arrears.Cnt)} 件`,
      yen(num(arrears.Amount)), int(arrears.Cnt) > 0));
  }

  const payable = await db.first(
    `SELECT COUNT(*) AS Cnt, ISNULL(SUM(TotalAmount - PaidAmount), 0) AS Amount
     FROM dbo.t_payable
     WHERE Status IN (N'OPEN', N'PARTIAL')
       AND DueDate <= DATEADD(DAY, 30, CAST(SYSDATETIME() AS DATE));`);
  if (payable) {
    list.push(kpi('会計', '30日以内の支払予定', `${int(payable.Cnt)} 件`, yen(num(payable.Amount))));
  }

  return list;
}

/**
 * 期日が迫っている・過ぎている仕事を、事業をまたいで 1 本のリストにする。
 * 画面ではこの行をクリックして該当機能へ飛ぶ。
 */
export async function todos(userId, roleCode, limit = 100) {
  const now = today();
  const list = [];

  const approvals = await db.query(
    `SELECT TOP (30) t.TaskId, t.TargetType, t.TargetId, t.TargetNo, t.Title, t.RequestedAt
     FROM dbo.t_approval_task t
     WHERE t.Status = N'PENDING'
       AND (t.ApproverUserId = @UserId OR (t.ApproverUserId IS NULL AND t.ApproverRole = @Role))
     ORDER BY t.RequestedAt;`,
    { UserId: userId, Role: roleCode });

  for (const r of approvals) {
    const requested = dateOnly(r.RequestedAt);
    list.push({
      featureCode: 'APPROVAL',
      category: '承認',
      title: `${name('targetTypes', text(r.TargetType))} ${text(r.TargetNo)}`,
      detail: text(r.Title),
      dueDate: requested,
      isOverdue: requested ? diffDays(now, requested) > 3 : false,
      targetId: int(r.TaskId),
    });
  }

  const inspections = await db.query(
    `SELECT TOP (30) i.InspectionId, i.InspectionNo, d.PropertyName, pl.PlanName, i.ScheduledDate
     FROM dbo.t_inspection i
     INNER JOIN dbo.t_delivered_property d ON d.PropertyId = i.PropertyId
     INNER JOIN dbo.m_inspection_plan pl   ON pl.PlanId = i.PlanId
     WHERE i.Status IN (N'SCHEDULED', N'CONTACTED')
       AND i.ScheduledDate <= DATEADD(DAY, 30, CAST(SYSDATETIME() AS DATE))
     ORDER BY i.ScheduledDate;`);

  for (const r of inspections) {
    const due = dateOnly(r.ScheduledDate);
    list.push({
      featureCode: 'INSPECTION',
      category: '⑤ 定期点検',
      title: `${text(r.PropertyName)} ${text(r.PlanName)}`,
      detail: text(r.InspectionNo),
      dueDate: due,
      isOverdue: !!due && due < now,
      targetId: int(r.InspectionId),
    });
  }

  const defects = await db.query(
    `SELECT TOP (30) df.DefectId, df.DefectNo, d.PropertyName, df.Description, df.DueDate, df.Severity
     FROM dbo.t_defect df
     INNER JOIN dbo.t_delivered_property d ON d.PropertyId = df.PropertyId
     WHERE df.Status IN (N'RECEIVED', N'SURVEY', N'REPAIRING')
     ORDER BY df.DueDate;`);

  for (const r of defects) {
    const due = dateOnly(r.DueDate);
    list.push({
      featureCode: 'DEFECT',
      category: '⑤ 不具合対応',
      title: `${text(r.PropertyName)} [${name('severities', text(r.Severity))}]`,
      detail: text(r.Description),
      dueDate: due,
      isOverdue: !!due && due < now,
      targetId: int(r.DefectId),
    });
  }

  const arrears = await db.query(
    `SELECT TOP (20) InvoiceId, InvoiceNo, PartnerName, Subject, DueDate, UnpaidAmount, SegmentName
     FROM dbo.v_arrears
     ORDER BY OverdueDays DESC;`);

  for (const r of arrears) {
    list.push({
      featureCode: 'RECEIPT',
      category: '滞納督促',
      title: `${text(r.PartnerName)} ${yen(num(r.UnpaidAmount))}`,
      detail: `${text(r.SegmentName)} ${text(r.Subject)}`,
      dueDate: dateOnly(r.DueDate),
      isOverdue: true,
      targetId: int(r.InvoiceId),
    });
  }

  const leases = await db.query(
    `SELECT TOP (20) lc.LeaseId, lc.ContractNo, p.PartnerName, b.BuildingName, r.RoomNo, lc.EndDate
     FROM dbo.t_lease_contract lc
     INNER JOIN dbo.m_rental_room r     ON r.RoomId = lc.RoomId
     INNER JOIN dbo.m_rental_building b ON b.BuildingId = r.BuildingId
     INNER JOIN dbo.m_partner p         ON p.PartnerId = lc.PartnerId
     WHERE lc.Status = N'ACTIVE'
       AND lc.EndDate BETWEEN CAST(SYSDATETIME() AS DATE) AND DATEADD(DAY, 90, CAST(SYSDATETIME() AS DATE))
     ORDER BY lc.EndDate;`);

  for (const r of leases) {
    list.push({
      featureCode: 'LEASE',
      category: '③ 更新案内',
      title: `${text(r.BuildingName)} ${text(r.RoomNo)} ${text(r.PartnerName)}`,
      detail: `契約満了 ${dateOnly(r.EndDate)}`,
      dueDate: dateOnly(r.EndDate),
      isOverdue: false,
      targetId: int(r.LeaseId),
    });
  }

  const schedules = await db.query(
    `SELECT TOP (20) s.ScheduleId, c.ContractNo, p.PartnerName, s.PaymentType, s.PlannedDate, s.PlannedAmount
     FROM dbo.t_contract_schedule s
     INNER JOIN dbo.t_sales_contract c ON c.ContractId = s.ContractId
     INNER JOIN dbo.m_partner p        ON p.PartnerId = c.PartnerId
     WHERE s.Status = N'PLAN'
       AND s.PlannedDate <= DATEADD(DAY, 14, CAST(SYSDATETIME() AS DATE))
       AND c.Status IN (N'APPROVED', N'DELIVERED')
     ORDER BY s.PlannedDate;`);

  for (const r of schedules) {
    const due = dateOnly(r.PlannedDate);
    list.push({
      featureCode: 'SALES_CONTRACT',
      category: '① 入金予定',
      title: `${text(r.PartnerName)} ${name('scheduleTypes', text(r.PaymentType))} ${yen(num(r.PlannedAmount))}`,
      detail: text(r.ContractNo),
      dueDate: due,
      isOverdue: !!due && due < now,
      targetId: int(r.ScheduleId),
    });
  }

  return list
    .sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      return (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31');
    })
    .slice(0, limit);
}

/** 直近 12 か月の、事業別の請求金額 (税抜)。グラフ代わりの推移表に使う。 */
export async function monthlySales(months = 12) {
  const rows = await db.query(
    `SELECT FORMAT(i.InvoiceDate, N'yyyy/MM') AS BillingMonth, g.SegmentName,
            SUM(i.SubTotal) AS Amount
     FROM dbo.t_invoice i
     INNER JOIN dbo.m_segment g ON g.SegmentCode = i.SegmentCode
     WHERE i.Status <> N'CANCELED'
       AND i.InvoiceDate >= DATEADD(MONTH, -@Months, CAST(SYSDATETIME() AS DATE))
     GROUP BY FORMAT(i.InvoiceDate, N'yyyy/MM'), g.SegmentName
     ORDER BY BillingMonth, g.SegmentName;`,
    { Months: months });

  return rows.map((r) => ({
    billingMonth: text(r.BillingMonth),
    segmentName: text(r.SegmentName),
    amount: num(r.Amount),
  }));
}

/** ダッシュボードが 1 回の呼び出しで必要とするものをまとめて返す。 */
export async function summary(user) {
  const [pl, k, t, m] = await Promise.all([
    segmentPl(), kpis(), todos(user.userId, user.roleCode), monthlySales(),
  ]);
  return { segmentPl: pl, kpis: k, todos: t, monthlySales: m };
}
