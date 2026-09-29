/**
 * マスタ。取引先・商品・利用者・部門・勘定科目と、参照専用の小さなマスタ。
 * コード表 (m_* に持たない固定値) もここから配る。
 */

import { Router } from 'express';
import { handler, qBool, qStr, requireEdit, requireView } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import { codes, STANDARD_CHECK_PARTS } from '../lib/codes.js';
import * as master from '../services/master.js';
import * as housing from '../services/housing.js';
import * as auth from '../services/auth.js';
import * as audit from '../services/audit.js';

export const router = Router();

/*================ 参照だけの共通データ ================*/

/** 画面の選択肢に使う一式。起動直後に 1 回だけ読む。 */
router.get('/bootstrap', handler(async (req, res) => {
  const [segments, departments, users, accounts, taxClasses, items,
    warrantyTypes, inspectionPlans, careServices, partners, subdivisions] = await Promise.all([
    master.segments(), master.departments(), master.users(true), master.accounts(),
    master.taxClasses(), master.items(), master.warrantyTypes(),
    master.inspectionPlans(), master.careServices(),
    master.partners(), housing.subdivisions(),
  ]);

  res.json({
    segments, departments, users, accounts, taxClasses, items,
    warrantyTypes, inspectionPlans, careServices, partners, subdivisions,
    codes, standardCheckParts: STANDARD_CHECK_PARTS,
  });
}));

router.get('/segments', handler(async (req, res) => res.json(await master.segments())));
router.get('/accounts', handler(async (req, res) => res.json(await master.accounts())));
router.get('/tax-classes', handler(async (req, res) => res.json(await master.taxClasses())));
router.get('/warranty-types', handler(async (req, res) => res.json(await master.warrantyTypes())));
router.get('/inspection-plans', handler(async (req, res) => res.json(await master.inspectionPlans())));
router.get('/care-services', handler(async (req, res) => res.json(await master.careServices())));
router.get('/system-config', handler(async (req, res) => res.json(await master.systemConfig())));

/*================ 取引先 ================*/

router.get('/partners', requireView('M_PARTNER'), handler(async (req, res) => {
  res.json(await master.partners({
    partnerType: qStr(req, 'partnerType'),
    keyword: qStr(req, 'keyword'),
    activeOnly: qBool(req, 'activeOnly', true),
  }));
}));

router.get('/partners/next-code', requireView('M_PARTNER'), handler(async (req, res) => {
  res.json({ partnerCode: await master.nextPartnerCode(qStr(req, 'partnerType', 'CUSTOMER')) });
}));

router.get('/partners/:id', requireView('M_PARTNER'), handler(async (req, res) => {
  const partner = await master.getPartner(Number(req.params.id));
  if (!partner) throw new BusinessError('取引先が見つかりません。', 404);
  res.json(partner);
}));

router.post('/partners', requireEdit('M_PARTNER'), handler(async (req, res) => {
  const id = await master.savePartner(req.body);
  await audit.log(req.ctx.user, req.body.partnerId ? 'UPDATE' : 'CREATE',
    { feature: 'M_PARTNER', targetType: 'PARTNER', targetId: id, detail: req.body.partnerName });
  res.json({ partnerId: id });
}));

/*================ 商品 ================*/

router.get('/items', requireView('M_ITEM'), handler(async (req, res) => {
  res.json(await master.items({
    category: qStr(req, 'category'),
    segmentCode: qStr(req, 'segmentCode'),
    activeOnly: qBool(req, 'activeOnly', true),
  }));
}));

router.post('/items', requireEdit('M_ITEM'), handler(async (req, res) => {
  const id = await master.saveItem(req.body);
  await audit.log(req.ctx.user, req.body.itemId ? 'UPDATE' : 'CREATE',
    { feature: 'M_ITEM', targetType: 'ITEM', targetId: id, detail: req.body.itemName });
  res.json({ itemId: id });
}));

/*================ 利用者 ================*/

router.get('/users', requireView('M_USER'), handler(async (req, res) => {
  res.json(await master.users(qBool(req, 'activeOnly', false)));
}));

router.post('/users', requireEdit('M_USER'), handler(async (req, res) => {
  const id = await master.saveUser(req.body, req.body.initialPassword ?? null);
  await audit.log(req.ctx.user, req.body.userId ? 'UPDATE' : 'CREATE',
    { feature: 'M_USER', targetType: 'USER', targetId: id, detail: req.body.loginId });
  res.json({ userId: id });
}));

/** 管理者によるパスワード初期化。現在のパスワードは要らない。 */
router.post('/users/:id/reset-password', requireEdit('M_USER'), handler(async (req, res) => {
  const userId = Number(req.params.id);
  await auth.resetPassword(userId, req.body?.newPassword ?? '');
  await audit.log(req.ctx.user, 'RESET_PASSWORD',
    { feature: 'M_USER', targetType: 'USER', targetId: userId });
  res.json({ ok: true });
}));

/*================ 部門 ================*/

router.get('/departments', handler(async (req, res) => {
  res.json(await master.departments(qBool(req, 'activeOnly', true)));
}));

router.post('/departments', requireEdit('M_DEPARTMENT'), handler(async (req, res) => {
  const id = await master.saveDepartment(req.body);
  await audit.log(req.ctx.user, req.body.departmentId ? 'UPDATE' : 'CREATE',
    { feature: 'M_DEPARTMENT', targetType: 'DEPARTMENT', targetId: id, detail: req.body.departmentName });
  res.json({ departmentId: id });
}));

/*================ 監査ログ ================*/

router.get('/audit', requireView('AUDIT'), handler(async (req, res) => {
  res.json(await audit.search({
    from: qStr(req, 'from'),
    to: qStr(req, 'to'),
    loginId: qStr(req, 'loginId'),
    action: qStr(req, 'action'),
    max: Number(qStr(req, 'max', '500')),
  }));
}));
