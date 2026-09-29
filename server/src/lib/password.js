/**
 * パスワードの照合と作成。
 *
 * Windows 版 (HousingErp.Core/Services/PasswordHasher.cs) と同じ形式を使う。
 * 同じデータベースを読むため、形式が違うとログインできない。
 *
 *   pbkdf2$<反復回数>$<ソルト(Base64)>$<ハッシュ(Base64)>
 *   PBKDF2-HMAC-SHA256 / ソルト 16 バイト / 鍵長 32 バイト / 反復 100,000 回
 */

import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

export const ITERATIONS = 100_000;
const SALT_SIZE = 16;
const KEY_SIZE = 32;

/** 新しいハッシュを作る。 */
export function create(password) {
  const salt = randomBytes(SALT_SIZE);
  const hash = derive(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function derive(password, salt, iterations) {
  return pbkdf2Sync(Buffer.from(String(password ?? ''), 'utf8'), salt, iterations, KEY_SIZE, 'sha256');
}

/** 保存された文字列と照合する。形式が壊れていても例外にせず false。 */
export function verify(password, stored) {
  if (!stored) return false;

  const parts = String(stored).split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;

  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations <= 0) return false;

  let salt;
  let expected;
  try {
    salt = Buffer.from(parts[2], 'base64');
    expected = Buffer.from(parts[3], 'base64');
  } catch {
    return false;
  }
  if (salt.length === 0 || expected.length === 0) return false;

  const actual = derive(password, salt, iterations);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

/** パスワードの強度チェック。問題がなければ null。 */
export function validateStrength(password) {
  const value = String(password ?? '');
  if (value === '') return 'パスワードを入力してください。';
  if (value.length < 8) return 'パスワードは8文字以上にしてください。';
  if (value.length > 128) return 'パスワードは128文字以内にしてください。';

  const kinds =
    (/[A-Z]/.test(value) ? 1 : 0) +
    (/[a-z]/.test(value) ? 1 : 0) +
    (/[0-9]/.test(value) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(value) ? 1 : 0);

  return kinds < 3
    ? '英大文字・英小文字・数字・記号のうち3種類以上を含めてください。'
    : null;
}
