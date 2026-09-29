/**
 * ルートを書くための共通部品。
 *
 * 権限の判定はすべてここを通す。画面側にも編集可否を送るが、
 * それは表示を変えるためのもので、実際の可否はサーバーで決める。
 */

import * as sessions from './sessions.js';
import { BusinessError } from './errors.js';

/**
 * async のハンドラを Express に渡せる形にする。
 * 投げた例外は最後のエラーハンドラへ送る (握りつぶさない)。
 */
export function handler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/** ログインしていることを求める。req.ctx に利用者と権限を載せる。 */
export const requireLogin = handler(async (req, res, next) => {
  const session = sessions.get(req.cookies?.[sessions.COOKIE_NAME]);
  if (!session) {
    res.status(401).json({ error: 'ログインしてください。', needsLogin: true });
    return;
  }

  req.session = session;
  req.ctx = {
    sessionId: session.id,
    user: session.user,
    features: session.features,
    /** その機能を参照できるか。 */
    canView: (code) => !!session.features?.[code]?.canView,
    /** その機能を編集できるか。 */
    canEdit: (code) => !!session.features?.[code]?.canEdit,
  };
  next();
});

/** 指定した機能を参照できることを求める。 */
export function requireView(featureCode) {
  return handler(async (req, res, next) => {
    if (!req.ctx?.canView(featureCode)) {
      throw new BusinessError('この機能を参照する権限がありません。', 403);
    }
    next();
  });
}

/** 指定した機能を編集できることを求める。 */
export function requireEdit(featureCode) {
  return handler(async (req, res, next) => {
    if (!req.ctx?.canEdit(featureCode)) {
      throw new BusinessError('この機能を編集する権限がありません。', 403);
    }
    next();
  });
}

/** 管理者であることを求める。 */
export const requireAdmin = handler(async (req, res, next) => {
  if (req.ctx?.user?.roleCode !== 'ADMIN') {
    throw new BusinessError('この操作はシステム管理者だけが行えます。', 403);
  }
  next();
});

/** クエリ文字列から数値。無ければ既定値。 */
export function qNum(req, name, fallback = null) {
  const v = req.query?.[name];
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** クエリ文字列から文字列。空なら null。 */
export function qStr(req, name, fallback = null) {
  const v = req.query?.[name];
  if (v === undefined || v === null || v === '') return fallback;
  return String(v);
}

/** クエリ文字列から真偽値。 */
export function qBool(req, name, fallback = false) {
  const v = req.query?.[name];
  if (v === undefined || v === null || v === '') return fallback;
  return v === '1' || v === 'true' || v === true;
}

/** 本体から整数。無ければ null。 */
export function bInt(body, name) {
  const v = body?.[name];
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/** 本体から数値。無ければ 0。 */
export function bNum(body, name, fallback = 0) {
  const v = body?.[name];
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** 本体から文字列。空なら null。 */
export function bStr(body, name, fallback = null) {
  const v = body?.[name];
  if (v === undefined || v === null) return fallback;
  const s = String(v).trim();
  return s === '' ? fallback : s;
}

/** 本体から真偽値。 */
export function bBool(body, name, fallback = false) {
  const v = body?.[name];
  if (v === undefined || v === null || v === '') return fallback;
  return v === true || v === 1 || v === '1' || v === 'true';
}
