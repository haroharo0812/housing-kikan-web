/**
 * 5 事業に共通する承認ワークフロー。
 * Windows 版の ApprovalService.cs に対応する。
 *
 * m_approval_rule に「対象種別 × 事業 × 金額帯」で承認段階を定義しておき、
 * 申請時にその金額に当てはまる段を 1 段目から順に回す。
 * 業務側の伝票 (売買契約・発注・補修工事など) は TargetType + TargetId で紐づく。
 */

import { db } from '../db/index.js';
import { dateTime, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import { codes, name } from '../lib/codes.js';

/** 承認の結果。業務側はこれを見て伝票の状態を決める。 */
export const OUTCOME = {
  NEXT_STEP: 'NEXT_STEP',   // 次の承認者へ回った
  COMPLETED: 'COMPLETED',   // 最終承認まで終わった
  REJECTED: 'REJECTED',     // 否認された
};

/*----------------------------------------------------------------
 * 承認ルート
 *--------------------------------------------------------------*/

/**
 * 金額と事業に当てはまる承認段階を、1 段目から順に返す。
 * 事業別のルールがあればそれを使い、無ければ事業を問わないルールを使う。
 */
export async function route(targetType, segmentCode, amount) {
  const rows = await db.query(
    `SELECT * FROM dbo.m_approval_rule
     WHERE TargetType = @Type
       AND (SegmentCode = @Seg OR SegmentCode IS NULL)
       AND AmountFrom <= @Amount
       AND (AmountTo IS NULL OR @Amount < AmountTo)
     ORDER BY StepNo;`,
    { Type: targetType, Seg: segmentCode ?? null, Amount: Number(amount ?? 0) });

  const all = rows.map((r) => ({
    ruleId: int(r.RuleId),
    targetType: text(r.TargetType),
    segmentCode: str(r.SegmentCode),
    amountFrom: num(r.AmountFrom),
    amountTo: r.AmountTo === null || r.AmountTo === undefined ? null : num(r.AmountTo),
    stepNo: int(r.StepNo),
    approverRole: text(r.ApproverRole),
    approverUserId: intOrNull(r.ApproverUserId),
    stepName: text(r.StepName),
  }));

  const specific = all.filter((r) => r.segmentCode === (segmentCode ?? null));
  return specific.length > 0 ? specific : all.filter((r) => r.segmentCode === null);
}

/*----------------------------------------------------------------
 * 申請
 *--------------------------------------------------------------*/

/**
 * 承認を申請する。1 段目のタスクだけを作り、承認されるごとに次段を作る。
 * 承認ルートが定義されていない場合は false を返し、業務側で即時承認として扱う。
 *
 * 伝票の登録と同じトランザクションで呼ぶため、tx を受け取る。
 */
export async function submit(tx, { targetType, targetId, targetNo, title, amount, segmentCode, requestedBy }) {
  const steps = await route(targetType, segmentCode, amount);
  if (steps.length === 0) return false;

  // 申請し直しの場合、前回の未処理タスクは取り下げる
  await tx.execute(
    `UPDATE dbo.t_approval_task
     SET Status = N'CANCELED', DecidedAt = SYSDATETIME()
     WHERE TargetType = @Type AND TargetId = @Id AND Status = N'PENDING';`,
    { Type: targetType, Id: targetId });

  await createTask(tx, steps[0], { targetType, targetId, targetNo, title, amount, segmentCode, requestedBy });

  await tx.execute(
    `INSERT INTO dbo.t_approval_history (TargetType, TargetId, StepNo, Action, ActedBy, Comment)
     VALUES (@Type, @Id, 0, N'REQUEST', @By, @Comment);`,
    { Type: targetType, Id: targetId, By: requestedBy, Comment: title });

  return true;
}

async function createTask(tx, step, { targetType, targetId, targetNo, title, amount, segmentCode, requestedBy }) {
  await tx.execute(
    `INSERT INTO dbo.t_approval_task
       (TargetType, TargetId, TargetNo, Title, Amount, SegmentCode,
        StepNo, StepName, ApproverUserId, ApproverRole, Status, RequestedBy)
     VALUES (@Type, @Id, @No, @Title, @Amount, @Seg,
             @Step, @StepName, @Approver, @Role, N'PENDING', @By);`,
    {
      Type: targetType, Id: targetId, No: targetNo, Title: title, Amount: Number(amount ?? 0),
      Seg: segmentCode ?? null, Step: step.stepNo, StepName: step.stepName,
      Approver: step.approverUserId ?? null, Role: step.approverRole, By: requestedBy,
    });
}

/*----------------------------------------------------------------
 * 承認 / 否認
 *--------------------------------------------------------------*/

/** 承認する。最終段まで終わったら COMPLETED を返す。 */
export async function approve(taskId, userId, comment = null) {
  return db.transaction(async (tx) => {
    const task = await loadTask(tx, taskId);
    if (!task) throw new BusinessError('承認タスクが見つかりません。');
    if (task.status !== 'PENDING') throw new BusinessError('この申請は既に処理されています。');

    await tx.execute(
      `UPDATE dbo.t_approval_task
       SET Status = N'APPROVED', DecidedBy = @By, DecidedAt = SYSDATETIME(), Comment = @Comment
       WHERE TaskId = @Id;`,
      { By: userId, Comment: comment, Id: taskId });

    await history(tx, task.targetType, task.targetId, task.stepNo, 'APPROVE', userId, comment);

    const steps = await route(task.targetType, task.segmentCode, task.amount);
    const next = steps.find((s) => s.stepNo > task.stepNo);
    if (!next) return { outcome: OUTCOME.COMPLETED, task };

    await createTask(tx, next, {
      targetType: task.targetType, targetId: task.targetId, targetNo: task.targetNo,
      title: task.title, amount: task.amount, segmentCode: task.segmentCode,
      requestedBy: task.requestedBy,
    });
    return { outcome: OUTCOME.NEXT_STEP, task };
  });
}

/** 否認する。以降の段は作らない。 */
export async function reject(taskId, userId, comment = null) {
  return db.transaction(async (tx) => {
    const task = await loadTask(tx, taskId);
    if (!task) throw new BusinessError('承認タスクが見つかりません。');
    if (task.status !== 'PENDING') throw new BusinessError('この申請は既に処理されています。');

    await tx.execute(
      `UPDATE dbo.t_approval_task
       SET Status = N'REJECTED', DecidedBy = @By, DecidedAt = SYSDATETIME(), Comment = @Comment
       WHERE TaskId = @Id;`,
      { By: userId, Comment: comment, Id: taskId });

    await history(tx, task.targetType, task.targetId, task.stepNo, 'REJECT', userId, comment);
    return { outcome: OUTCOME.REJECTED, task };
  });
}

/** 申請の取下げ。未処理のタスクをまとめて取り消す。 */
export async function cancel(tx, targetType, targetId, userId, comment = null) {
  await tx.execute(
    `UPDATE dbo.t_approval_task
     SET Status = N'CANCELED', DecidedBy = @By, DecidedAt = SYSDATETIME(), Comment = @Comment
     WHERE TargetType = @Type AND TargetId = @Id AND Status = N'PENDING';`,
    { By: userId, Comment: comment, Type: targetType, Id: targetId });

  await history(tx, targetType, targetId, 0, 'CANCEL', userId, comment);
}

async function history(tx, targetType, targetId, stepNo, action, userId, comment) {
  await tx.execute(
    `INSERT INTO dbo.t_approval_history (TargetType, TargetId, StepNo, Action, ActedBy, Comment)
     VALUES (@Type, @Id, @Step, @Action, @By, @Comment);`,
    { Type: targetType, Id: targetId, Step: stepNo, Action: action, By: userId, Comment: comment });
}

/*----------------------------------------------------------------
 * 参照
 *--------------------------------------------------------------*/

function shapeTask(r) {
  return {
    taskId: int(r.TaskId),
    targetType: text(r.TargetType),
    targetTypeName: name('targetTypes', text(r.TargetType)),
    targetId: int(r.TargetId),
    targetNo: text(r.TargetNo),
    title: text(r.Title),
    amount: num(r.Amount),
    segmentCode: str(r.SegmentCode),
    stepNo: int(r.StepNo),
    stepName: text(r.StepName),
    approverUserId: intOrNull(r.ApproverUserId),
    approverRole: str(r.ApproverRole),
    status: text(r.Status),
    statusName: name('approvalStatuses', text(r.Status)),
    requestedBy: int(r.RequestedBy),
    requestedByName: text(r.RequestedByName),
    requestedAt: dateTime(r.RequestedAt),
    decidedBy: intOrNull(r.DecidedBy),
    decidedAt: dateTime(r.DecidedAt),
    comment: str(r.Comment),
  };
}

async function loadTask(tx, taskId) {
  const r = await tx.first(
    `SELECT t.*, N'' AS RequestedByName FROM dbo.t_approval_task t WHERE t.TaskId = @Id;`,
    { Id: taskId });
  return r ? shapeTask(r) : null;
}

/** 自分が処理すべき承認待ち。個人指定か、役職指定のどちらかで回ってくる。 */
export async function myPendingTasks(user) {
  const rows = await db.query(
    `SELECT t.*, ISNULL(ru.UserName, N'') AS RequestedByName
     FROM dbo.t_approval_task t
     LEFT JOIN dbo.m_user ru ON ru.UserId = t.RequestedBy
     WHERE t.Status = N'PENDING'
       AND (t.ApproverUserId = @UserId OR (t.ApproverUserId IS NULL AND t.ApproverRole = @Role))
     ORDER BY t.RequestedAt;`,
    { UserId: user.userId, Role: user.roleCode });
  return rows.map(shapeTask);
}

/** 自分が出した申請。 */
export async function myRequests(user, pendingOnly = false) {
  const rows = await db.query(
    `SELECT t.*, ISNULL(ru.UserName, N'') AS RequestedByName
     FROM dbo.t_approval_task t
     LEFT JOIN dbo.m_user ru ON ru.UserId = t.RequestedBy
     WHERE t.RequestedBy = @UserId
       ${pendingOnly ? "AND t.Status = N'PENDING'" : ''}
     ORDER BY t.RequestedAt DESC;`,
    { UserId: user.userId });
  return rows.map(shapeTask);
}

/** 伝票 1 件分の承認履歴。 */
export async function historyOf(targetType, targetId) {
  const rows = await db.query(
    `SELECT h.*, ISNULL(u.UserName, N'') AS ActedByName
     FROM dbo.t_approval_history h
     LEFT JOIN dbo.m_user u ON u.UserId = h.ActedBy
     WHERE h.TargetType = @Type AND h.TargetId = @Id
     ORDER BY h.HistoryId;`,
    { Type: targetType, Id: targetId });

  return rows.map((r) => ({
    historyId: int(r.HistoryId),
    stepNo: int(r.StepNo),
    action: text(r.Action),
    actionName: name('approvalActions', text(r.Action)),
    actedBy: int(r.ActedBy),
    actedByName: text(r.ActedByName),
    actedAt: dateTime(r.ActedAt),
    comment: str(r.Comment),
  }));
}

/** 伝票 1 件について、いま承認待ちのタスク。無ければ null。 */
export async function pendingTaskOf(targetType, targetId) {
  const r = await db.first(
    `SELECT TOP (1) t.*, ISNULL(ru.UserName, N'') AS RequestedByName
     FROM dbo.t_approval_task t
     LEFT JOIN dbo.m_user ru ON ru.UserId = t.RequestedBy
     WHERE t.TargetType = @Type AND t.TargetId = @Id AND t.Status = N'PENDING'
     ORDER BY t.StepNo;`,
    { Type: targetType, Id: targetId });
  return r ? shapeTask(r) : null;
}

/** 承認ルートの説明文 (画面の確認メッセージ用)。 */
export async function routeLabel(targetType, segmentCode, amount) {
  const steps = await route(targetType, segmentCode, amount);
  return steps.length === 0
    ? '(承認ルート未設定のため即時承認)'
    : steps.map((s) => s.stepName).join(' → ');
}

export { codes };
