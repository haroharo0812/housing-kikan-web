/**
 * ダッシュボード。5 事業の状況を 1 回の呼び出しで返す。
 */

import { Router } from 'express';
import { handler, qNum, requireView } from '../lib/http.js';
import * as dashboard from '../services/dashboard.js';

export const router = Router();

router.get('/', requireView('DASHBOARD'), handler(async (req, res) => {
  res.json(await dashboard.summary(req.ctx.user));
}));

router.get('/todos', requireView('DASHBOARD'), handler(async (req, res) => {
  res.json(await dashboard.todos(req.ctx.user.userId, req.ctx.user.roleCode, qNum(req, 'limit', 100)));
}));

router.get('/kpis', requireView('DASHBOARD'), handler(async (req, res) => {
  res.json(await dashboard.kpis());
}));
