/**
 * 接続確認。
 *
 *   node src/check.js
 *
 * 起動前にデータベースへつながるか、マスタが入っているかを確かめる。
 * start.cmd から呼び、つながらない場合は起動を止めて原因を出す。
 */

import { db, describeOdbcError } from './db/index.js';
import { config, describeConnection } from './config.js';

const checks = [
  ['事業セグメント', 'SELECT COUNT(*) AS C FROM dbo.m_segment;'],
  ['利用者', 'SELECT COUNT(*) AS C FROM dbo.m_user;'],
  ['機能 (権限)', 'SELECT COUNT(*) AS C FROM dbo.m_feature;'],
  ['区画 (①)', 'SELECT COUNT(*) AS C FROM dbo.t_house_lot;'],
  ['開発プロジェクト (②)', 'SELECT COUNT(*) AS C FROM dbo.t_dev_project;'],
  ['賃貸契約 (③)', 'SELECT COUNT(*) AS C FROM dbo.t_lease_contract;'],
  ['入居契約 (④)', 'SELECT COUNT(*) AS C FROM dbo.t_care_contract;'],
  ['引渡し物件 (⑤)', 'SELECT COUNT(*) AS C FROM dbo.t_delivered_property;'],
  ['請求', 'SELECT COUNT(*) AS C FROM dbo.t_invoice;'],
];

const error = await db.testConnection();
if (error) {
  console.error(`[エラー] データベースに接続できません : ${describeConnection()}`);
  console.error(`         ${error}`);
  console.error('');
  console.error('  1. SQL Server (SQLEXPRESS) のサービスが起動しているか');
  console.error('  2. Windows 版の setup-database.cmd でデータベースを作成したか');
  console.error('  3. 接続先を変える場合は環境変数 HOUSING_SQL_SERVER / HOUSING_DATABASE');
  process.exit(2);
}

console.log(`接続できました : ${describeConnection()}`);

try {
  for (const [label, sql] of checks) {
    const count = await db.scalar(sql);
    console.log(`  ${label.padEnd(22, '　')} ${String(count).padStart(6)} 件`);
  }
} catch (e) {
  console.error(`[エラー] テーブルを読めません : ${describeOdbcError(e)}`);
  console.error('         Windows 版の setup-database.cmd を実行してください。');
  process.exit(3);
}

console.log('');
console.log(`画面は http://localhost:${config.port}/ で開きます。`);
process.exit(0);
