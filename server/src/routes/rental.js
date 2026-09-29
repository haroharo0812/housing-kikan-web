/**
 * ③ 賃貸事業。
 * 物件・部屋 → 入居申込・審査 → 賃貸借契約 → 月次賃料請求 → 解約・敷金精算。
 */

import { Router } from 'express';
import { handler, qBool, qNum, qStr, requireEdit, requireView } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import * as rental from '../services/rental.js';
import * as audit from '../services/audit.js';

export const router = Router();

/*================ 物件・部屋 ================*/

router.get('/buildings', requireView('BUILDING'), handler(async (req, res) => {
  res.json(await rental.buildings(qBool(req, 'activeOnly', true)));
}));

router.get('/occupancy', requireView('BUILDING'), handler(async (req, res) => {
  res.json(await rental.occupancy());
}));

router.post('/buildings', requireEdit('BUILDING'), handler(async (req, res) => {
  const id = await rental.saveBuilding(req.body);
  await audit.log(req.ctx.user, req.body.buildingId ? 'UPDATE' : 'CREATE',
    { feature: 'BUILDING', targetType: 'BUILDING', targetId: id, detail: req.body.buildingName });
  res.json({ buildingId: id });
}));

router.get('/rooms', requireView('BUILDING'), handler(async (req, res) => {
  res.json(await rental.rooms({ buildingId: qNum(req, 'buildingId'), status: qStr(req, 'status') }));
}));

router.post('/rooms', requireEdit('BUILDING'), handler(async (req, res) => {
  const id = await rental.saveRoom(req.body);
  await audit.log(req.ctx.user, req.body.roomId ? 'UPDATE' : 'CREATE',
    { feature: 'BUILDING', targetType: 'ROOM', targetId: id });
  res.json({ roomId: id });
}));

/*================ 入居申込・審査 ================*/

router.get('/applications', requireView('RENTAL_APP'), handler(async (req, res) => {
  res.json(await rental.applications({
    screeningResult: qStr(req, 'screeningResult'), buildingId: qNum(req, 'buildingId'),
  }));
}));

router.post('/applications', requireEdit('RENTAL_APP'), handler(async (req, res) => {
  const id = await rental.saveApplication(req.body);
  await audit.log(req.ctx.user, req.body.applicationId ? 'UPDATE' : 'CREATE',
    { feature: 'RENTAL_APP', targetType: 'APPLICATION', targetId: id });
  res.json({ applicationId: id });
}));

/** 審査の結果を登録する。可決なら部屋を押さえる。 */
router.post('/applications/:id/screen', requireEdit('RENTAL_APP'), handler(async (req, res) => {
  await rental.screen(Number(req.params.id), req.body?.passed === true,
    req.body?.note ?? null, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body?.passed ? 'SCREEN_PASS' : 'SCREEN_REJECT',
    { feature: 'RENTAL_APP', targetType: 'APPLICATION', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/** 可決した申込から賃貸借契約を起こす。 */
router.post('/applications/:id/to-lease', requireEdit('LEASE'), handler(async (req, res) => {
  const leaseId = await rental.createLeaseFromApplication(
    Number(req.params.id), req.body ?? {}, req.ctx.user.userId);
  await audit.log(req.ctx.user, 'CREATE',
    { feature: 'LEASE', targetType: 'LEASE', targetId: leaseId });
  res.json({ leaseId });
}));

/*================ 賃貸借契約 ================*/

router.get('/leases', requireView('LEASE'), handler(async (req, res) => {
  res.json(await rental.leases({
    status: qStr(req, 'status'),
    buildingId: qNum(req, 'buildingId'),
    keyword: qStr(req, 'keyword'),
    renewalDue: qBool(req, 'renewalDue', false),
  }));
}));

router.get('/leases/:id', requireView('LEASE'), handler(async (req, res) => {
  const lease = await rental.getLease(Number(req.params.id));
  if (!lease) throw new BusinessError('契約が見つかりません。', 404);
  res.json(lease);
}));

router.post('/leases', requireEdit('LEASE'), handler(async (req, res) => {
  const id = await rental.saveLease(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.leaseId ? 'UPDATE' : 'CREATE',
    { feature: 'LEASE', targetType: 'LEASE', targetId: id });
  res.json({ leaseId: id });
}));

router.post('/leases/:id/submit', requireEdit('LEASE'), handler(async (req, res) => {
  const result = await rental.submitLease(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'SUBMIT',
    { feature: 'LEASE', targetType: 'LEASE', targetId: Number(req.params.id) });
  res.json(result);
}));

router.post('/leases/:id/renew', requireEdit('LEASE'), handler(async (req, res) => {
  await rental.renew(Number(req.params.id), Number(req.body?.months ?? 24));
  await audit.log(req.ctx.user, 'RENEW',
    { feature: 'LEASE', targetType: 'LEASE', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/*================ 月次賃料請求 ================*/

router.get('/billings', requireView('LEASE_BILLING'), handler(async (req, res) => {
  res.json(await rental.billings({
    billingYm: qStr(req, 'billingYm'), buildingId: qNum(req, 'buildingId'),
  }));
}));

router.post('/billings', requireEdit('LEASE_BILLING'), handler(async (req, res) => {
  const created = await rental.createMonthlyBillings(
    req.body?.billingYm, req.body?.invoiceDate, req.ctx.user.userId);
  await audit.log(req.ctx.user, 'CREATE_BILLINGS',
    { feature: 'LEASE_BILLING', detail: `${req.body?.billingYm} ${created} 件` });
  res.json({ created });
}));

/*================ 解約・敷金精算 ================*/

router.get('/terminations', requireView('TERMINATION'), handler(async (req, res) => {
  res.json(await rental.terminations(qStr(req, 'status')));
}));

router.post('/terminations', requireEdit('TERMINATION'), handler(async (req, res) => {
  const id = await rental.registerTermination(req.body);
  await audit.log(req.ctx.user, req.body.terminationId ? 'UPDATE' : 'CREATE',
    { feature: 'TERMINATION', targetType: 'TERMINATION', targetId: id });
  res.json({ terminationId: id });
}));

/** 退去立会い済みにする。部屋は空室に戻る。 */
router.post('/terminations/:id/move-out', requireEdit('TERMINATION'), handler(async (req, res) => {
  await rental.completeMoveOut(Number(req.params.id));
  await audit.log(req.ctx.user, 'MOVE_OUT',
    { feature: 'TERMINATION', targetType: 'TERMINATION', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/** 敷金を精算する。返還額があれば支払、追加請求があれば請求を起こす。 */
router.post('/terminations/:id/settle', requireEdit('TERMINATION'), handler(async (req, res) => {
  const result = await rental.settleDeposit(Number(req.params.id), req.body?.settledDate ?? null);
  await audit.log(req.ctx.user, 'SETTLE_DEPOSIT',
    { feature: 'TERMINATION', targetType: 'TERMINATION', targetId: Number(req.params.id) });
  res.json(result ?? { ok: true });
}));
