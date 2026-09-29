/**
 * 消費税の計算。
 * インボイス制度では、1 つの請求につき税率ごとに 1 回だけ端数処理する。
 * 明細ごとに丸めて積み上げると税額がずれるため、そこを確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, fillTotals, reverse, taxOf } from '../server/src/lib/tax.js';

const T10 = { taxClassId: 1, taxRate: 0.10, isNonTaxable: false };
const T08 = { taxClassId: 2, taxRate: 0.08, isNonTaxable: false };
const T00 = { taxClassId: 3, taxRate: 0, isNonTaxable: false };
const TFREE = { taxClassId: 4, taxRate: 0, isNonTaxable: true };

test('単一税率の税額は切り捨て', () => {
  assert.equal(taxOf(1000, 0.10), 100);
  assert.equal(taxOf(1999, 0.10), 199); // 199.9 → 199
  assert.equal(taxOf(1234, 0.08), 98); // 98.72 → 98
  assert.equal(taxOf(1000, 0), 0);
});

test('税率ごとにまとめてから 1 回だけ丸める', () => {
  // 明細ごとに丸めると 33+33+33=99、まとめて丸めると 100
  const lines = [
    { amount: 333, tax: T10 },
    { amount: 333, tax: T10 },
    { amount: 334, tax: T10 },
  ];
  const [group] = calculate(lines);
  assert.equal(group.taxableAmount, 1000);
  assert.equal(group.taxAmount, 100);
});

test('非課税と不課税は税額 0 にまとまる', () => {
  const groups = calculate([
    { amount: 100000, tax: TFREE },
    { amount: 5000, tax: T00 },
    { amount: 20000, tax: T10 },
  ]);

  const zero = groups.find((g) => g.taxRate === 0);
  assert.equal(zero.taxableAmount, 105000);
  assert.equal(zero.taxAmount, 0);

  const ten = groups.find((g) => g.taxRate === 0.10);
  assert.equal(ten.taxAmount, 2000);
});

test('税込から割り戻すと、税抜＋税額が元に戻る', () => {
  const { net, tax } = reverse(1100, 0.10);
  assert.equal(net, 1000);
  assert.equal(tax, 100);
  assert.equal(net + tax, 1100);
});

test('明細への按分の合計は、税率単位の税額と必ず一致する', () => {
  const lines = [
    { quantity: 1, unitPrice: 333, amount: 0, taxClassId: 1 },
    { quantity: 1, unitPrice: 333, amount: 0, taxClassId: 1 },
    { quantity: 1, unitPrice: 334, amount: 0, taxClassId: 1 },
    { quantity: 1, unitPrice: 50000, amount: 0, taxClassId: 4 },
  ];

  const totals = fillTotals(lines, [T10, T08, T00, TFREE]);

  assert.equal(totals.subTotal, 51000);
  assert.equal(totals.taxAmount, 100);
  assert.equal(totals.totalAmount, 51100);

  const sum = lines.reduce((s, l) => s + l.taxAmount, 0);
  assert.equal(sum, totals.taxAmount, '明細の税額合計が請求の税額と一致しない');
  assert.equal(lines[3].taxAmount, 0, '非課税の明細に税額が付いている');
});

test('施設の月次請求のように 4 つの税区分が混ざっても合う', () => {
  // 家賃 (非課税) / 管理費 (10%) / 食費 (8%) / 介護自己負担 (不課税)
  const lines = [
    { quantity: 1, unitPrice: 86000, amount: 0, taxClassId: 4 },
    { quantity: 1, unitPrice: 32000, amount: 0, taxClassId: 1 },
    { quantity: 1, unitPrice: 58000, amount: 0, taxClassId: 2 },
    { quantity: 1, unitPrice: 12345, amount: 0, taxClassId: 3 },
  ];

  const totals = fillTotals(lines, [T10, T08, T00, TFREE]);

  assert.equal(totals.taxAmount, 3200 + 4640);
  assert.equal(lines[0].taxAmount, 0);
  assert.equal(lines[1].taxAmount, 3200);
  assert.equal(lines[2].taxAmount, 4640);
  assert.equal(lines[3].taxAmount, 0);
  assert.equal(totals.totalAmount, totals.subTotal + totals.taxAmount);
});

test('数量×単価から金額を確定させる', () => {
  const lines = [{ quantity: 3, unitPrice: 1500, amount: 0, taxClassId: 1 }];
  const totals = fillTotals(lines, [T10]);
  assert.equal(lines[0].amount, 4500);
  assert.equal(totals.taxAmount, 450);
});
