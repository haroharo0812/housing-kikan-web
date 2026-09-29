/**
 * 会計。請求・入金・支払・仕訳と、帳票。
 * 金額を動かす操作はすべてここを通り、仕訳まで一緒に作る。
 */

import { Router } from 'express';
import { handler, qBool, qNum, qStr, requireEdit, requireView } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import * as invoices from '../services/invoices.js';
import * as receipts from '../services/receipts.js';
import * as payables from '../services/payables.js';
import * as journals from '../services/journals.js';
import * as dashboard from '../services/dashboard.js';
import * as master from '../services/master.js';
import * as audit from '../services/audit.js';

export const router = Router();

/*================ 請求 ================*/

router.get('/invoices', requireView('INVOICE'), handler(async (req, res) => {
  res.json(await invoices.search({
    from: qStr(req, 'from'),
    to: qStr(req, 'to'),
    segmentCode: qStr(req, 'segmentCode'),
    partnerId: qNum(req, 'partnerId'),
    status: qStr(req, 'status'),
    unpaidOnly: qBool(req, 'unpaidOnly', false),
    keyword: qStr(req, 'keyword'),
  }));
}));

router.get('/invoices/arrears', requireView('INVOICE'), handler(async (req, res) => {
  res.json(await invoices.arrears({
    segmentCode: qStr(req, 'segmentCode'),
    minOverdueDays: qNum(req, 'minOverdueDays', 1),
  }));
}));

router.get('/invoices/:id', requireView('INVOICE'), handler(async (req, res) => {
  const invoice = await invoices.get(Number(req.params.id));
  if (!invoice) throw new BusinessError('請求が見つかりません。', 404);
  res.json(invoice);
}));

router.post('/invoices', requireEdit('INVOICE'), handler(async (req, res) => {
  const id = await invoices.create(req.body, { createdBy: req.ctx.user.userId });
  await audit.log(req.ctx.user, 'CREATE',
    { feature: 'INVOICE', targetType: 'INVOICE', targetId: id, detail: req.body.subject });
  res.json({ invoiceId: id });
}));

router.post('/invoices/:id/cancel', requireEdit('INVOICE'), handler(async (req, res) => {
  await invoices.cancel(Number(req.params.id));
  await audit.log(req.ctx.user, 'CANCEL',
    { feature: 'INVOICE', targetType: 'INVOICE', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/*================ 入金・消込 ================*/

router.get('/receipts', requireView('RECEIPT'), handler(async (req, res) => {
  res.json(await receipts.search({
    from: qStr(req, 'from'),
    to: qStr(req, 'to'),
    partnerId: qNum(req, 'partnerId'),
    segmentCode: qStr(req, 'segmentCode'),
    unappliedOnly: qBool(req, 'unappliedOnly', false),
  }));
}));

router.get('/receipts/:id', requireView('RECEIPT'), handler(async (req, res) => {
  res.json({ details: await receipts.details(Number(req.params.id)) });
}));

/**
 * 入金を登録する。
 * 消込先を指定しなければ、同じ取引先の期日が早い請求から順に自動で充てる。
 */
router.post('/receipts', requireEdit('RECEIPT'), handler(async (req, res) => {
  const result = await receipts.create(req.body, {
    applications: req.body?.applications ?? null,
    createdBy: req.ctx.user.userId,
  });
  await audit.log(req.ctx.user, 'CREATE',
    { feature: 'RECEIPT', targetType: 'RECEIPT', targetId: result.receiptId,
      detail: `${result.appliedCount} 件に充当 / ${result.appliedAmount} 円` });
  res.json(result);
}));

router.post('/receipts/:id/cancel', requireEdit('RECEIPT'), handler(async (req, res) => {
  await receipts.cancel(Number(req.params.id));
  await audit.log(req.ctx.user, 'CANCEL',
    { feature: 'RECEIPT', targetType: 'RECEIPT', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/*================ 支払 ================*/

router.get('/payables', requireView('PAYABLE'), handler(async (req, res) => {
  res.json(await payables.search({
    segmentCode: qStr(req, 'segmentCode'),
    partnerId: qNum(req, 'partnerId'),
    unpaidOnly: qBool(req, 'unpaidOnly', false),
    dueTo: qStr(req, 'dueTo'),
  }));
}));

router.get('/payments', requireView('PAYABLE'), handler(async (req, res) => {
  res.json(await payables.payments({
    from: qStr(req, 'from'), to: qStr(req, 'to'), partnerId: qNum(req, 'partnerId'),
  }));
}));

/** 支払予定日の計算。仕入先の締め・支払条件から求める。 */
router.get('/payables/due-date', requireView('PAYABLE'), handler(async (req, res) => {
  const partner = await master.getPartner(qNum(req, 'partnerId'));
  if (!partner) throw new BusinessError('取引先が見つかりません。', 404);
  res.json({ dueDate: payables.calcDueDate(qStr(req, 'baseDate'), partner) });
}));

router.post('/payables', requireEdit('PAYABLE'), handler(async (req, res) => {
  const id = await payables.create(req.body, { createdBy: req.ctx.user.userId });
  await audit.log(req.ctx.user, 'CREATE',
    { feature: 'PAYABLE', targetType: 'PAYABLE', targetId: id, detail: req.body.subject });
  res.json({ payableId: id });
}));

/** 支払を実行する。選んだ買掛が消し込まれる。 */
router.post('/payments', requireEdit('PAYABLE'), handler(async (req, res) => {
  const result = await payables.pay(req.body, req.body?.payableIds ?? [], { createdBy: req.ctx.user.userId });
  await audit.log(req.ctx.user, 'PAY',
    { feature: 'PAYABLE', targetType: 'PAYMENT', targetId: result.paymentId,
      detail: `${result.appliedCount} 件の買掛を消込` });
  res.json(result);
}));

/*================ 仕訳 ================*/

router.get('/journals', requireView('JOURNAL'), handler(async (req, res) => {
  res.json(await journals.search({
    from: qStr(req, 'from'),
    to: qStr(req, 'to'),
    segmentCode: qStr(req, 'segmentCode'),
    keyword: qStr(req, 'keyword'),
  }));
}));

router.get('/journals/trial-balance', requireView('REPORT'), handler(async (req, res) => {
  res.json(await journals.trialBalance(qStr(req, 'from'), qStr(req, 'to'), qStr(req, 'segmentCode')));
}));

router.get('/journals/:id', requireView('JOURNAL'), handler(async (req, res) => {
  const journal = await journals.get(Number(req.params.id));
  if (!journal) throw new BusinessError('仕訳が見つかりません。', 404);
  res.json(journal);
}));

router.post('/journals/:id/cancel', requireEdit('JOURNAL'), handler(async (req, res) => {
  await journals.cancel(Number(req.params.id));
  await audit.log(req.ctx.user, 'CANCEL',
    { feature: 'JOURNAL', targetType: 'JOURNAL', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/*================ 帳票・分析 ================*/

router.get('/reports/segment-pl', requireView('REPORT'), handler(async (req, res) => {
  res.json(await dashboard.segmentPl());
}));

router.get('/reports/monthly-sales', requireView('REPORT'), handler(async (req, res) => {
  res.json(await dashboard.monthlySales(qNum(req, 'months', 12)));
}));
