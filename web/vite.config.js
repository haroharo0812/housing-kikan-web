import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * 開発中は Vite (7112) が画面を配り、/api だけをサーバー (7111) へ回す。
 * ビルドすると dist に出力され、本番はサーバーが同じポートで配る。
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 7112,
    proxy: {
      '/api': { target: 'http://localhost:7111', changeOrigin: false },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
  },
});
