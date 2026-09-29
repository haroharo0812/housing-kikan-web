/**
 * テストの共通部品。
 *
 * 業務データは Windows 版と同じ SQL Server を見るため、
 * テストは「実行前後で件数が変わらない」か「差分で確かめる」形にする。
 * 何度流しても結果が変わらないようにしておかないと、2 回目から落ちる。
 */

import { createApp } from '../server/src/index.js';
import { db } from '../server/src/db/index.js';

const LOGIN_ID = process.env.HOUSING_TEST_USER ?? 'buchou';
const PASSWORD = process.env.HOUSING_TEST_PASSWORD ?? 'Password1!';

let server = null;
let baseUrl = null;

/** テスト用にサーバーを立てる (ポートは OS に選ばせる)。 */
export async function startServer() {
  if (server) return baseUrl;

  const app = createApp();
  server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  return baseUrl;
}

export async function stopServer() {
  if (!server) return;
  await new Promise((resolve) => server.close(resolve));
  server = null;
  baseUrl = null;
}

/** データベースに触れるか。触れないテストは skip する。 */
export async function dbAvailable() {
  try {
    await db.scalar('SELECT 1 AS Ok;');
    return true;
  } catch {
    return false;
  }
}

/** ログイン済みのクライアント。Cookie を持ち回る。 */
export async function login(loginId = LOGIN_ID, password = PASSWORD) {
  const url = await startServer();
  const res = await fetch(`${url}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId, password }),
  });

  const body = await res.json();
  if (!res.ok) throw new Error(`ログインできません: ${body.error ?? res.status}`);

  const cookie = (res.headers.getSetCookie?.() ?? [])
    .map((c) => c.split(';')[0]).join('; ');

  const call = async (method, path, payload) => {
    const r = await fetch(`${url}${path}`, {
      method,
      headers: payload === undefined
        ? { Cookie: cookie }
        : { Cookie: cookie, 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (!r.ok) {
      const e = new Error(data?.error ?? `HTTP ${r.status}`);
      e.status = r.status;
      e.detail = data?.detail;
      throw e;
    }
    return data;
  };

  return {
    user: body.user,
    features: body.features,
    baseUrl: url,
    cookie,
    get: (path, query) => call('GET', query ? `${path}?${new URLSearchParams(
      Object.entries(query).filter(([, v]) => v !== null && v !== undefined && v !== ''))}` : path),
    post: (path, payload = {}) => call('POST', path, payload),
    del: (path) => call('DELETE', path),
    /** 認証ヘッダを付けずに呼ぶ (401 の確認用)。 */
    anonymous: async (path) => {
      const r = await fetch(`${url}${path}`);
      return { status: r.status, body: await r.json().catch(() => null) };
    },
  };
}
