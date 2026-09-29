@echo off
rem ===================================================================
rem  住宅総合販売企業 基幹システム (ブラウザ版) の起動
rem
rem  サーバーを立ち上げて、既定のブラウザで開きます。
rem  止めるときは、この黒い画面で Ctrl + C を押してください。
rem ===================================================================
setlocal
cd /d "%~dp0"

if not exist "web\dist\index.html" (
  echo 画面がまだビルドされていません。先に install.cmd を実行してください。
  pause
  exit /b 1
)

start "" http://localhost:7111/
node server\src\index.js

echo.
echo サーバーを終了しました。
pause
