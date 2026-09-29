@echo off
rem ===================================================================
rem  住宅総合販売企業 基幹システム (ブラウザ版) の準備
rem
rem  1) サーバーと画面の依存関係を入れる
rem  2) 画面をビルドする
rem
rem  データベースは Windows 版と同じ HousingErpDb を使います。
rem  まだ作っていない場合は db\ の SQL を順に流してください (README 参照)。
rem ===================================================================
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js が見つかりません。https://nodejs.org/ から LTS 版を入れてください。
  pause
  exit /b 1
)

echo [1/3] サーバーの依存関係を入れます...
call npm --prefix server install
if errorlevel 1 goto :failed

echo [2/3] 画面の依存関係を入れます...
call npm --prefix web install
if errorlevel 1 goto :failed

echo [3/3] 画面をビルドします...
call npm --prefix web run build
if errorlevel 1 goto :failed

echo.
echo 準備ができました。start.cmd で起動できます。
echo.
pause
exit /b 0

:failed
echo.
echo 途中で失敗しました。上のメッセージを確認してください。
echo.
pause
exit /b 1
