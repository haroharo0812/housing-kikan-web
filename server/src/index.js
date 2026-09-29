/**
 * 起動の入り口。
 *
 * API と、ビルド済みの画面 (web/dist) を同じポートで配る。
 * 業務データは Windows 版と同じ SQL Server の HousingErpDb を直接見る。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';

import { config, describeConnection } from './config.js';
import { api } from './routes/index.js';
import { db, describeOdbcError } from './db/index.js';
import { BusinessError } from './lib/errors.js';

export function createApp() {
  const app = express();

  if (config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  /** 死活確認。ログイン不要。 */
  app.get('/api/health', async (req, res) => {
    try {
      await db.scalar('SELECT 1 AS Ok;');
      res.json({ ok: true, connection: describeConnection() });
    } catch (e) {
      res.status(503).json({ ok: false, connection: describeConnection(), error: describeOdbcError(e) });
    }
  });

  app.use('/api', api);

  // API の想定外パスは JSON で返す (画面の HTML を返さない)
  app.use('/api', (req, res) => {
    res.status(404).json({ error: `そのAPIはありません (${req.method} ${req.originalUrl})` });
  });

  /*---- 画面 ----*/
  const indexHtml = path.join(config.webDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(config.webDist, { index: false, maxAge: '1h' }));
    // 画面側のルーティングはブラウザで解決するため、残りはすべて index.html
    app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(indexHtml));
  } else {
    app.get(/^(?!\/api\/).*/, (req, res) => {
      res.status(503).type('html').send(`<!doctype html><meta charset="utf-8">
<title>画面が未ビルド</title>
<body style="font-family:'Meiryo UI',sans-serif;padding:40px;line-height:1.8">
<h1>画面がまだビルドされていません</h1>
<p><code>${config.webDist}</code> が見つかりません。</p>
<p>プロジェクトのフォルダで <code>npm run build</code> を実行してから、もう一度開いてください。</p>
<p>開発中は <code>npm run dev</code> で Vite 側 (http://localhost:7112) を開きます。</p>
</body>`);
    });
  }

  /*---- 例外の共通処理 ----*/
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof BusinessError || err?.isBusiness) {
      res.status(err.status ?? 400).json({ error: err.message });
      return;
    }

    const detail = describeOdbcError(err);
    console.error(`[error] ${req.method} ${req.originalUrl}\n${detail}`);
    res.status(500).json({
      error: 'サーバー側で想定外のエラーが発生しました。',
      detail,
    });
  });

  return app;
}

/** 直接起動されたときだけ待ち受ける (テストからは createApp だけを使う)。 */
const invokedDirectly = !!process.argv[1]
  && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedDirectly) {
  const app = createApp();

  try {
    await db.scalar('SELECT 1 AS Ok;');
    console.log(`データベースに接続しました : ${describeConnection()}`);
  } catch (e) {
    console.error('データベースに接続できません。');
    console.error(describeOdbcError(e));
    console.error('SQL Server (SQLEXPRESS) が起動しているか、db フォルダのスクリプトを流したかを確認してください。');
    process.exit(1);
  }

  app.listen(config.port, () => {
    console.log('');
    console.log('  住宅総合販売企業 基幹システム (Web 版)');
    console.log(`  → http://localhost:${config.port}/ をブラウザで開いてください`);
    console.log('');
    console.log('  停止するには Ctrl + C を押します。');
    console.log('');
  });
}
