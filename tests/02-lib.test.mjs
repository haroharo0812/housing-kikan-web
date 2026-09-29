/**
 * ライブラリ部分 (パスワード・日付・コード表)。
 * データベースを使わないので、SQL Server が無くても通る。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { create, validateStrength, verify } from '../server/src/lib/password.js';
import * as dates from '../server/src/lib/dates.js';
import { codes, name, STANDARD_CHECK_PARTS, STANDARD_STEPS } from '../server/src/lib/codes.js';

/*================ パスワード ================*/

test('作ったハッシュはそのパスワードでだけ照合できる', () => {
  const stored = create('Password1!');
  assert.ok(verify('Password1!', stored));
  assert.ok(!verify('password1!', stored));
  assert.ok(!verify('', stored));
});

test('ハッシュは Windows 版と同じ形式で出す', () => {
  const parts = create('Password1!').split('$');
  assert.equal(parts.length, 4);
  assert.equal(parts[0], 'pbkdf2');
  assert.equal(Number(parts[1]), 100_000);
  assert.equal(Buffer.from(parts[2], 'base64').length, 16, 'ソルトは 16 バイト');
  assert.equal(Buffer.from(parts[3], 'base64').length, 32, '鍵は 32 バイト');
});

test('壊れた保存値でも例外にせず false を返す', () => {
  for (const broken of [null, '', 'plain', 'pbkdf2$abc$x$y', 'pbkdf2$1000$$', 'a$b$c$d']) {
    assert.equal(verify('Password1!', broken), false, `${broken} で落ちた`);
  }
});

test('強度チェックは文字種 3 種類以上を求める', () => {
  assert.equal(validateStrength('Password1!'), null);
  assert.equal(validateStrength('Passw0rd'), null);
  assert.ok(validateStrength('short1A'), '8文字未満が通ってしまう');
  assert.ok(validateStrength('alllowercase'), '文字種が足りないのに通る');
  assert.ok(validateStrength(''));
});

/*================ 日付 ================*/

test('月末をまたぐ加算は、その月に無い日を月末へ寄せる', () => {
  assert.equal(dates.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(dates.addMonths('2026-03-31', -1), '2026-02-28');
  assert.equal(dates.addMonths('2026-01-15', 12), '2027-01-15');
  assert.equal(dates.addYears('2024-02-29', 1), '2025-02-28');
});

test('経過月数は「日にちが来ているか」で数える', () => {
  assert.equal(dates.diffMonths('2026-09-21', '2026-06-21'), 3);
  assert.equal(dates.diffMonths('2026-09-20', '2026-06-21'), 2, '前日ならまだ 3 か月経っていない');
  assert.equal(dates.diffMonths('2026-06-21', '2026-06-21'), 0);
});

test('日数の差と月末', () => {
  assert.equal(dates.diffDays('2026-09-21', '2026-09-01'), 20);
  assert.equal(dates.endOfMonth('2026-02-10'), '2026-02-28');
  assert.equal(dates.endOfNextMonth('2026-01-15'), '2026-02-28');
  assert.equal(dates.daysInMonth(2026, 2), 28);
  assert.equal(dates.daysInMonth(2024, 2), 29);
});

test('月末を 31 日で表す日付は、その月の末日になる', () => {
  assert.equal(dates.dayInMonth(2026, 2, 31), '2026-02-28');
  assert.equal(dates.dayInMonth(2026, 9, 27), '2026-09-27');
});

test('年月の変換', () => {
  assert.equal(dates.toYm('2026-09-21'), '202609');
  assert.equal(dates.ymFirstDay('202609'), '2026-09-01');
  assert.equal(dates.ymLabel('202609'), '2026年9月');
});

/*================ コード表 ================*/

test('コード表は Windows 版と同じ名前を返す', () => {
  assert.equal(name('lotStatuses', 'SELLING'), '販売中');
  assert.equal(name('careLevels', 'CARE3'), '要介護3');
  assert.equal(name('defectStatuses', 'RECEIVED'), '受付');
  assert.equal(name('invoiceStatuses', 'PAID'), '入金済');
});

test('知らないコードはそのまま返す (画面が空欄にならないように)', () => {
  assert.equal(name('lotStatuses', 'UNKNOWN_CODE'), 'UNKNOWN_CODE');
  assert.equal(name('noSuchTable', 'X'), 'X');
  assert.equal(name('lotStatuses', ''), '');
});

test('標準の点検部位と工程がそろっている', () => {
  assert.equal(STANDARD_CHECK_PARTS.length, 7);
  assert.ok(STANDARD_CHECK_PARTS.includes('基礎・構造'));

  assert.equal(STANDARD_STEPS.length, 8);
  assert.equal(STANDARD_STEPS.at(-1).rate, 100, '最後の工程で 100% に届かない');
  for (let i = 1; i < STANDARD_STEPS.length; i++) {
    assert.ok(STANDARD_STEPS[i].rate > STANDARD_STEPS[i - 1].rate, '進捗率が戻っている');
    assert.ok(STANDARD_STEPS[i].offsetDays >= STANDARD_STEPS[i - 1].offsetDays, '日程が戻っている');
  }
});

test('5 事業ぶんの状態コードがそろっている', () => {
  assert.ok(Object.keys(codes.lotStatuses).length > 0); // ① 戸建
  assert.ok(Object.keys(codes.devStatuses).length > 0); // ② モール
  assert.ok(Object.keys(codes.leaseStatuses).length > 0); // ③ 賃貸
  assert.ok(Object.keys(codes.residentStatuses).length > 0); // ④ 施設
  assert.ok(Object.keys(codes.repairStatuses).length > 0); // ⑤ アフター
});
