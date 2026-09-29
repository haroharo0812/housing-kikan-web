/**
 * ① 戸建住宅販売事業。
 * 用地仕入 → 分譲地 → 区画 → 見込客 → 売買契約 → 工事 → 引渡し。
 */

import { Router } from 'express';
import { handler, qNum, qStr, requireEdit, requireView } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import * as housing from '../services/housing.js';
import * as contracts from '../services/contracts.js';
import * as construction from '../services/construction.js';
import * as after from '../services/after.js';
import * as audit from '../services/audit.js';

export const router = Router();

/*================ 用地仕入 ================*/

router.get('/lands', requireView('LAND'), handler(async (req, res) => {
  res.json(await housing.lands(qStr(req, 'status')));
}));

router.post('/lands', requireEdit('LAND'), handler(async (req, res) => {
  const id = await housing.saveLand(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.landId ? 'UPDATE' : 'CREATE',
    { feature: 'LAND', targetType: 'LAND', targetId: id, detail: req.body.landName });
  res.json({ landId: id });
}));

/** 用地の取得原価を、面積の割合で各区画へ配賦する。 */
router.post('/lands/:id/allocate', requireEdit('LAND'), handler(async (req, res) => {
  const allocated = await housing.allocateLandCost(Number(req.params.id));
  await audit.log(req.ctx.user, 'ALLOCATE_LAND_COST',
    { feature: 'LAND', targetType: 'LAND', targetId: Number(req.params.id), detail: `${allocated} 区画` });
  res.json({ allocated });
}));

/*================ 分譲地 ================*/

router.get('/subdivisions', requireView('SUBDIVISION'), handler(async (req, res) => {
  res.json(await housing.subdivisions(qStr(req, 'status')));
}));

router.post('/subdivisions', requireEdit('SUBDIVISION'), handler(async (req, res) => {
  const id = await housing.saveSubdivision(req.body);
  await audit.log(req.ctx.user, req.body.subdivisionId ? 'UPDATE' : 'CREATE',
    { feature: 'SUBDIVISION', targetType: 'SUBDIVISION', targetId: id, detail: req.body.subdivisionName });
  res.json({ subdivisionId: id });
}));

/*================ 区画 ================*/

router.get('/lots', requireView('LOT'), handler(async (req, res) => {
  res.json(await housing.lots({
    subdivisionId: qNum(req, 'subdivisionId'),
    status: qStr(req, 'status'),
    saleType: qStr(req, 'saleType'),
    keyword: qStr(req, 'keyword'),
  }));
}));

router.get('/lots/profit', requireView('LOT'), handler(async (req, res) => {
  res.json(await housing.lotProfits(qNum(req, 'subdivisionId')));
}));

router.get('/lots/:id', requireView('LOT'), handler(async (req, res) => {
  const lot = await housing.getLot(Number(req.params.id));
  if (!lot) throw new BusinessError('区画が見つかりません。', 404);
  res.json(lot);
}));

router.post('/lots', requireEdit('LOT'), handler(async (req, res) => {
  const id = await housing.saveLot(req.body);
  await audit.log(req.ctx.user, req.body.lotId ? 'UPDATE' : 'CREATE',
    { feature: 'LOT', targetType: 'LOT', targetId: id, detail: req.body.lotName });
  res.json({ lotId: id });
}));

/*================ 見込客・商談 ================*/

router.get('/leads', requireView('LEAD'), handler(async (req, res) => {
  res.json(await housing.leads({
    status: qStr(req, 'status'),
    salesUserId: qNum(req, 'salesUserId'),
    keyword: qStr(req, 'keyword'),
  }));
}));

router.get('/leads/conversion', requireView('LEAD'), handler(async (req, res) => {
  res.json(await housing.leadConversion());
}));

router.post('/leads', requireEdit('LEAD'), handler(async (req, res) => {
  const id = await housing.saveLead(req.body);
  await audit.log(req.ctx.user, req.body.leadId ? 'UPDATE' : 'CREATE',
    { feature: 'LEAD', targetType: 'LEAD', targetId: id, detail: req.body.customerName });
  res.json({ leadId: id });
}));

router.get('/visits', requireView('LEAD'), handler(async (req, res) => {
  res.json(await housing.visits({
    leadId: qNum(req, 'leadId'), from: qStr(req, 'from'), to: qStr(req, 'to'),
  }));
}));

router.post('/visits', requireEdit('LEAD'), handler(async (req, res) => {
  const id = await housing.saveVisit(req.body);
  res.json({ visitId: id });
}));

/*================ 売買契約 ================*/

router.get('/contracts', requireView('SALES_CONTRACT'), handler(async (req, res) => {
  res.json(await contracts.search({
    status: qStr(req, 'status'),
    salesUserId: qNum(req, 'salesUserId'),
    keyword: qStr(req, 'keyword'),
    from: qStr(req, 'from'),
    to: qStr(req, 'to'),
  }));
}));

/** 入力中の金額から、消費税と合計を計算して返す (保存はしない)。 */
router.post('/contracts/calc', requireView('SALES_CONTRACT'), handler(async (req, res) => {
  res.json(contracts.calcAmounts(req.body));
}));

router.get('/contracts/:id', requireView('SALES_CONTRACT'), handler(async (req, res) => {
  const contract = await contracts.get(Number(req.params.id));
  if (!contract) throw new BusinessError('契約が見つかりません。', 404);
  res.json(contract);
}));

router.post('/contracts', requireEdit('SALES_CONTRACT'), handler(async (req, res) => {
  const id = await contracts.save(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.contractId ? 'UPDATE' : 'CREATE',
    { feature: 'SALES_CONTRACT', targetType: 'CONTRACT', targetId: id });
  res.json({ contractId: id });
}));

router.post('/contracts/:id/schedule', requireEdit('SALES_CONTRACT'), handler(async (req, res) => {
  const count = await contracts.createStandardSchedule(Number(req.params.id));
  res.json({ created: count });
}));

router.post('/contracts/:id/submit', requireEdit('SALES_CONTRACT'), handler(async (req, res) => {
  const result = await contracts.submit(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'SUBMIT',
    { feature: 'SALES_CONTRACT', targetType: 'CONTRACT', targetId: Number(req.params.id) });
  res.json(result);
}));

router.post('/contracts/:id/cancel', requireEdit('SALES_CONTRACT'), handler(async (req, res) => {
  await contracts.cancelContract(Number(req.params.id), req.body?.reason ?? null, req.ctx.user.userId);
  await audit.log(req.ctx.user, 'CANCEL',
    { feature: 'SALES_CONTRACT', targetType: 'CONTRACT', targetId: Number(req.params.id), detail: req.body?.reason });
  res.json({ ok: true });
}));

/** 入金予定 1 件を請求に起こす。 */
router.post('/schedules/:id/bill', requireEdit('SALES_CONTRACT'), handler(async (req, res) => {
  const invoiceId = await contracts.billSchedule(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'BILL',
    { feature: 'SALES_CONTRACT', targetType: 'SCHEDULE', targetId: Number(req.params.id), detail: `INVOICE=${invoiceId}` });
  res.json({ invoiceId });
}));

/*================ 引渡し ================*/

router.get('/handovers', requireView('HANDOVER'), handler(async (req, res) => {
  res.json(await contracts.handovers({ from: qStr(req, 'from'), to: qStr(req, 'to') }));
}));

router.post('/handovers', requireEdit('HANDOVER'), handler(async (req, res) => {
  const id = await contracts.registerHandover(req.body);
  await audit.log(req.ctx.user, 'HANDOVER',
    { feature: 'HANDOVER', targetType: 'HANDOVER', targetId: id });
  res.json({ handoverId: id });
}));

/** 引渡しをアフター管理へ引き継ぐ (物件台帳・保証・点検予定をまとめて作る)。 */
router.post('/handovers/:id/to-after', requireEdit('HANDOVER'), handler(async (req, res) => {
  const result = await after.registerDeliveredProperty(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'REGISTER_PROPERTY',
    { feature: 'HANDOVER', targetType: 'HANDOVER', targetId: Number(req.params.id), detail: JSON.stringify(result) });
  res.json(result);
}));

/*================ 工事 ================*/

router.get('/constructions', requireView('CONSTRUCTION'), handler(async (req, res) => {
  res.json(await construction.search({
    segmentCode: qStr(req, 'segmentCode'),
    status: qStr(req, 'status'),
    keyword: qStr(req, 'keyword'),
  }));
}));

router.get('/constructions/:id', requireView('CONSTRUCTION'), handler(async (req, res) => {
  const c = await construction.get(Number(req.params.id));
  if (!c) throw new BusinessError('工事が見つかりません。', 404);
  res.json(c);
}));

router.post('/constructions', requireEdit('CONSTRUCTION'), handler(async (req, res) => {
  const id = await construction.save(req.body);
  await audit.log(req.ctx.user, req.body.constructionId ? 'UPDATE' : 'CREATE',
    { feature: 'CONSTRUCTION', targetType: 'CONSTRUCTION', targetId: id });
  res.json({ constructionId: id });
}));

router.post('/constructions/:id/standard-progress', requireEdit('CONSTRUCTION'), handler(async (req, res) => {
  res.json({ created: await construction.createStandardProgress(Number(req.params.id)) });
}));

/** 工程 1 つを実施済みにする。全部そろうと工事完了・区画は建築中へ進む。 */
router.post('/progress/:id/complete', requireEdit('CONSTRUCTION'), handler(async (req, res) => {
  await construction.completeStep(
    Number(req.params.id), req.body?.actualDate ?? null, req.ctx.user.userId, req.body?.note ?? null);
  await audit.log(req.ctx.user, 'COMPLETE_STEP',
    { feature: 'CONSTRUCTION', targetType: 'PROGRESS', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/*================ 実行予算 ================*/

router.get('/budgets', requireView('BUDGET'), handler(async (req, res) => {
  res.json(await construction.budgets({
    segmentCode: qStr(req, 'segmentCode'), status: qStr(req, 'status'),
  }));
}));

router.get('/budgets/standard-lines', requireView('BUDGET'), handler(async (req, res) => {
  res.json(construction.standardBudgetLines(qNum(req, 'baseAmount', 0)));
}));

router.get('/budgets/:id', requireView('BUDGET'), handler(async (req, res) => {
  const budget = await construction.getBudget(Number(req.params.id));
  if (!budget) throw new BusinessError('実行予算が見つかりません。', 404);
  res.json(budget);
}));

router.post('/budgets', requireEdit('BUDGET'), handler(async (req, res) => {
  const id = await construction.saveBudget(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.budgetId ? 'UPDATE' : 'CREATE',
    { feature: 'BUDGET', targetType: 'BUDGET', targetId: id });
  res.json({ budgetId: id });
}));

router.post('/budgets/:id/submit', requireEdit('BUDGET'), handler(async (req, res) => {
  const result = await construction.submitBudget(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'SUBMIT',
    { feature: 'BUDGET', targetType: 'BUDGET', targetId: Number(req.params.id) });
  res.json(result);
}));

/*================ 発注 ================*/

router.get('/orders', requireView('PURCHASE'), handler(async (req, res) => {
  res.json(await construction.orders({
    segmentCode: qStr(req, 'segmentCode'),
    status: qStr(req, 'status'),
    constructionId: qNum(req, 'constructionId'),
    supplierId: qNum(req, 'supplierId'),
  }));
}));

router.get('/orders/:id', requireView('PURCHASE'), handler(async (req, res) => {
  const order = await construction.getOrder(Number(req.params.id));
  if (!order) throw new BusinessError('発注が見つかりません。', 404);
  res.json(order);
}));

router.post('/orders', requireEdit('PURCHASE'), handler(async (req, res) => {
  const id = await construction.saveOrder(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.orderId ? 'UPDATE' : 'CREATE',
    { feature: 'PURCHASE', targetType: 'PURCHASE', targetId: id });
  res.json({ orderId: id });
}));

router.post('/orders/:id/submit', requireEdit('PURCHASE'), handler(async (req, res) => {
  const result = await construction.submitOrder(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'SUBMIT',
    { feature: 'PURCHASE', targetType: 'PURCHASE', targetId: Number(req.params.id) });
  res.json(result);
}));

/*================ 原価 ================*/

router.get('/costs', requireView('CONSTRUCTION'), handler(async (req, res) => {
  res.json(await construction.costs({
    constructionId: qNum(req, 'constructionId'),
    lotId: qNum(req, 'lotId'),
    devProjectId: qNum(req, 'devProjectId'),
    repairOrderId: qNum(req, 'repairOrderId'),
  }));
}));

/** 原価を登録する。仕入先があれば買掛も同時に起こす。 */
router.post('/costs', requireEdit('CONSTRUCTION'), handler(async (req, res) => {
  const costId = await construction.registerCost(req.body, {
    userId: req.ctx.user.userId,
    createPayable: req.body?.createPayable !== false,
  });
  await audit.log(req.ctx.user, 'CREATE',
    { feature: 'CONSTRUCTION', targetType: 'COST', targetId: costId });
  res.json({ costId });
}));
