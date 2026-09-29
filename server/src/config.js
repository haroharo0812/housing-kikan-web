/**
 * 起動時の設定。
 *
 * 既定値は Windows 版 (HousingErp.App) と同じ接続先にしてある。
 * 環境変数で上書きできるようにしておき、別の PC へ移すときは
 * HOUSING_SQL_SERVER / HOUSING_DATABASE だけを変えれば動くようにする。
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** server フォルダ。export フォルダなどの基準にする。 */
export const serverRoot = path.resolve(here, '..');

/** リポジトリのルート。db フォルダと web フォルダの親。 */
export const projectRoot = path.resolve(serverRoot, '..');

export const config = {
  /** 待ち受けポート。 */
  port: Number(process.env.PORT ?? 7111),

  /** SQL Server の接続先。Windows 版の appsettings.json と同じ既定値。 */
  sqlServer: process.env.HOUSING_SQL_SERVER ?? '.\\SQLEXPRESS',

  /** 業務データベース。 */
  database: process.env.HOUSING_DATABASE ?? 'HousingErpDb',

  /** CSV の出力先。 */
  exportDir: process.env.HOUSING_EXPORT_DIR ?? path.join(serverRoot, 'export'),

  /** ビルド済みの画面 (web/dist)。開発中は Vite が別ポートで配信する。 */
  webDist: path.join(projectRoot, 'web', 'dist'),

  /** ログインの保持時間 (時間)。 */
  sessionHours: Number(process.env.HOUSING_SESSION_HOURS ?? 12),

  /** リバースプロキシの後ろに置くか。 */
  trustProxy: process.env.HOUSING_TRUST_PROXY === '1',
};

/** 画面やログに出す短い説明。資格情報は含めない。 */
export function describeConnection() {
  return `${config.sqlServer} / ${config.database}`;
}
