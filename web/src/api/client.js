/**
 * サーバーとのやり取り。
 *
 * 失敗したときは、サーバーが返した日本語の文言をそのまま例外に載せる。
 * 画面はその文言を出すだけでよい。
 */

export class ApiError extends Error {
  constructor(message, status, detail = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.needsLogin = status === 401;
  }
}

async function request(method, path, { body = null, query = null } = {}) {
  const url = new URL(path, window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === null || v === undefined || v === '') continue;
      url.searchParams.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === null ? {} : { 'Content-Type': 'application/json' },
      body: body === null ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('サーバーに接続できません。起動しているか確認してください。', 0);
  }

  const text = await response.text();
  const data = text ? safeJson(text) : null;

  if (!response.ok) {
    throw new ApiError(
      data?.error ?? `サーバーがエラーを返しました (${response.status})`,
      response.status,
      data?.detail ?? null);
  }

  return data;
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { error: text.slice(0, 300) };
  }
}

export const api = {
  get: (path, query) => request('GET', path, { query }),
  post: (path, body) => request('POST', path, { body: body ?? {} }),
  del: (path) => request('DELETE', path),
};
