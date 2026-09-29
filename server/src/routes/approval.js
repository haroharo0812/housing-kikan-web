/**
 * 承認。
 *
 * 承認そのものは approval サービスが行い、
 * その結果を元の伝票へ戻すのがここの仕事 (Windows 版の ApprovalForm と同じ役割)。
 */

import { Router } from 'express';
import { handler, qBool, requireEdit, requireView } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import * as approval from '../services/approval.js';
import * as contracts from '../services/contracts.js';
import * as construction from '../services/construction.js';
import * as development from '../services/development.js';
import * as rental from '../services/rental.js';
import * as care from '../services/care.js';
import * as after from '../services/after.js';
import * as auth from '../services/auth.js';
import * as audit from '../services/audit.js';

export const router = Router();

/** 承認結果を、元の伝票へ反映する。 */
async function applyToDocument(targetType, targetId, outcome) {
  switch (targetType) {
    case 'CONTRACT': return contracts.applyApproval(targetId, outcome);
    case 'PURCHASE': return construction.applyOrderApproval(targetId, outcome);
    case 'BUDGET': return construction.applyBudgetApproval(targetId, outcome);
    case 'DEVELOP': return development.applyProjectApproval(targetId, outcome);
    case 'TENANT': return development.applyTenantApproval(targetId, outcome);
    case 'LEASE': return rental.applyLeaseApproval(targetId, outcome);
    case 'CARE': return care.applyContractApproval(targetId, outcome);
    case 'REPAIR': return after.applyRepairApproval(targetId, outcome);
    default: return undefined;
  }
}

/** 自分あての未処理。 */
router.get('/tasks', requireView('APPROVAL'), handler(async (req, res) => {
  res.json(await approval.myPendingTasks(req.ctx.user));
}));

/** 自分が出した申請。 */
router.get('/requests', requireView('APPROVAL'), handler(async (req, res) => {
  res.json(await approval.myRequests(req.ctx.user, qBool(req, 'pendingOnly', false)));
}));

router.get('/history', requireView('APPROVAL'), handler(async (req, res) => {
  const targetType = req.query?.targetType;
  const targetId = Number(req.query?.targetId);
  if (!targetType || !targetId) throw new BusinessError('対象を指定してください。');
  res.json(await approval.historyOf(String(targetType), targetId));
}));

router.post('/tasks/:id/approve', requireEdit('APPROVAL'), handler(async (req, res) => {
  const { outcome, task } = await decide(req, Number(req.params.id), true);
  res.json({ outcome, targetNo: task.targetNo, targetType: task.targetType });
}));

router.post('/tasks/:id/reject', requireEdit('APPROVAL'), handler(async (req, res) => {
  const { outcome, task } = await decide(req, Number(req.params.id), false);
  res.json({ outcome, targetNo: task.targetNo, targetType: task.targetType });
}));

/**
 * 承認・否認の実処理。
 * 承認は自分の決裁限度額の範囲でしかできない (Windows 版と同じ判定)。
 */
async function decide(req, taskId, isApprove) {
  const tasks = await approval.myPendingTasks(req.ctx.user);
  const target = tasks.find((t) => t.taskId === taskId);
  if (!target) throw new BusinessError('自分あての未処理の申請ではありません。');

  if (isApprove && !auth.canApprove(req.ctx.user, target.amount)) {
    throw new BusinessError(
      `決裁限度額を超えています (限度 ${req.ctx.user.approvalLimit.toLocaleString('ja-JP')} 円)。上位者へ回してください。`);
  }

  const comment = req.body?.comment ?? null;
  const result = isApprove
    ? await approval.approve(taskId, req.ctx.user.userId, comment)
    : await approval.reject(taskId, req.ctx.user.userId, comment);

  await applyToDocument(result.task.targetType, result.task.targetId, result.outcome);
  await audit.log(req.ctx.user, isApprove ? 'APPROVE' : 'REJECT', {
    feature: 'APPROVAL',
    targetType: result.task.targetType,
    targetId: result.task.targetId,
    detail: `${result.task.targetNo} ${result.outcome}`,
  });

  return result;
}
