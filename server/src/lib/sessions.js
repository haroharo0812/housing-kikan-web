/**
 * ログイン状態の保持。
 *
 * ブラウザには推測できない ID だけを httpOnly の Cookie で渡し、
 * 中身 (利用者・権限) はサーバー側に置く。
 * ブラウザ側に権限を持たせると書き換えられるため、判定は必ずサーバーで行う。
 *
 * サーバーを再起動するとログインし直しになる。
 * 業務データは SQL Server にあるため、失われるのはログイン状態だけ。
 */

import { randomBytes } from 'node:crypto';
import { config } from '../config.js';

const store = new Map();
const LIFETIME_MS = Math.max(1, Number(config.sessionHours) || 12) * 3_600_000;

export const COOKIE_NAME = 'housing_sid';

/** 新しいログイン状態を作る。features は機能コードごとの参照・編集可否。 */
export function create({ user, features }) {
  const id = randomBytes(32).toString('base64url');
  store.set(id, {
    id,
    user,
    features,
    createdAt: Date.now(),
    touchedAt: Date.now(),
  });
  sweep();
  return id;
}

/** Cookie の値から取り出す。期限切れなら null。 */
export function get(id) {
  if (!id) return null;
  const s = store.get(id);
  if (!s) return null;

  if (Date.now() - s.touchedAt > LIFETIME_MS) {
    store.delete(id);
    return null;
  }

  s.touchedAt = Date.now();
  return s;
}

/** 利用者の情報を入れ直す (権限や所属が変わったとき)。 */
export function setUser(id, user) {
  const s = store.get(id);
  if (s) s.user = user;
}

export function destroy(id) {
  if (id) store.delete(id);
}

/** 期限切れを片付ける。 */
function sweep() {
  const limit = Date.now() - LIFETIME_MS;
  for (const [id, s] of store) {
    if (s.touchedAt < limit) store.delete(id);
  }
}

/** Cookie に付ける属性。 */
export function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: LIFETIME_MS,
    secure: !!config.trustProxy,
  };
}

/** いま保持しているログイン状態の数。監視用。 */
export function count() {
  return store.size;
}
