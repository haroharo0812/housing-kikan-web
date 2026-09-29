/**
 * 工事・実行予算・発注・原価。
 * 戸建 (①) の新築工事だけでなく、モール開発 (②) の施工や補修工事 (⑤) の外注も同じ仕組みで扱う。
 */

import { db } from '../db/index.js';
import { dateOnly, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { name, STANDARD_BUDGET_LINES, STANDARD_STEPS } from '../lib/codes.js';
import { addDays, today } from '../lib/dates.js';
import { taxOf } from '../lib/tax.js';
import * as approval from './approval.js';
import * as payables from './payables.js';
import { nextNumber } from './numbering.js';

/*================ 工事 ================*/

const SELECT = `
SELECT c.*, ISNULL(l.LotName, N'') AS LotName, ISNULL(p.PartnerName, N'') AS ContractorName,
       ISNULL(u.UserName, N'') AS SiteManagerName
FROM dbo.t_construction c
LEFT JOIN dbo.t_house_lot l ON l.LotId = c.LotId
LEFT JOIN dbo.m_partner p   ON p.PartnerId = c.ContractorId
LEFT JOIN dbo.m_user u      ON u.UserId = c.SiteManagerId`;

function shape(r) {
  const budget = num(r.BudgetAmount);
  const actual = num(r.ActualCost);
  return {
    constructionId: int(r.ConstructionId),
    constructionNo: text(r.ConstructionNo),
    segmentCode: text(r.SegmentCode),
    lotId: intOrNull(r.LotId),
    lotName: text(r.LotName),
    devProjectId: intOrNull(r.DevProjectId),
    constructionName: text(r.ConstructionName),
    contractorId: intOrNull(r.ContractorId),
    contractorName: text(r.ContractorName),
    plannedStart: dateOnly(r.PlannedStart),
    plannedEnd: dateOnly(r.PlannedEnd),
    actualStart: dateOnly(r.ActualStart),
    actualEnd: dateOnly(r.ActualEnd),
    budgetAmount: budget,
    actualCost: actual,
    costVariance: budget - actual,
    isOverBudget: actual > budget,
    progressRate: num(r.ProgressRate),
    status: text(r.Status),
    statusName: name('constructionStatuses', text(r.Status)),
    siteManagerId: intOrNull(r.SiteManagerId),
    siteManagerName: text(r.SiteManagerName),
    remarks: str(r.Remarks),
  };
}

export async function search({ segmentCode = null, status = null, keyword = null } = {}) {
  const rows = await db.query(
    `${SELECT}
     WHERE (@Seg IS NULL OR c.SegmentCode = @Seg)
       AND (@Status IS NULL OR c.Status = @Status)
       AND (@Kw IS NULL OR c.ConstructionName LIKE @Kw OR c.ConstructionNo LIKE @Kw)
     ORDER BY c.PlannedStart DESC, c.ConstructionId DESC;`,
    { Seg: segmentCode, Status: status, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shape);
}

export async function get(constructionId) {
  const r = await db.first(`${SELECT} WHERE c.ConstructionId = @Id;`, { Id: constructionId });
  if (!r) return null;
  const c = shape(r);
  c.steps = await progress(constructionId);
  return c;
}

export async function save(c) {
  if (!c.constructionName) throw new BusinessError('工事名は必須です。');

  const values = {
    Seg: c.segmentCode || '01', Lot: c.lotId ?? null, Dev: c.devProjectId ?? null,
    Name: c.constructionName, Contractor: c.contractorId ?? null,
    PStart: c.plannedStart ?? null, PEnd: c.plannedEnd ?? null,
    AStart: c.actualStart ?? null, AEnd: c.actualEnd ?? null,
    Budget: c.budgetAmount ?? 0, Actual: c.actualCost ?? 0, Rate: c.progressRate ?? 0,
    Status: c.status || 'PLAN', Manager: c.siteManagerId ?? null, Remarks: c.remarks ?? null,
  };

  if (!c.constructionId) {
    return db.transaction(async (tx) => {
      const no = c.constructionNo || await nextNumber(tx, 'CON', c.plannedStart);
      return int(await tx.scalar(
        `INSERT INTO dbo.t_construction
           (ConstructionNo, SegmentCode, LotId, DevProjectId, ConstructionName, ContractorId,
            PlannedStart, PlannedEnd, ActualStart, ActualEnd, BudgetAmount, ActualCost,
            ProgressRate, Status, SiteManagerId, Remarks)
         VALUES (@No, @Seg, @Lot, @Dev, @Name, @Contractor,
                 @PStart, @PEnd, @AStart, @AEnd, @Budget, @Actual,
                 @Rate, @Status, @Manager, @Remarks);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        { ...values, No: no }));
    });
  }

  await db.execute(
    `UPDATE dbo.t_construction
     SET SegmentCode = @Seg, LotId = @Lot, DevProjectId = @Dev, ConstructionName = @Name,
         ContractorId = @Contractor, PlannedStart = @PStart, PlannedEnd = @PEnd,
         ActualStart = @AStart, ActualEnd = @AEnd, BudgetAmount = @Budget, ActualCost = @Actual,
         ProgressRate = @Rate, Status = @Status, SiteManagerId = @Manager, Remarks = @Remarks
     WHERE ConstructionId = @Id;`,
    { ...values, Id: c.constructionId });
  return c.constructionId;
}

/*================ 工程 ================*/

export async function progress(constructionId) {
  const rows = await db.query(
    `SELECT p.*, ISNULL(u.UserName, N'') AS CheckedByName
     FROM dbo.t_construction_progress p
     LEFT JOIN dbo.m_user u ON u.UserId = p.CheckedBy
     WHERE p.ConstructionId = @Id
     ORDER BY p.StepNo;`,
    { Id: constructionId });

  const now = today();
  return rows.map((r) => {
    const planned = dateOnly(r.PlannedDate);
    const actual = dateOnly(r.ActualDate);
    return {
      progressId: int(r.ProgressId),
      constructionId: int(r.ConstructionId),
      stepNo: int(r.StepNo),
      stepName: text(r.StepName),
      plannedDate: planned,
      actualDate: actual,
      progressRate: num(r.ProgressRate),
      checkedBy: intOrNull(r.CheckedBy),
      checkedByName: text(r.CheckedByName),
      note: str(r.Note),
      isDone: !!actual,
      isDelayed: !actual && !!planned && planned < now,
    };
  });
}

/** 標準工程を作る。既に工程がある場合は何もしない。 */
export async function createStandardProgress(constructionId) {
  const c = await get(constructionId);
  if (!c) throw new BusinessError('工事が見つかりません。');
  if (c.steps.length > 0) return 0;

  const base = c.actualStart ?? c.plannedStart ?? today();

  return db.transaction(async (tx) => {
    for (const step of STANDARD_STEPS) {
      await tx.execute(
        `INSERT INTO dbo.t_construction_progress
           (ConstructionId, StepNo, StepName, PlannedDate, ProgressRate)
         VALUES (@Cid, @Step, @Name, @Date, @Rate);`,
        {
          Cid: constructionId, Step: step.stepNo, Name: step.stepName,
          Date: addDays(base, step.offsetDays), Rate: step.rate,
        });
    }
    return STANDARD_STEPS.length;
  });
}

/**
 * 工程の実績を記録し、工事の進捗率を「実績が入っている最後の工程の率」に合わせる。
 * 最終工程まで終われば、工事を完成にする。
 */
export async function completeStep(progressId, actualDate, userId, note = null) {
  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE dbo.t_construction_progress
       SET ActualDate = @Date, CheckedBy = @By, Note = ISNULL(@Note, Note)
       WHERE ProgressId = @Id;`,
      { Date: actualDate, By: userId, Note: note, Id: progressId });

    const constructionId = int(await tx.scalar(
      'SELECT ConstructionId FROM dbo.t_construction_progress WHERE ProgressId = @Id;', { Id: progressId }));

    await recalcProgress(tx, constructionId);
  });
}

async function recalcProgress(tx, constructionId) {
  const rate = await tx.scalar(
    `SELECT MAX(ProgressRate) AS Rate FROM dbo.t_construction_progress
     WHERE ConstructionId = @Id AND ActualDate IS NOT NULL;`,
    { Id: constructionId });

  const progressRate = rate === null || rate === undefined ? 0 : num(rate);

  await tx.execute(
    `UPDATE dbo.t_construction
     SET ProgressRate = @Rate,
         Status = CASE WHEN @Rate >= 100 THEN N'COMPLETED'
                       WHEN @Rate > 0    THEN N'STARTED'
                       ELSE Status END,
         ActualStart = CASE WHEN ActualStart IS NULL AND @Rate > 0
                            THEN (SELECT MIN(ActualDate) FROM dbo.t_construction_progress
                                  WHERE ConstructionId = @Id AND ActualDate IS NOT NULL)
                            ELSE ActualStart END,
         ActualEnd = CASE WHEN @Rate >= 100
                          THEN (SELECT MAX(ActualDate) FROM dbo.t_construction_progress
                                WHERE ConstructionId = @Id AND ActualDate IS NOT NULL)
                          ELSE ActualEnd END
     WHERE ConstructionId = @Id;`,
    { Rate: progressRate, Id: constructionId });

  // 戸建の場合、着工したら区画を建築中にする
  await tx.execute(
    `UPDATE l SET Status = N'BUILDING'
     FROM dbo.t_house_lot l
     INNER JOIN dbo.t_construction c ON c.LotId = l.LotId
     WHERE c.ConstructionId = @Id AND c.ProgressRate > 0 AND l.Status = N'CONTRACTED';`,
    { Id: constructionId });
}

/*================ 実行予算 ================*/

export async function budgets({ segmentCode = null, status = null } = {}) {
  const rows = await db.query(
    `SELECT b.*, ISNULL(c.ConstructionName, N'') AS ConstructionName
     FROM dbo.t_budget b
     LEFT JOIN dbo.t_construction c ON c.ConstructionId = b.ConstructionId
     WHERE (@Seg IS NULL OR b.SegmentCode = @Seg)
       AND (@Status IS NULL OR b.Status = @Status)
     ORDER BY b.BudgetId DESC;`,
    { Seg: segmentCode, Status: status });
  return rows.map(shapeBudget);
}

function shapeBudget(r) {
  return {
    budgetId: int(r.BudgetId),
    budgetNo: text(r.BudgetNo),
    segmentCode: text(r.SegmentCode),
    constructionId: intOrNull(r.ConstructionId),
    constructionName: text(r.ConstructionName),
    devProjectId: intOrNull(r.DevProjectId),
    budgetName: text(r.BudgetName),
    totalAmount: num(r.TotalAmount),
    version: int(r.Version),
    status: text(r.Status),
    statusName: name('budgetStatuses', text(r.Status)),
  };
}

export async function getBudget(budgetId) {
  const r = await db.first(
    `SELECT b.*, ISNULL(c.ConstructionName, N'') AS ConstructionName
     FROM dbo.t_budget b
     LEFT JOIN dbo.t_construction c ON c.ConstructionId = b.ConstructionId
     WHERE b.BudgetId = @Id;`,
    { Id: budgetId });
  if (!r) return null;

  const budget = shapeBudget(r);
  budget.lines = await budgetLines(budgetId);
  return budget;
}

export async function budgetLines(budgetId) {
  const rows = await db.query(
    `SELECT l.*, ISNULL(p.PartnerName, N'') AS SupplierName
     FROM dbo.t_budget_line l
     LEFT JOIN dbo.m_partner p ON p.PartnerId = l.SupplierId
     WHERE l.BudgetId = @Id
     ORDER BY l.LineNumber;`,
    { Id: budgetId });

  return rows.map((r) => ({
    lineId: int(r.LineId),
    budgetId: int(r.BudgetId),
    lineNumber: int(r.LineNumber),
    costType: text(r.CostType),
    costTypeName: name('costTypes', text(r.CostType)),
    description: text(r.Description),
    quantity: num(r.Quantity),
    unitName: str(r.UnitName),
    unitPrice: num(r.UnitPrice),
    amount: num(r.Amount),
    supplierId: intOrNull(r.SupplierId),
    supplierName: text(r.SupplierName),
  }));
}

/** 実行予算の登録。明細の合計を予算総額とする。 */
export async function saveBudget(b, userId = null) {
  const lines = (b.lines ?? []).filter((l) => l.description);
  if (lines.length === 0) throw new BusinessError('明細を 1 行以上入力してください。');

  for (const line of lines) {
    if (!line.amount) line.amount = Math.round(Number(line.quantity ?? 1) * Number(line.unitPrice ?? 0));
  }
  const totalAmount = lines.reduce((s, l) => s + Number(l.amount ?? 0), 0);

  return db.transaction(async (tx) => {
    let budgetId = b.budgetId ?? 0;

    if (!budgetId) {
      const no = b.budgetNo || await nextNumber(tx, 'BGT');
      budgetId = int(await tx.scalar(
        `INSERT INTO dbo.t_budget
           (BudgetNo, SegmentCode, ConstructionId, DevProjectId, BudgetName, TotalAmount,
            Version, Status, CreatedBy)
         VALUES (@No, @Seg, @Con, @Dev, @Name, @Total, @Ver, @Status, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        {
          No: no, Seg: b.segmentCode || '01', Con: b.constructionId ?? null,
          Dev: b.devProjectId ?? null, Name: b.budgetName ?? '', Total: totalAmount,
          Ver: b.version ?? 1, Status: b.status || 'DRAFT', By: userId,
        }));
    } else {
      await tx.execute(
        `UPDATE dbo.t_budget
         SET BudgetName = @Name, ConstructionId = @Con, TotalAmount = @Total,
             Version = @Ver, Status = @Status
         WHERE BudgetId = @Id;`,
        {
          Name: b.budgetName ?? '', Con: b.constructionId ?? null, Total: totalAmount,
          Ver: b.version ?? 1, Status: b.status || 'DRAFT', Id: budgetId,
        });
      await tx.execute('DELETE FROM dbo.t_budget_line WHERE BudgetId = @Id;', { Id: budgetId });
    }

    let lineNo = 0;
    for (const line of lines) {
      lineNo++;
      await tx.execute(
        `INSERT INTO dbo.t_budget_line
           (BudgetId, LineNumber, CostType, Description, Quantity, UnitName, UnitPrice, Amount, SupplierId)
         VALUES (@Bid, @LineNo, @Type, @Desc, @Qty, @Unit, @Price, @Amount, @Supplier);`,
        {
          Bid: budgetId, LineNo: lineNo, Type: line.costType || 'OUTSOURCE',
          Desc: line.description, Qty: Number(line.quantity ?? 1), Unit: line.unitName ?? null,
          Price: Number(line.unitPrice ?? 0), Amount: Number(line.amount ?? 0),
          Supplier: line.supplierId ?? null,
        });
    }

    return { budgetId, totalAmount };
  });
}

/** 標準の内訳。工事の実行予算をその場で組み立てるときに使う。 */
export function standardBudgetLines(baseAmount) {
  return STANDARD_BUDGET_LINES.map((l) => ({
    costType: l.costType,
    description: l.description,
    quantity: 1,
    unitName: '式',
    unitPrice: Math.round(Number(baseAmount ?? 0) * l.ratio),
    amount: Math.round(Number(baseAmount ?? 0) * l.ratio),
    supplierId: null,
  }));
}

export async function submitBudget(budgetId, userId) {
  const b = await getBudget(budgetId);
  if (!b) throw new BusinessError('実行予算が見つかりません。');
  if (b.status !== 'DRAFT') throw new BusinessError('作成中の予算だけが申請できます。');

  return db.transaction(async (tx) => {
    const routed = await approval.submit(tx, {
      targetType: 'BUDGET', targetId: budgetId, targetNo: b.budgetNo,
      title: `${b.budgetName} ${b.totalAmount.toLocaleString()}円`,
      amount: b.totalAmount, segmentCode: b.segmentCode, requestedBy: userId,
    });
    await tx.execute('UPDATE dbo.t_budget SET Status = @Status WHERE BudgetId = @Id;',
      { Status: routed ? 'PENDING' : 'APPROVED', Id: budgetId });
    return { routed };
  });
}

export async function applyBudgetApproval(budgetId, outcome) {
  const status = outcome === approval.OUTCOME.COMPLETED ? 'APPROVED'
    : outcome === approval.OUTCOME.REJECTED ? 'DRAFT' : 'PENDING';
  await db.execute('UPDATE dbo.t_budget SET Status = @Status WHERE BudgetId = @Id;',
    { Status: status, Id: budgetId });
}

/*================ 発注 ================*/

function shapeOrder(r) {
  return {
    orderId: int(r.OrderId),
    orderNo: text(r.OrderNo),
    orderDate: dateOnly(r.OrderDate),
    segmentCode: text(r.SegmentCode),
    constructionId: intOrNull(r.ConstructionId),
    constructionName: text(r.ConstructionName),
    devProjectId: intOrNull(r.DevProjectId),
    repairOrderId: intOrNull(r.RepairOrderId),
    supplierId: int(r.SupplierId),
    supplierName: text(r.SupplierName),
    subject: text(r.Subject),
    amount: num(r.Amount),
    taxAmount: num(r.TaxAmount),
    totalAmount: num(r.TotalAmount),
    deliveryDate: dateOnly(r.DeliveryDate),
    status: text(r.Status),
    statusName: name('purchaseStatuses', text(r.Status)),
  };
}

export async function orders({ segmentCode = null, status = null, constructionId = null, supplierId = null } = {}) {
  const rows = await db.query(
    `SELECT o.*, p.PartnerName AS SupplierName, ISNULL(c.ConstructionName, N'') AS ConstructionName
     FROM dbo.t_purchase_order o
     INNER JOIN dbo.m_partner p      ON p.PartnerId = o.SupplierId
     LEFT  JOIN dbo.t_construction c ON c.ConstructionId = o.ConstructionId
     WHERE (@Seg IS NULL OR o.SegmentCode = @Seg)
       AND (@Status IS NULL OR o.Status = @Status)
       AND (@Con IS NULL OR o.ConstructionId = @Con)
       AND (@Supplier IS NULL OR o.SupplierId = @Supplier)
     ORDER BY o.OrderDate DESC, o.OrderId DESC;`,
    { Seg: segmentCode, Status: status, Con: constructionId, Supplier: supplierId });
  return rows.map(shapeOrder);
}

export async function getOrder(orderId) {
  const r = await db.first(
    `SELECT o.*, p.PartnerName AS SupplierName, ISNULL(c.ConstructionName, N'') AS ConstructionName
     FROM dbo.t_purchase_order o
     INNER JOIN dbo.m_partner p      ON p.PartnerId = o.SupplierId
     LEFT  JOIN dbo.t_construction c ON c.ConstructionId = o.ConstructionId
     WHERE o.OrderId = @Id;`,
    { Id: orderId });
  if (!r) return null;

  const order = shapeOrder(r);
  const lines = await db.query(
    'SELECT * FROM dbo.t_purchase_order_line WHERE OrderId = @Id ORDER BY LineNumber;', { Id: orderId });
  order.lines = lines.map((l) => ({
    lineId: int(l.LineId),
    lineNumber: int(l.LineNumber),
    costType: text(l.CostType),
    description: text(l.Description),
    quantity: num(l.Quantity),
    unitName: str(l.UnitName),
    unitPrice: num(l.UnitPrice),
    amount: num(l.Amount),
  }));
  return order;
}

export async function saveOrder(o, userId = null) {
  if (!o.supplierId) throw new BusinessError('発注先を選んでください。');
  if (!o.subject) throw new BusinessError('件名は必須です。');

  const amount = Number(o.amount ?? 0);
  if (amount <= 0) throw new BusinessError('発注金額を入力してください。');

  const taxAmount = taxOf(amount, 0.10);
  const totalAmount = amount + taxAmount;

  return db.transaction(async (tx) => {
    let orderId = o.orderId ?? 0;
    const orderDate = o.orderDate ?? today();

    if (!orderId) {
      const no = o.orderNo || await nextNumber(tx, 'PO', orderDate);
      orderId = int(await tx.scalar(
        `INSERT INTO dbo.t_purchase_order
           (OrderNo, OrderDate, SegmentCode, ConstructionId, DevProjectId, RepairOrderId,
            SupplierId, Subject, Amount, TaxAmount, TotalAmount, DeliveryDate, Status, CreatedBy)
         VALUES (@No, @Date, @Seg, @Con, @Dev, @Repair,
                 @Supplier, @Subject, @Amount, @Tax, @Total, @Delivery, @Status, @By);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        {
          No: no, Date: orderDate, Seg: o.segmentCode || '01', Con: o.constructionId ?? null,
          Dev: o.devProjectId ?? null, Repair: o.repairOrderId ?? null, Supplier: o.supplierId,
          Subject: o.subject, Amount: amount, Tax: taxAmount, Total: totalAmount,
          Delivery: o.deliveryDate ?? null, Status: o.status || 'DRAFT', By: userId,
        }));
    } else {
      await tx.execute(
        `UPDATE dbo.t_purchase_order
         SET OrderDate = @Date, SupplierId = @Supplier, Subject = @Subject, Amount = @Amount,
             TaxAmount = @Tax, TotalAmount = @Total, DeliveryDate = @Delivery, Status = @Status,
             ConstructionId = @Con, DevProjectId = @Dev
         WHERE OrderId = @Id;`,
        {
          Date: orderDate, Supplier: o.supplierId, Subject: o.subject, Amount: amount,
          Tax: taxAmount, Total: totalAmount, Delivery: o.deliveryDate ?? null,
          Status: o.status || 'DRAFT', Con: o.constructionId ?? null, Dev: o.devProjectId ?? null,
          Id: orderId,
        });
      await tx.execute('DELETE FROM dbo.t_purchase_order_line WHERE OrderId = @Id;', { Id: orderId });
    }

    await tx.execute(
      `INSERT INTO dbo.t_purchase_order_line
         (OrderId, LineNumber, CostType, Description, Quantity, UnitName, UnitPrice, Amount)
       VALUES (@Oid, 1, N'OUTSOURCE', @Desc, 1, N'式', @Price, @Amount);`,
      { Oid: orderId, Desc: o.subject, Price: amount, Amount: amount });

    return { orderId, taxAmount, totalAmount };
  });
}

export async function submitOrder(orderId, userId) {
  const o = await getOrder(orderId);
  if (!o) throw new BusinessError('発注が見つかりません。');
  if (o.status !== 'DRAFT') throw new BusinessError('作成中の発注だけが申請できます。');

  return db.transaction(async (tx) => {
    const routed = await approval.submit(tx, {
      targetType: 'PURCHASE', targetId: orderId, targetNo: o.orderNo,
      title: `${o.supplierName} ${o.subject} ${o.totalAmount.toLocaleString()}円`,
      amount: o.totalAmount, segmentCode: o.segmentCode, requestedBy: userId,
    });
    await tx.execute('UPDATE dbo.t_purchase_order SET Status = @Status WHERE OrderId = @Id;',
      { Status: routed ? 'PENDING' : 'APPROVED', Id: orderId });
    return { routed };
  });
}

export async function applyOrderApproval(orderId, outcome) {
  const status = outcome === approval.OUTCOME.COMPLETED ? 'APPROVED'
    : outcome === approval.OUTCOME.REJECTED ? 'DRAFT' : 'PENDING';
  await db.execute('UPDATE dbo.t_purchase_order SET Status = @Status WHERE OrderId = @Id;',
    { Status: status, Id: orderId });
}

/*================ 原価実績 ================*/

export async function costs({ constructionId = null, lotId = null, devProjectId = null, repairOrderId = null } = {}) {
  const rows = await db.query(
    `SELECT c.*, ISNULL(p.PartnerName, N'') AS SupplierName
     FROM dbo.t_cost_actual c
     LEFT JOIN dbo.m_partner p ON p.PartnerId = c.SupplierId
     WHERE (@Con IS NULL OR c.ConstructionId = @Con)
       AND (@Lot IS NULL OR c.LotId = @Lot)
       AND (@Dev IS NULL OR c.DevProjectId = @Dev)
       AND (@Repair IS NULL OR c.RepairOrderId = @Repair)
     ORDER BY c.CostDate DESC, c.CostId DESC;`,
    { Con: constructionId, Lot: lotId, Dev: devProjectId, Repair: repairOrderId });

  return rows.map((r) => ({
    costId: int(r.CostId),
    costNo: text(r.CostNo),
    costDate: dateOnly(r.CostDate),
    segmentCode: text(r.SegmentCode),
    constructionId: intOrNull(r.ConstructionId),
    devProjectId: intOrNull(r.DevProjectId),
    lotId: intOrNull(r.LotId),
    orderId: intOrNull(r.OrderId),
    repairOrderId: intOrNull(r.RepairOrderId),
    costType: text(r.CostType),
    costTypeName: name('costTypes', text(r.CostType)),
    supplierId: intOrNull(r.SupplierId),
    supplierName: text(r.SupplierName),
    description: text(r.Description),
    amount: num(r.Amount),
    taxAmount: num(r.TaxAmount),
    payableId: intOrNull(r.PayableId),
  }));
}

/**
 * 出来高・請求受領による原価計上。
 * 同時に買掛金を立て、工事や開発プロジェクトの実際原価にも反映する。
 */
export async function registerCost(cost, { userId = null, createPayable = true } = {}) {
  if (!cost.description) throw new BusinessError('摘要は必須です。');
  const amount = Number(cost.amount ?? 0);
  if (amount <= 0) throw new BusinessError('金額を入力してください。');

  const taxAmount = cost.taxAmount === undefined || cost.taxAmount === null
    ? taxOf(amount, 0.10) : Number(cost.taxAmount);
  const costDate = cost.costDate ?? today();

  const costId = await db.transaction(async (tx) => {
    const no = cost.costNo || await nextNumber(tx, 'CST', costDate);

    const id = int(await tx.scalar(
      `INSERT INTO dbo.t_cost_actual
         (CostNo, CostDate, SegmentCode, ConstructionId, DevProjectId, LotId, OrderId,
          RepairOrderId, CostType, SupplierId, Description, Amount, TaxAmount, CreatedBy)
       VALUES (@No, @Date, @Seg, @Con, @Dev, @Lot, @Order,
               @Repair, @Type, @Supplier, @Desc, @Amount, @Tax, @By);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
      {
        No: no, Date: costDate, Seg: cost.segmentCode || '01',
        Con: cost.constructionId ?? null, Dev: cost.devProjectId ?? null, Lot: cost.lotId ?? null,
        Order: cost.orderId ?? null, Repair: cost.repairOrderId ?? null,
        Type: cost.costType || 'OUTSOURCE', Supplier: cost.supplierId ?? null,
        Desc: cost.description, Amount: amount, Tax: taxAmount, By: userId,
      }));

    if (cost.constructionId) {
      await tx.execute(
        `UPDATE dbo.t_construction
         SET ActualCost = ISNULL((SELECT SUM(Amount) FROM dbo.t_cost_actual WHERE ConstructionId = @Id), 0)
         WHERE ConstructionId = @Id;`,
        { Id: cost.constructionId });
    }
    if (cost.devProjectId) {
      await tx.execute(
        `UPDATE dbo.t_dev_project
         SET ActualCost = ISNULL((SELECT SUM(Amount) FROM dbo.t_cost_actual WHERE DevProjectId = @Id), 0)
         WHERE DevProjectId = @Id;`,
        { Id: cost.devProjectId });
    }

    return id;
  });

  if (createPayable && cost.supplierId) {
    const payableId = await payables.create({
      payableDate: costDate,
      partnerId: cost.supplierId,
      segmentCode: cost.segmentCode || '01',
      sourceType: 'COST',
      sourceId: costId,
      subject: cost.description,
      amount,
      taxAmount,
    }, { createdBy: userId });

    await db.execute('UPDATE dbo.t_cost_actual SET PayableId = @P WHERE CostId = @Id;',
      { P: payableId, Id: costId });
  }

  return costId;
}
