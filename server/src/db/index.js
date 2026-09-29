/**
 * 業務データベースへの入口。
 *
 * Windows 版と同じ HousingErpDb を読み書きする。
 * 接続は 1 つだけなので、ここで作ったものを各サービスが使い回す。
 */

import { Db } from './database.js';
import { config } from '../config.js';

export const db = new Db(config.sqlServer, config.database);

export * from './values.js';
export { describeOdbcError } from './database.js';
