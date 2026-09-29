/**
 * 操作ログ。
 * 業務の成否に影響させたくないので、書き込みに失敗しても例外は投げない。
 */

import { db } from '../db/index.js';
import { dateTime, int, intOrNull, str, text } from '../db/values.js';

/** 1 件記録する。user は req.ctx.user。 */
export async function log(user, action, { feature = null, targetType = null, targetId = null, detail = null } = {}) {
  try {
    await db.execute(
      `INSERT INTO dbo.t_audit_log (UserId, LoginId, FeatureCode, Action, TargetType, TargetId, Detail)
       VALUES (@UserId, @LoginId, @Feature, @Action, @TargetType, @TargetId, @Detail);`,
      {
        UserId: user?.userId ?? null,
        LoginId: user?.loginId ?? null,
        Feature: feature,
        Action: action,
        TargetType: targetType,
        TargetId: targetId,
        Detail: detail === null || detail === undefined ? null : String(detail).slice(0, 1000),
      });
  } catch {
    // ログが残らなくても業務は続ける
  }
}

export async function search({ from = null, to = null, loginId = null, action = null, max = 500 } = {}) {
  const rows = await db.query(
    `SELECT TOP (${Number(max) || 500}) *
     FROM dbo.t_audit_log
     WHERE (@From IS NULL OR LoggedAt >= @From)
       AND (@To   IS NULL OR LoggedAt < DATEADD(DAY, 1, @To))
       AND (@LoginId IS NULL OR LoginId = @LoginId)
       AND (@Action  IS NULL OR Action  = @Action)
     ORDER BY LoggedAt DESC;`,
    { From: from, To: to, LoginId: loginId, Action: action });

  return rows.map((r) => ({
    logId: Number(r.LogId),
    loggedAt: dateTime(r.LoggedAt),
    userId: intOrNull(r.UserId),
    loginId: str(r.LoginId),
    featureCode: str(r.FeatureCode),
    action: text(r.Action),
    targetType: str(r.TargetType),
    targetId: intOrNull(r.TargetId),
    detail: str(r.Detail),
  }));
}
