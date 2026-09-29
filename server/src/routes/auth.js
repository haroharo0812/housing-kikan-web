/**
 * ログイン・ログアウトと、自分自身に関する操作。
 *
 * ブラウザには利用者と権限を返すが、それは画面の出し分けのため。
 * 実際の可否は毎回サーバーで判定する。
 */

import { Router } from 'express';
import * as sessions from '../lib/sessions.js';
import { bStr, handler, requireLogin } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import * as auth from '../services/auth.js';
import * as audit from '../services/audit.js';
import * as master from '../services/master.js';
import { describeConnection } from '../config.js';

export const router = Router();

/** いまのログイン状態。画面はまずここを見る。 */
router.get('/session', handler(async (req, res) => {
  const session = sessions.get(req.cookies?.[sessions.COOKIE_NAME]);
  if (!session) {
    res.json({ loggedIn: false, connection: describeConnection() });
    return;
  }
  res.json({
    loggedIn: true,
    user: session.user,
    features: session.features,
    connection: describeConnection(),
    systemConfig: await master.systemConfig(),
  });
}));

router.post('/login', handler(async (req, res) => {
  const loginId = bStr(req.body, 'loginId');
  const plainPassword = bStr(req.body, 'password');

  const result = await auth.login(loginId, plainPassword);
  if (!result.ok) {
    await audit.log({ userId: null, loginId: loginId ?? '(未入力)', userName: '' },
      'LOGIN_FAILED', { detail: result.error });
    res.status(401).json({ error: result.error });
    return;
  }

  const id = sessions.create({ user: result.user, features: result.features });
  res.cookie(sessions.COOKIE_NAME, id, sessions.cookieOptions());
  await audit.log(result.user, 'LOGIN');

  res.json({
    loggedIn: true,
    user: result.user,
    features: result.features,
    connection: describeConnection(),
    systemConfig: await master.systemConfig(),
  });
}));

router.post('/logout', handler(async (req, res) => {
  const id = req.cookies?.[sessions.COOKIE_NAME];
  const session = sessions.get(id);
  if (session) await audit.log(session.user, 'LOGOUT');

  sessions.destroy(id);
  res.clearCookie(sessions.COOKIE_NAME, { path: '/' });
  res.json({ loggedIn: false });
}));

/** 自分のパスワードを変える。 */
router.post('/password', requireLogin, handler(async (req, res) => {
  const current = bStr(req.body, 'currentPassword');
  const next = bStr(req.body, 'newPassword');
  if (!current || !next) throw new BusinessError('現在のパスワードと新しいパスワードを入力してください。');

  await auth.changePassword(req.ctx.user.userId, current, next);
  await audit.log(req.ctx.user, 'CHANGE_PASSWORD');
  res.json({ ok: true });
}));
