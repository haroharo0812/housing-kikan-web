/**
 * ④ 高齢者施設管理事業。
 * 施設・居室 → 入居者 → 入居契約 → 介護サービス利用 → 月次請求 → 職員シフト。
 */

import { Router } from 'express';
import { handler, qBool, qNum, qStr, requireEdit, requireView } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import * as care from '../services/care.js';
import * as master from '../services/master.js';
import * as audit from '../services/audit.js';

export const router = Router();

/*================ 施設・居室 ================*/

router.get('/facilities', requireView('FACILITY'), handler(async (req, res) => {
  res.json(await care.facilities(qBool(req, 'activeOnly', true)));
}));

router.get('/occupancy', requireView('FACILITY'), handler(async (req, res) => {
  res.json(await care.occupancy());
}));

router.post('/facilities', requireEdit('FACILITY'), handler(async (req, res) => {
  const id = await care.saveFacility(req.body);
  await audit.log(req.ctx.user, req.body.facilityId ? 'UPDATE' : 'CREATE',
    { feature: 'FACILITY', targetType: 'FACILITY', targetId: id, detail: req.body.facilityName });
  res.json({ facilityId: id });
}));

router.get('/rooms', requireView('FACILITY'), handler(async (req, res) => {
  res.json(await care.rooms({ facilityId: qNum(req, 'facilityId'), status: qStr(req, 'status') }));
}));

router.post('/rooms', requireEdit('FACILITY'), handler(async (req, res) => {
  const id = await care.saveRoom(req.body);
  await audit.log(req.ctx.user, req.body.roomId ? 'UPDATE' : 'CREATE',
    { feature: 'FACILITY', targetType: 'CARE_ROOM', targetId: id });
  res.json({ roomId: id });
}));

/*================ 入居者 ================*/

router.get('/residents', requireView('RESIDENT'), handler(async (req, res) => {
  res.json(await care.residents({
    status: qStr(req, 'status'), careLevel: qStr(req, 'careLevel'), keyword: qStr(req, 'keyword'),
  }));
}));

router.get('/residents/:id', requireView('RESIDENT'), handler(async (req, res) => {
  const resident = await care.getResident(Number(req.params.id));
  if (!resident) throw new BusinessError('入居者が見つかりません。', 404);
  res.json(resident);
}));

router.post('/residents', requireEdit('RESIDENT'), handler(async (req, res) => {
  const id = await care.saveResident(req.body);
  await audit.log(req.ctx.user, req.body.residentId ? 'UPDATE' : 'CREATE',
    { feature: 'RESIDENT', targetType: 'RESIDENT', targetId: id, detail: req.body.residentName });
  res.json({ residentId: id });
}));

/*================ 入居契約 ================*/

router.get('/contracts', requireView('CARE_CONTRACT'), handler(async (req, res) => {
  res.json(await care.contracts({
    status: qStr(req, 'status'), facilityId: qNum(req, 'facilityId'), keyword: qStr(req, 'keyword'),
  }));
}));

router.get('/contracts/:id', requireView('CARE_CONTRACT'), handler(async (req, res) => {
  const contract = await care.getContract(Number(req.params.id));
  if (!contract) throw new BusinessError('入居契約が見つかりません。', 404);
  res.json(contract);
}));

router.post('/contracts', requireEdit('CARE_CONTRACT'), handler(async (req, res) => {
  const id = await care.saveContract(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.contractId ? 'UPDATE' : 'CREATE',
    { feature: 'CARE_CONTRACT', targetType: 'CARE', targetId: id });
  res.json({ contractId: id });
}));

router.post('/contracts/:id/submit', requireEdit('CARE_CONTRACT'), handler(async (req, res) => {
  const result = await care.submitContract(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'SUBMIT',
    { feature: 'CARE_CONTRACT', targetType: 'CARE', targetId: Number(req.params.id) });
  res.json(result);
}));

router.post('/contracts/:id/move-out', requireEdit('CARE_CONTRACT'), handler(async (req, res) => {
  await care.moveOut(Number(req.params.id), req.body?.moveOutDate ?? null,
    req.body?.residentStatus ?? 'LEFT');
  await audit.log(req.ctx.user, 'MOVE_OUT',
    { feature: 'CARE_CONTRACT', targetType: 'CARE', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/*================ 介護サービス利用 ================*/

router.get('/usages', requireView('CARE_USAGE'), handler(async (req, res) => {
  res.json(await care.usages({
    billingYm: qStr(req, 'billingYm'), contractId: qNum(req, 'contractId'),
  }));
}));

/** 1 回分の利用を記録する。自己負担額は負担割合から求める。 */
router.post('/usages', requireEdit('CARE_USAGE'), handler(async (req, res) => {
  const result = await care.registerUsage({
    contractId: Number(req.body?.contractId),
    careServiceId: Number(req.body?.careServiceId),
    usageDate: req.body?.usageDate ?? null,
    quantity: Number(req.body?.quantity ?? 1),
    staffUserId: req.body?.staffUserId ?? req.ctx.user.userId,
    note: req.body?.note ?? null,
  });
  res.json({ usageId: result.usageId, amount: result.amount });
}));

router.delete('/usages/:id', requireEdit('CARE_USAGE'), handler(async (req, res) => {
  await care.deleteUsage(Number(req.params.id));
  res.json({ ok: true });
}));

/** 自己負担額の試算。画面で入力中に出す。 */
router.get('/usages/copay', requireView('CARE_USAGE'), handler(async (req, res) => {
  const services = await master.careServices();
  const service = services.find((s) => s.careServiceId === qNum(req, 'careServiceId'));
  if (!service) throw new BusinessError('サービスが見つかりません。', 404);
  res.json({ copay: master.calcCopay(service, qNum(req, 'copayRate', 0.1)) });
}));

/*================ 月次請求 ================*/

router.post('/invoices', requireEdit('CARE_BILLING'), handler(async (req, res) => {
  const created = await care.createMonthlyInvoices(
    req.body?.billingYm, req.body?.invoiceDate, req.ctx.user.userId);
  await audit.log(req.ctx.user, 'CREATE_INVOICES',
    { feature: 'CARE_BILLING', detail: `${req.body?.billingYm} ${created} 件` });
  res.json({ created });
}));

/*================ 職員シフト ================*/

router.get('/shifts', requireView('SHIFT'), handler(async (req, res) => {
  res.json(await care.shifts(qNum(req, 'facilityId'), qStr(req, 'from'), qStr(req, 'to')));
}));

router.post('/shifts', requireEdit('SHIFT'), handler(async (req, res) => {
  const id = await care.saveShift(req.body);
  res.json({ shiftId: id });
}));

router.delete('/shifts/:id', requireEdit('SHIFT'), handler(async (req, res) => {
  await care.deleteShift(Number(req.params.id));
  res.json({ ok: true });
}));
