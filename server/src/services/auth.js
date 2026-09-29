/**
 * ログインと権限。
 * Windows 版の AuthService.cs に対応する。
 *
 * 権限はロール (m_role_feature) で決まる。画面にも渡すが、
 * 実際の可否はサーバー側で毎回判定する。
 */

import { db } from '../db/index.js';
import { bool, int, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import * as password from '../lib/password.js';
import { shapeUser } from './master.js';

/**
 * ログイン。
 * 失敗の理由 (ID が無い / パスワード違い) は同じ文言にまとめる。
 */
export async function login(loginId, plainPassword) {
  if (!loginId) return { ok: false, error: 'ログインIDを入力してください。' };
  if (!plainPassword) return { ok: false, error: 'パスワードを入力してください。' };

  const row = await db.first(
    `SELECT u.*, ISNULL(d.DepartmentName, N'') AS DepartmentName
     FROM dbo.m_user u
     LEFT JOIN dbo.m_department d ON d.DepartmentId = u.DepartmentId
     WHERE u.LoginId = @LoginId;`,
    { LoginId: loginId });

  if (!row || !password.verify(plainPassword, text(row.PasswordHash))) {
    return { ok: false, error: 'ログインIDまたはパスワードが違います。' };
  }

  if (!bool(row.IsActive)) {
    return { ok: false, error: 'このアカウントは使用できません。管理者にお問い合わせください。' };
  }

  await db.execute('UPDATE dbo.m_user SET LastLoginAt = SYSDATETIME() WHERE UserId = @Id;',
    { Id: int(row.UserId) });

  const user = shapeUser(row);
  return { ok: true, user, features: await featuresFor(user.roleCode) };
}

/**
 * ロールごとの機能と可否。
 * 参照できない機能はメニューに出さないため、ここで一覧ごと作る。
 */
export async function featuresFor(roleCode) {
  const rows = await db.query(
    `SELECT f.FeatureCode, f.FeatureName, f.SegmentCode, f.SortOrder,
            ISNULL(rf.CanView, 0) AS CanView, ISNULL(rf.CanEdit, 0) AS CanEdit
     FROM dbo.m_feature f
     LEFT JOIN dbo.m_role_feature rf ON rf.FeatureCode = f.FeatureCode AND rf.RoleCode = @Role
     ORDER BY f.SortOrder;`,
    { Role: roleCode });

  const map = {};
  for (const r of rows) {
    map[text(r.FeatureCode)] = {
      featureCode: text(r.FeatureCode),
      featureName: text(r.FeatureName),
      segmentCode: str(r.SegmentCode),
      sortOrder: int(r.SortOrder),
      canView: bool(r.CanView),
      canEdit: bool(r.CanEdit),
    };
  }
  return map;
}

/**
 * その金額を決裁できるか。管理者は無制限。
 * 承認の画面で、限度額を超える申請を弾くために使う。
 */
export function canApprove(user, amount) {
  if (!user) return false;
  if (user.roleCode === 'ADMIN') return true;
  return user.roleCode === 'MANAGER' && Number(user.approvalLimit ?? 0) >= Number(amount ?? 0);
}

/** パスワード変更。現在のパスワードが合っていなければ変更しない。 */
export async function changePassword(userId, currentPassword, newPassword) {
  const row = await db.first('SELECT PasswordHash FROM dbo.m_user WHERE UserId = @Id;', { Id: userId });
  if (!row) throw new BusinessError('利用者が見つかりません。');

  if (!password.verify(currentPassword, text(row.PasswordHash))) {
    throw new BusinessError('現在のパスワードが違います。');
  }

  const strength = password.validateStrength(newPassword);
  if (strength) throw new BusinessError(strength);

  await db.execute('UPDATE dbo.m_user SET PasswordHash = @Hash WHERE UserId = @Id;',
    { Hash: password.create(newPassword), Id: userId });
}

/** 管理者によるパスワード初期化。現在のパスワードは要求しない。 */
export async function resetPassword(userId, newPassword) {
  const strength = password.validateStrength(newPassword);
  if (strength) throw new BusinessError(strength);

  const rows = await db.execute('UPDATE dbo.m_user SET PasswordHash = @Hash WHERE UserId = @Id;',
    { Hash: password.create(newPassword), Id: userId });

  if (!rows) throw new BusinessError('利用者が見つかりません。');
}
