/**
 * ⑤ アフター定期メンテナンス事業。
 * 引渡し物件台帳 → 保証 → 定期点検 → 不具合受付 → 補修工事。
 */

import { Router } from 'express';
import { handler, qBool, qNum, qStr, requireEdit, requireView } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import { STANDARD_CHECK_PARTS } from '../lib/codes.js';
import * as after from '../services/after.js';
import * as audit from '../services/audit.js';

export const router = Router();

/*================ 引渡し物件台帳 ================*/

router.get('/properties', requireView('PROPERTY'), handler(async (req, res) => {
  res.json(await after.properties({
    keyword: qStr(req, 'keyword'), activeOnly: qBool(req, 'activeOnly', true),
  }));
}));

router.get('/properties/:id', requireView('PROPERTY'), handler(async (req, res) => {
  const property = await after.getProperty(Number(req.params.id));
  if (!property) throw new BusinessError('物件が見つかりません。', 404);
  res.json({
    property,
    warranties: await after.warranties(property.propertyId),
    inspections: await after.inspections({ propertyId: property.propertyId }),
    defects: await after.defects({ propertyId: property.propertyId }),
  });
}));

router.post('/properties', requireEdit('PROPERTY'), handler(async (req, res) => {
  const id = await after.saveProperty(req.body);
  await audit.log(req.ctx.user, req.body.propertyId ? 'UPDATE' : 'CREATE',
    { feature: 'PROPERTY', targetType: 'PROPERTY', targetId: id, detail: req.body.propertyName });
  res.json({ propertyId: id });
}));

/*================ 保証 ================*/

router.get('/warranties', requireView('WARRANTY'), handler(async (req, res) => {
  const propertyId = qNum(req, 'propertyId');
  if (!propertyId) throw new BusinessError('物件を選んでください。');
  res.json(await after.warranties(propertyId));
}));

/** 標準の保証を付ける。既にあるものは作らない。 */
router.post('/warranties', requireEdit('WARRANTY'), handler(async (req, res) => {
  const created = await after.createWarranties(Number(req.body?.propertyId));
  await audit.log(req.ctx.user, 'CREATE_WARRANTIES',
    { feature: 'WARRANTY', targetType: 'PROPERTY', targetId: Number(req.body?.propertyId), detail: `${created} 件` });
  res.json({ created });
}));

/*================ 定期点検 ================*/

router.get('/inspections', requireView('INSPECTION'), handler(async (req, res) => {
  res.json(await after.inspections({
    status: qStr(req, 'status'),
    from: qStr(req, 'from'),
    to: qStr(req, 'to'),
    propertyId: qNum(req, 'propertyId'),
    overdueOnly: qBool(req, 'overdueOnly', false),
  }));
}));

/** 点検票の標準的な確認部位。画面の初期行に使う。 */
router.get('/inspections/check-parts', requireView('INSPECTION'), handler(async (req, res) => {
  res.json(STANDARD_CHECK_PARTS);
}));

router.get('/inspections/:id', requireView('INSPECTION'), handler(async (req, res) => {
  const inspection = await after.getInspection(Number(req.params.id));
  if (!inspection) throw new BusinessError('点検が見つかりません。', 404);
  res.json(inspection);
}));

/** 引渡し日を起点に点検予定を作る。物件を指定しなければ全物件が対象。 */
router.post('/inspections/schedule', requireEdit('INSPECTION'), handler(async (req, res) => {
  const propertyId = req.body?.propertyId ? Number(req.body.propertyId) : null;
  const created = propertyId
    ? await after.generateInspectionSchedule(propertyId)
    : await after.generateAllInspectionSchedules();

  await audit.log(req.ctx.user, 'GENERATE_INSPECTIONS',
    { feature: 'INSPECTION', targetType: 'PROPERTY', targetId: propertyId, detail: `${created} 件` });
  res.json({ created });
}));

/** 訪問日程が決まったとき。 */
router.post('/inspections/:id/contact', requireEdit('INSPECTION'), handler(async (req, res) => {
  await after.setContacted(Number(req.params.id), req.body?.scheduledDate ?? null,
    req.body?.staffUserId ?? req.ctx.user.userId);
  await audit.log(req.ctx.user, 'CONTACT',
    { feature: 'INSPECTION', targetType: 'INSPECTION', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/** 点検の実施を記録する。有償点検ならここで請求も起きる。 */
router.post('/inspections/:id/complete', requireEdit('INSPECTION'), handler(async (req, res) => {
  const result = await after.completeInspection(Number(req.params.id), {
    actualDate: req.body?.actualDate ?? null,
    staffUserId: req.body?.staffUserId ?? req.ctx.user.userId,
    items: req.body?.items ?? [],
    summary: req.body?.summary ?? null,
    billingUserId: req.ctx.user.userId,
  });
  await audit.log(req.ctx.user, 'COMPLETE',
    { feature: 'INSPECTION', targetType: 'INSPECTION', targetId: Number(req.params.id), detail: JSON.stringify(result) });
  res.json(result);
}));

/*================ 不具合受付 ================*/

router.get('/defects', requireView('DEFECT'), handler(async (req, res) => {
  res.json(await after.defects({
    status: qStr(req, 'status'),
    propertyId: qNum(req, 'propertyId'),
    openOnly: qBool(req, 'openOnly', false),
    keyword: qStr(req, 'keyword'),
  }));
}));

router.get('/defects/:id', requireView('DEFECT'), handler(async (req, res) => {
  const defect = await after.getDefect(Number(req.params.id));
  if (!defect) throw new BusinessError('不具合が見つかりません。', 404);
  res.json(defect);
}));

router.post('/defects', requireEdit('DEFECT'), handler(async (req, res) => {
  const id = await after.registerDefect({ ...req.body, receivedBy: req.body?.receivedBy ?? req.ctx.user.userId });
  await audit.log(req.ctx.user, req.body.defectId ? 'UPDATE' : 'CREATE',
    { feature: 'DEFECT', targetType: 'DEFECT', targetId: id, detail: req.body.description });
  res.json({ defectId: id });
}));

router.post('/defects/:id/close', requireEdit('DEFECT'), handler(async (req, res) => {
  await after.closeDefect(Number(req.params.id), req.body?.closedDate ?? null);
  await audit.log(req.ctx.user, 'CLOSE',
    { feature: 'DEFECT', targetType: 'DEFECT', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/*================ 補修工事 ================*/

router.get('/repairs', requireView('REPAIR'), handler(async (req, res) => {
  res.json(await after.repairs({
    status: qStr(req, 'status'),
    propertyId: qNum(req, 'propertyId'),
    openOnly: qBool(req, 'openOnly', false),
  }));
}));

router.get('/repairs/:id', requireView('REPAIR'), handler(async (req, res) => {
  const repair = await after.getRepair(Number(req.params.id));
  if (!repair) throw new BusinessError('補修工事が見つかりません。', 404);
  res.json(repair);
}));

router.post('/repairs', requireEdit('REPAIR'), handler(async (req, res) => {
  const id = await after.saveRepair(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.repairOrderId ? 'UPDATE' : 'CREATE',
    { feature: 'REPAIR', targetType: 'REPAIR', targetId: id });
  res.json({ repairOrderId: id });
}));

router.post('/repairs/:id/submit', requireEdit('REPAIR'), handler(async (req, res) => {
  const result = await after.submitRepair(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'SUBMIT',
    { feature: 'REPAIR', targetType: 'REPAIR', targetId: Number(req.params.id) });
  res.json(result);
}));

/** 完了を記録する。元の不具合も完了になり、有償なら請求が起きる。 */
router.post('/repairs/:id/complete', requireEdit('REPAIR'), handler(async (req, res) => {
  const invoiceId = await after.completeRepair(
    Number(req.params.id), req.body?.completedDate ?? null,
    Number(req.body?.costAmount ?? 0), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'COMPLETE',
    { feature: 'REPAIR', targetType: 'REPAIR', targetId: Number(req.params.id), detail: `INVOICE=${invoiceId ?? '-'}` });
  res.json({ invoiceId });
}));
