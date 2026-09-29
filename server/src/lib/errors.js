/**
 * 業務上の理由で止めるときの例外。
 *
 * Windows 版が InvalidOperationException に文言を載せて投げていたものに対応する。
 * これで投げたものだけが、画面にそのまま出してよいメッセージとして扱われる。
 * それ以外の例外は「想定外」として、利用者には一般的な文言を返す。
 */
export class BusinessError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'BusinessError';
    this.status = status;
    this.isBusiness = true;
  }
}

/** 入力が足りない・形式が違う。 */
export function invalid(message) {
  return new BusinessError(message, 400);
}

/** ログインしていない。 */
export function unauthorized(message = 'ログインしてください。') {
  return new BusinessError(message, 401);
}

/** 権限が足りない。 */
export function forbidden(message = 'この操作を行う権限がありません。') {
  return new BusinessError(message, 403);
}

/** 対象が見つからない。 */
export function notFound(message = '対象が見つかりません。') {
  return new BusinessError(message, 404);
}

/** 条件を満たしていなければ止める。 */
export function ensure(condition, message) {
  if (!condition) throw new BusinessError(message, 400);
}
