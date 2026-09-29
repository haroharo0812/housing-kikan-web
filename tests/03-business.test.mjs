/**
 * 業務ロジック (データベースを使わない部分)。
 * 契約金額・歩合賃料・支払期限・自己負担額など、Windows 版と同じ結果になるかを見る。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { calcAmounts } from '../server/src/services/contracts.js';
import { calcRent, monthlyRepayment } from '../server/src/services/development.js';
import { paymentDueDate } from '../server/src/services/rental.js';
import { calcCopay } from '../server/src/services/master.js';
import { calcDueDate } from '../server/src/services/payables.js';
import { defectDueDate } from '../server/src/services/after.js';

/*================ ① 売買契約 ================*/

test('土地は非課税、建物とオプションにだけ消費税がかかる', () => {
  const r = calcAmounts({ landPrice: 43_500_000, buildingPrice: 16_600_000, optionPrice: 420_000 });

  assert.equal(r.taxAmount, 1_702_000, '(16,600,000 + 420,000) × 10%');
  assert.equal(r.totalAmount, 43_500_000 + 16_600_000 + 420_000 + 1_702_000);
});

test('土地だけの契約には消費税がつかない', () => {
  const r = calcAmounts({ landPrice: 30_000_000, buildingPrice: 0, optionPrice: 0 });
  assert.equal(r.taxAmount, 0);
  assert.equal(r.totalAmount, 30_000_000);
});

test('自己資金は契約金額から借入を引いたもの', () => {
  const r = calcAmounts({
    landPrice: 43_500_000, buildingPrice: 16_600_000, optionPrice: 420_000, loanAmount: 44_000_000,
  });
  assert.equal(r.ownFunds, r.totalAmount - 44_000_000);
});

/*================ ② テナントの歩合賃料 ================*/

const TENANT = {
  baseRent: 3_000_000, commonFee: 600_000,
  isPercentageRent: true, salesRatePct: 1.5, minGuaranteeRent: 2_700_000,
};

test('売上が少ないときは最低保証賃料まで下がる', () => {
  // 1億 × 1.5% = 150万。最低保証 270万 を下回るので 270万。
  assert.equal(calcRent(TENANT, 100_000_000), TENANT.minGuaranteeRent);
});

test('最低保証が無い契約では、基本賃料が下限になる', () => {
  const noGuarantee = { ...TENANT, minGuaranteeRent: 0 };
  assert.equal(calcRent(noGuarantee, 100_000_000), noGuarantee.baseRent);
});

test('売上が伸びると歩合賃料が基本賃料を上回る', () => {
  // 3億 × 1.5% = 450万 > 基本賃料 300万
  assert.equal(calcRent(TENANT, 300_000_000), 4_500_000);
});

test('歩合率 0 の契約は、売上に関係なく基本賃料', () => {
  const fixed = { ...TENANT, salesRatePct: 0, isPercentageRent: false };
  assert.equal(calcRent(fixed, 900_000_000), fixed.baseRent);
});

test('歩合が最低保証を下回っても、最低保証は必ず取れる', () => {
  const low = { ...TENANT, baseRent: 0 };
  assert.equal(calcRent(low, 1_000_000), low.minGuaranteeRent);
});

/*================ ② 元利均等返済 ================*/

test('金利があると、返済総額は元金より大きい', () => {
  const amount = 1_000_000_000;
  const months = 240;
  const monthly = monthlyRepayment(amount, 0.0125, months);

  assert.ok(monthly * months > amount, '利息が乗っていない');
  assert.ok(monthly > amount / months, '元金の均等割りより小さい');
});

test('金利 0 なら元金の均等割り', () => {
  assert.equal(monthlyRepayment(1_200_000, 0, 12), 100_000);
});

test('返済回数が 0 なら 0 を返す (0 除算で落ちない)', () => {
  assert.equal(monthlyRepayment(1_000_000, 0.01, 0), 0);
});

/*================ ③ 賃料の支払期限 ================*/

test('賃料は前月の支払日が期限になる', () => {
  assert.equal(paymentDueDate('202609', 27), '2026-08-27');
  assert.equal(paymentDueDate('202601', 27), '2025-12-27', '1月分は前年12月');
});

test('支払日が 31 日なら、前月の末日が期限', () => {
  assert.equal(paymentDueDate('202603', 31), '2026-02-28');
});

/*================ ④ 介護サービスの自己負担 ================*/

test('介護保険のサービスは「単位数 × 10 円 × 負担割合」', () => {
  const service = { serviceType: 'INSURED', unitPoint: 50, unitPrice: 0 };
  assert.equal(calcCopay(service, 0.1), 50);
  assert.equal(calcCopay(service, 0.2), 100);
  assert.equal(calcCopay(service, 0.3), 150);
});

test('自費サービスは単価そのもの (負担割合は効かない)', () => {
  const service = { serviceType: 'PRIVATE', unitPoint: 0, unitPrice: 3_000 };
  assert.equal(calcCopay(service, 0.1), 3_000);
  assert.equal(calcCopay(service, 0.3), 3_000);
});

/*================ ⑤ 不具合の対応期限 ================*/

test('対応期限は緊急度で決まる (高=3日 / 中=14日 / 低=30日)', () => {
  assert.equal(defectDueDate('2026-09-20', 'HIGH'), '2026-09-23');
  assert.equal(defectDueDate('2026-09-20', 'MIDDLE'), '2026-10-04');
  assert.equal(defectDueDate('2026-09-20', 'LOW'), '2026-10-20');
});

test('緊急度が空でも中として扱う (期限が付かないまま流れないように)', () => {
  assert.equal(defectDueDate('2026-09-20', null), '2026-10-04');
});

/*================ 支払予定日 ================*/

test('月末締め翌月末払いの支払予定日', () => {
  const partner = { closingDay: 31, paymentMonths: 1, paymentDay: 31 };
  assert.equal(calcDueDate('2026-09-10', partner), '2026-10-31');
  assert.equal(calcDueDate('2026-09-30', partner), '2026-10-31');
});

test('20日締めなら、21日以降は締め日が翌月に回る', () => {
  const partner = { closingDay: 20, paymentMonths: 1, paymentDay: 10 };
  assert.equal(calcDueDate('2026-09-15', partner), '2026-10-10');
  assert.equal(calcDueDate('2026-09-21', partner), '2026-11-10', '締めを過ぎたぶんは次の締め');
});

test('支払条件が無い取引先でも日付が出る', () => {
  assert.ok(calcDueDate('2026-09-10', {}));
  assert.ok(calcDueDate('2026-09-10', null));
});
