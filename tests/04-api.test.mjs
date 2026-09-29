/**
 * API とデータベース。
 *
 * Windows 版と同じ HousingErpDb を実際に読み書きするため、
 * 何度流しても結果が変わらないよう、件数の差分や元に戻る操作で確かめる。
 * SQL Server が無い環境では skip する。
 */

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { dbAvailable, login, stopServer } from './helpers.mjs';

let client = null;
let skipReason = null;

before(async () => {
  if (!await dbAvailable()) {
    skipReason = 'SQL Server (HousingErpDb) に接続できません。';
    return;
  }
  try {
    client = await login();
  } catch (e) {
    skipReason = `${e.message} (HOUSING_TEST_USER / HOUSING_TEST_PASSWORD で変えられます)`;
  }
});

after(async () => { await stopServer(); });

/**
 * 接続できないときは skip にする。
 * skip の可否は before が動いたあとに決まるので、
 * test() のオプションではなく本体の中で判定する。
 */
function db(name, fn) {
  test(name, async (t) => {
    if (skipReason) {
      t.skip(skipReason);
      return;
    }
    await fn(t);
  });
}

/*================ ログインと権限 ================*/

db('ログインすると利用者と機能一覧が返る', async () => {
  assert.ok(client.user.userId > 0);
  assert.ok(client.user.userName);
  assert.equal(Object.keys(client.features).length, 43, '機能は 43 本');
  assert.ok(client.features.DASHBOARD.canView);
});

db('ログインしていないと 401 になる', async () => {
  const r = await client.anonymous('/api/dashboard');
  assert.equal(r.status, 401);
  assert.ok(r.body.needsLogin);
});

db('間違ったパスワードでは入れない', async () => {
  const res = await fetch(`${client.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: client.user.loginId, password: 'wrong-password' }),
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.match(body.error, /ログインID|パスワード/);
});

db('存在しない API は JSON で 404 を返す (HTML を返さない)', async () => {
  const res = await fetch(`${client.baseUrl}/api/no-such-endpoint`, { headers: { Cookie: client.cookie } });
  assert.equal(res.status, 404);
  assert.match(res.headers.get('content-type') ?? '', /application\/json/);
});

/*================ マスタ ================*/

db('画面の選択肢は 1 回の呼び出しでそろう', async () => {
  const m = await client.get('/api/master/bootstrap');

  assert.equal(m.segments.length, 5, '5 事業');
  assert.ok(m.departments.length > 0);
  assert.ok(m.users.length > 0);
  assert.ok(m.accounts.length > 0);
  assert.equal(m.taxClasses.length, 5);
  assert.ok(m.partners.length > 0);
  assert.equal(m.warrantyTypes.length, 6);
  assert.ok(m.inspectionPlans.length > 0);
  assert.ok(m.careServices.length > 0);
  assert.ok(m.codes.lotStatuses.SELLING);
  assert.equal(m.standardCheckParts.length, 7);
});

db('税区分は 10% / 8% / 不課税 / 非課税がそろっている', async () => {
  const taxes = await client.get('/api/master/tax-classes');
  const byCode = Object.fromEntries(taxes.map((t) => [t.taxClassCode, t]));

  assert.equal(byCode.T10.taxRate, 0.1);
  assert.equal(byCode.T08.taxRate, 0.08);
  assert.equal(byCode.T08.isReduced, true);
  assert.equal(byCode.TFREE.isNonTaxable, true);
});

/*================ 5 事業の一覧 ================*/

const LISTS = [
  ['① 用地仕入', '/api/housing/lands'],
  ['① 分譲地', '/api/housing/subdivisions'],
  ['① 区画', '/api/housing/lots'],
  ['① 区画別採算', '/api/housing/lots/profit'],
  ['① 見込客', '/api/housing/leads'],
  ['① 売買契約', '/api/housing/contracts'],
  ['① 工事', '/api/housing/constructions'],
  ['① 実行予算', '/api/housing/budgets'],
  ['① 発注', '/api/housing/orders'],
  ['① 引渡し', '/api/housing/handovers'],
  ['② 開発プロジェクト', '/api/development/projects'],
  ['② 投資消化', '/api/development/projects/costs'],
  ['② 資金調達', '/api/development/fundings'],
  ['② モール', '/api/development/malls'],
  ['② 区画', '/api/development/units'],
  ['② テナント契約', '/api/development/tenants'],
  ['③ 賃貸物件', '/api/rental/buildings'],
  ['③ 部屋', '/api/rental/rooms'],
  ['③ 入居申込', '/api/rental/applications'],
  ['③ 賃貸借契約', '/api/rental/leases'],
  ['④ 施設', '/api/care/facilities'],
  ['④ 居室', '/api/care/rooms'],
  ['④ 入居者', '/api/care/residents'],
  ['④ 入居契約', '/api/care/contracts'],
  ['⑤ 物件台帳', '/api/after/properties'],
  ['⑤ 定期点検', '/api/after/inspections'],
  ['⑤ 不具合', '/api/after/defects'],
  ['⑤ 補修工事', '/api/after/repairs'],
  ['会計 請求', '/api/accounting/invoices'],
  ['会計 入金', '/api/accounting/receipts'],
  ['会計 仕訳', '/api/accounting/journals'],
];

db('5 事業と会計の一覧がすべて配列で返る', async () => {
  for (const [label, path] of LISTS) {
    const rows = await client.get(path);
    assert.ok(Array.isArray(rows), `${label} が配列で返らない`);
    assert.ok(rows.length > 0, `${label} にデータが無い`);
  }
});

/*================ ダッシュボード ================*/

db('ダッシュボードは 5 事業ぶんの指標を返す', async () => {
  const d = await client.get('/api/dashboard');

  assert.equal(d.segmentPl.length, 5);
  assert.ok(d.kpis.length >= 10);
  assert.ok(Array.isArray(d.todos));
  assert.ok(Array.isArray(d.monthlySales));

  for (const group of ['① 戸建', '② モール', '③ 賃貸', '④ 施設', '⑤ アフター', '会計']) {
    assert.ok(d.kpis.some((k) => k.group === group), `${group} の指標が無い`);
  }
});

db('「今日やること」は期限超過が先に来る', async () => {
  const todos = await client.get('/api/dashboard/todos');
  const firstNormal = todos.findIndex((t) => !t.isOverdue);
  if (firstNormal < 0) return; // すべて期限超過なら並び順は見なくてよい

  assert.ok(todos.slice(firstNormal).every((t) => !t.isOverdue),
    '期限超過が後ろに混ざっている');
});

db('「今日やること」の飛び先は、必ず実在する機能コード', async () => {
  const todos = await client.get('/api/dashboard/todos');
  for (const todo of todos) {
    assert.ok(client.features[todo.featureCode], `未知の機能 ${todo.featureCode}`);
    assert.ok(todo.targetId > 0, '対象の ID が無い');
  }
});

/*================ 事業別損益 ================*/

db('事業別損益は 粗利 = 売上 − 原価 になっている', async () => {
  const pl = await client.get('/api/accounting/reports/segment-pl');
  for (const row of pl) {
    assert.equal(row.grossProfit, row.salesAmount - row.costAmount, `${row.segmentName} が合わない`);
  }
});

db('試算表の借方計と貸方計は一致する', async () => {
  const tb = await client.get('/api/accounting/journals/trial-balance',
    { from: '2000-01-01', to: '2099-12-31' });

  const debit = tb.reduce((s, r) => s + r.debit, 0);
  const credit = tb.reduce((s, r) => s + r.credit, 0);
  assert.equal(debit, credit, '仕訳の貸借が合っていない');
});

/*================ 請求の整合性 ================*/

db('請求は 税抜 + 消費税 = 請求額 になっている', async () => {
  const invoices = await client.get('/api/accounting/invoices');
  for (const i of invoices) {
    assert.equal(i.totalAmount, i.subTotal + i.taxAmount, `${i.invoiceNo} の合計が合わない`);
    assert.equal(i.unpaidAmount, i.totalAmount - i.receivedAmount, `${i.invoiceNo} の未入金が合わない`);
  }
});

db('請求明細の税額合計は、請求の消費税と一致する', async () => {
  const invoices = await client.get('/api/accounting/invoices');
  const targets = invoices.filter((i) => i.taxAmount > 0).slice(0, 20);
  assert.ok(targets.length > 0, '消費税のある請求が 1 件も無い');

  for (const i of targets) {
    const detail = await client.get(`/api/accounting/invoices/${i.invoiceId}`);
    const sum = detail.lines.reduce((s, l) => s + l.taxAmount, 0);
    assert.equal(sum, i.taxAmount, `${i.invoiceNo} の明細税額が合わない`);
    assert.equal(
      detail.lines.reduce((s, l) => s + l.amount, 0), i.subTotal,
      `${i.invoiceNo} の明細金額が合わない`);
  }
});

db('仕訳は借方と貸方が必ず一致する', async () => {
  const journals = await client.get('/api/accounting/journals');
  for (const j of journals.slice(0, 20)) {
    const detail = await client.get(`/api/accounting/journals/${j.journalId}`);
    const debit = detail.lines.filter((l) => l.debitCredit === 'D').reduce((s, l) => s + l.amount, 0);
    const credit = detail.lines.filter((l) => l.debitCredit === 'C').reduce((s, l) => s + l.amount, 0);
    assert.equal(debit, credit, `${j.journalNo} の貸借が合わない`);
  }
});

/*================ 各事業の整合性 ================*/

db('① 区画別採算は 粗利 = 契約金額 − 原価', async () => {
  const rows = await client.get('/api/housing/lots/profit');
  assert.ok(rows.length > 0);

  for (const r of rows) {
    assert.equal(r.totalCost, r.landCost + r.actualCost, `${r.lotNo} の原価計が合わない`);
    // 契約前の区画は契約金額 0 として扱う (売れる前から粗利を見せない)
    assert.equal(r.grossProfit, r.contractAmount - r.totalCost, `${r.lotNo} の粗利が合わない`);
  }

  const sold = rows.filter((r) => r.contractId);
  assert.ok(sold.length > 0, '契約済の区画が 1 件も無い');
  for (const r of sold) {
    assert.ok(r.contractAmount > 0, `${r.lotNo} は契約済なのに契約金額が 0`);
  }
});

db('③ 入居率は 入居戸数 ÷ 総戸数', async () => {
  const rows = await client.get('/api/rental/occupancy');
  for (const r of rows) {
    const expected = r.roomCount === 0 ? 0 : Math.round((1000 * r.occupiedCount) / r.roomCount) / 10;
    assert.equal(r.occupancyRate, expected, `${r.buildingName} の入居率が合わない`);
    assert.equal(r.vacantCount, r.roomCount - r.occupiedCount);
    assert.equal(r.vacancyLoss, r.potentialRentTotal - r.monthlyRentTotal);
  }
});

db('④ 入居者の年齢と負担割合の表示が正しい', async () => {
  const residents = await client.get('/api/care/residents');
  for (const r of residents.slice(0, 20)) {
    assert.ok(r.age >= 0 && r.age < 130, `${r.residentName} の年齢が不自然 (${r.age})`);
    assert.match(r.copayRateDisplay, /^[123]割$/, `${r.residentName} の負担割合表示が変`);
  }
});

db('⑤ 保証は「引渡し日 + 保証期間」で満了する', async () => {
  const properties = await client.get('/api/after/properties');
  const target = properties[0];
  const warranties = await client.get('/api/after/warranties', { propertyId: target.propertyId });

  assert.ok(warranties.length > 0, '保証が 1 件も無い');
  for (const w of warranties) {
    assert.equal(w.startDate, target.deliveryDate, '保証の開始日が引渡し日と違う');
    assert.ok(w.endDate > w.startDate, '満了日が開始日より前');
  }

  const structural = warranties.find((w) => w.isStatutory);
  assert.ok(structural, '法定保証 (構造・雨水) が無い');
});

db('⑤ 不具合の対応期限は受付日より後にある', async () => {
  // 期限を緊急度から決める規則そのものは 03-business のほうで確かめている。
  // ここでは、手で期限を入れたものも含めて筋が通っているかだけを見る。
  const defects = await client.get('/api/after/defects');
  assert.ok(defects.length > 0);

  for (const d of defects) {
    if (!d.dueDate || !d.receivedDate) continue;
    assert.ok(d.dueDate >= d.receivedDate, `${d.defectNo} の期限が受付日より前`);
    assert.equal(d.isOverdue, d.isOpen && d.dueDate < new Date().toISOString().slice(0, 10),
      `${d.defectNo} の期限超過の判定が合わない`);
  }
});

/*================ 書き込み (取引先で往復させる) ================*/

const TEST_PARTNER = '自動テスト用 仕入先';

db('取引先を登録して、読み直して、無効にできる', async () => {
  // 何度流しても増えないよう、決まった名前の 1 件を使い回す
  const all = await client.get('/api/master/partners', { activeOnly: false });
  const existing = all.find((p) => p.partnerName.startsWith(TEST_PARTNER));

  const payload = {
    partnerId: existing?.partnerId,
    partnerCode: existing?.partnerCode
      ?? (await client.get('/api/master/partners/next-code', { partnerType: 'SUPPLIER' })).partnerCode,
    partnerName: TEST_PARTNER,
    partnerKana: 'ジドウテストヨウシイレサキ',
    partnerType: 'SUPPLIER',
    tel: '03-0000-0000',
    closingDay: 20,
    paymentMonths: 1,
    paymentDay: 10,
    isActive: true,
  };

  const saved = await client.post('/api/master/partners', payload);
  assert.ok(saved.partnerId > 0, '登録しても ID が返ってこない');

  const fetched = await client.get(`/api/master/partners/${saved.partnerId}`);
  assert.equal(fetched.partnerName, TEST_PARTNER);
  assert.equal(fetched.closingDay, 20);
  assert.equal(fetched.paymentDay, 10);
  assert.equal(fetched.isActive, true);

  const afterSave = await client.get('/api/master/partners', { activeOnly: false });
  assert.equal(afterSave.length, existing ? all.length : all.length + 1,
    '想定より多く増えている');

  // 支払予定日が締め・支払条件どおりに出る (20日締め翌月10日払い)
  const due = await client.get('/api/accounting/payables/due-date',
    { partnerId: saved.partnerId, baseDate: '2026-09-15' });
  assert.equal(due.dueDate, '2026-10-10');

  // 名前を変えて、読み直して確かめる
  await client.post('/api/master/partners', { ...fetched, partnerName: `${TEST_PARTNER} (改)` });
  assert.equal(
    (await client.get(`/api/master/partners/${saved.partnerId}`)).partnerName,
    `${TEST_PARTNER} (改)`);

  // 無効にして片付ける (削除すると伝票の履歴が壊れるので、無効にするだけ)
  await client.post('/api/master/partners', { ...fetched, partnerName: TEST_PARTNER, isActive: false });
  assert.equal((await client.get(`/api/master/partners/${saved.partnerId}`)).isActive, false);

  const activeAfter = await client.get('/api/master/partners', { activeOnly: true });
  assert.ok(!activeAfter.some((p) => p.partnerId === saved.partnerId),
    '無効にした取引先が有効一覧に残っている');
});

db('必須項目が無いときは、画面に出せる文言で断る', async () => {
  await assert.rejects(
    () => client.post('/api/master/partners', { partnerType: 'SUPPLIER' }),
    (e) => {
      assert.equal(e.status, 400);
      assert.ok(e.message.length > 0);
      assert.ok(!e.message.includes('Error:'), '内部の例外がそのまま出ている');
      return true;
    });
});

/*================ 承認 ================*/

db('承認一覧は自分あてのものだけを返す', async () => {
  const tasks = await client.get('/api/approval/tasks');
  for (const t of tasks) {
    assert.equal(t.status, 'PENDING');
    assert.ok(
      t.approverUserId === client.user.userId || t.approverRole === client.user.roleCode,
      `自分あてでない申請が混ざっている (${t.targetNo})`);
  }
});

db('自分あてでない承認タスクは処理できない', async () => {
  await assert.rejects(
    () => client.post('/api/approval/tasks/999999/approve', {}),
    (e) => {
      assert.equal(e.status, 400);
      assert.match(e.message, /自分あて/);
      return true;
    });
});
