/**
 * ② 大型モール開発事業。
 * 開発プロジェクト → 資金調達 → モール・区画 → テナント契約 → 売上報告 → 月次請求。
 */

import { Router } from 'express';
import { handler, qNum, qStr, requireEdit, requireView } from '../lib/http.js';
import { BusinessError } from '../lib/errors.js';
import * as development from '../services/development.js';
import * as audit from '../services/audit.js';

export const router = Router();

/*================ 開発プロジェクト ================*/

router.get('/projects', requireView('DEV_PROJECT'), handler(async (req, res) => {
  res.json(await development.projects(qStr(req, 'status')));
}));

router.get('/projects/costs', requireView('DEV_PROJECT'), handler(async (req, res) => {
  res.json(await development.projectCosts());
}));

router.get('/projects/:id', requireView('DEV_PROJECT'), handler(async (req, res) => {
  const project = await development.getProject(Number(req.params.id));
  if (!project) throw new BusinessError('プロジェクトが見つかりません。', 404);
  // project には既に phases が入っている。資金調達だけ足して返す。
  res.json({ ...project, fundings: await development.fundings(project.devProjectId) });
}));

router.post('/projects', requireEdit('DEV_PROJECT'), handler(async (req, res) => {
  const id = await development.saveProject(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.projectId ? 'UPDATE' : 'CREATE',
    { feature: 'DEV_PROJECT', targetType: 'DEVELOP', targetId: id, detail: req.body.projectName });
  res.json({ projectId: id });
}));

router.post('/projects/:id/submit', requireEdit('DEV_PROJECT'), handler(async (req, res) => {
  const result = await development.submitProject(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'SUBMIT',
    { feature: 'DEV_PROJECT', targetType: 'DEVELOP', targetId: Number(req.params.id) });
  res.json(result);
}));

router.post('/projects/:id/standard-phases', requireEdit('DEV_PROJECT'), handler(async (req, res) => {
  res.json({ created: await development.createStandardPhases(Number(req.params.id)) });
}));

router.post('/phases', requireEdit('DEV_PROJECT'), handler(async (req, res) => {
  await development.savePhase(req.body);
  res.json({ ok: true });
}));

/*================ 資金調達 ================*/

router.get('/fundings', requireView('DEV_FUNDING'), handler(async (req, res) => {
  res.json(await development.fundings(qNum(req, 'projectId')));
}));

/** 元利均等の月返済額。借入条件を入れた時点で画面に出す。 */
router.get('/fundings/repayment', requireView('DEV_FUNDING'), handler(async (req, res) => {
  res.json({
    monthlyRepayment: development.monthlyRepayment(
      qNum(req, 'amount', 0), qNum(req, 'interestRate', 0), qNum(req, 'repayMonths', 0)),
  });
}));

router.post('/fundings', requireEdit('DEV_FUNDING'), handler(async (req, res) => {
  const id = await development.saveFunding(req.body);
  await audit.log(req.ctx.user, req.body.fundingId ? 'UPDATE' : 'CREATE',
    { feature: 'DEV_FUNDING', targetType: 'FUNDING', targetId: id });
  res.json({ fundingId: id });
}));

/*================ モール・区画 ================*/

router.get('/malls', requireView('MALL'), handler(async (req, res) => {
  res.json(await development.malls());
}));

router.get('/units', requireView('MALL'), handler(async (req, res) => {
  res.json(await development.units({ mallId: qNum(req, 'mallId'), status: qStr(req, 'status') }));
}));

router.post('/units', requireEdit('MALL'), handler(async (req, res) => {
  const id = await development.saveUnit(req.body);
  await audit.log(req.ctx.user, req.body.unitId ? 'UPDATE' : 'CREATE',
    { feature: 'MALL', targetType: 'UNIT', targetId: id });
  res.json({ unitId: id });
}));

/*================ テナント契約 ================*/

router.get('/tenants', requireView('TENANT'), handler(async (req, res) => {
  res.json(await development.tenantContracts({
    mallId: qNum(req, 'mallId'), status: qStr(req, 'status'), keyword: qStr(req, 'keyword'),
  }));
}));

/** 入力中の条件と売上から、当月の賃料を計算して返す (保存はしない)。 */
router.post('/tenants/calc-rent', requireView('TENANT'), handler(async (req, res) => {
  res.json(development.calcRent(req.body?.contract ?? {}, Number(req.body?.monthlySales ?? 0)));
}));

router.get('/tenants/:id', requireView('TENANT'), handler(async (req, res) => {
  const contract = await development.getTenantContract(Number(req.params.id));
  if (!contract) throw new BusinessError('テナント契約が見つかりません。', 404);
  res.json(contract);
}));

router.post('/tenants', requireEdit('TENANT'), handler(async (req, res) => {
  const id = await development.saveTenantContract(req.body, req.ctx.user.userId);
  await audit.log(req.ctx.user, req.body.tenantContractId ? 'UPDATE' : 'CREATE',
    { feature: 'TENANT', targetType: 'TENANT', targetId: id });
  res.json({ tenantContractId: id });
}));

router.post('/tenants/:id/submit', requireEdit('TENANT'), handler(async (req, res) => {
  const result = await development.submitTenantContract(Number(req.params.id), req.ctx.user.userId);
  await audit.log(req.ctx.user, 'SUBMIT',
    { feature: 'TENANT', targetType: 'TENANT', targetId: Number(req.params.id) });
  res.json(result);
}));

/** 開始日を過ぎた承認済契約を、まとめて入居中にする。 */
router.post('/tenants/activate', requireEdit('TENANT'), handler(async (req, res) => {
  const activated = await development.activateStartedContracts(req.body?.asOf ?? null);
  await audit.log(req.ctx.user, 'ACTIVATE', { feature: 'TENANT', detail: `${activated} 件` });
  res.json({ activated });
}));

router.post('/tenants/:id/terminate', requireEdit('TENANT'), handler(async (req, res) => {
  await development.terminateTenantContract(Number(req.params.id), req.body?.terminateDate ?? null);
  await audit.log(req.ctx.user, 'TERMINATE',
    { feature: 'TENANT', targetType: 'TENANT', targetId: Number(req.params.id) });
  res.json({ ok: true });
}));

/*================ 売上報告・歩合賃料 ================*/

router.get('/tenant-sales', requireView('TENANT_SALES'), handler(async (req, res) => {
  res.json(await development.tenantSales({
    salesYm: qStr(req, 'salesYm'), contractId: qNum(req, 'contractId'),
  }));
}));

router.post('/tenant-sales', requireEdit('TENANT_SALES'), handler(async (req, res) => {
  const result = await development.reportSales(
    Number(req.body?.tenantContractId), req.body?.salesYm, Number(req.body?.salesAmount ?? 0),
    req.body?.reportedDate ?? null);
  await audit.log(req.ctx.user, 'REPORT_SALES',
    { feature: 'TENANT_SALES', targetType: 'TENANT', targetId: Number(req.body?.tenantContractId) });
  res.json({ rent: result.rent });
}));

/** 当月の賃料請求をまとめて作る。 */
router.post('/tenant-invoices', requireEdit('TENANT_SALES'), handler(async (req, res) => {
  const created = await development.createMonthlyInvoices(
    req.body?.billingYm, req.body?.invoiceDate, req.ctx.user.userId);
  await audit.log(req.ctx.user, 'CREATE_INVOICES',
    { feature: 'TENANT_SALES', detail: `${req.body?.billingYm} ${created} 件` });
  res.json({ created });
}));
