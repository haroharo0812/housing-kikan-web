/**
 * 伝票番号の採番。
 *
 * 「接頭辞 - 年 - 連番」の形で払い出す (例 : SC-2026-014)。
 * 連番は t_number_sequence を UPDLOCK で取ってから 1 つ進めるため、
 * 同じ接頭辞・同じ年での重複は起きない。
 *
 * Windows 版の NumberGenerator.cs と同じ番号体系。
 * 同じデータベースを共有するので、どちらから登録しても番号は続きになる。
 */

import { today } from '../lib/dates.js';

/**
 * 番号を 1 つ払い出す。必ずトランザクションの中で呼ぶ
 * (伝票の登録と同じ単位にしないと、失敗したときに番号が飛ぶ)。
 */
export async function nextNumber(tx, prefix, date = null) {
  const year = String(date ?? today()).slice(0, 4);
  const key = `${prefix}-${year}`;

  const current = await tx.scalar(
    `SELECT LastNumber FROM dbo.t_number_sequence WITH (UPDLOCK, HOLDLOCK)
     WHERE SequenceKey = @Key;`,
    { Key: key });

  let next;
  if (current === null || current === undefined) {
    next = 1;
    await tx.execute(
      `INSERT INTO dbo.t_number_sequence (SequenceKey, LastNumber) VALUES (@Key, @N);`,
      { Key: key, N: next });
  } else {
    next = Number(current) + 1;
    await tx.execute(
      `UPDATE dbo.t_number_sequence SET LastNumber = @N, UpdatedAt = SYSDATETIME()
       WHERE SequenceKey = @Key;`,
      { N: next, Key: key });
  }

  return `${prefix}-${year}-${String(next).padStart(3, '0')}`;
}
