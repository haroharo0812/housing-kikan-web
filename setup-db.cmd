@echo off
rem ===================================================================
rem  データベース (HousingErpDb) の作成
rem
rem  Windows 版 (housing-kikan-system) と同じデータベースです。
rem  既に作ってある場合は、実行する必要はありません。
rem  実行すると中身がすべて作り直され、入力したデータは消えます。
rem ===================================================================
setlocal
cd /d "%~dp0"

set SERVER=.\SQLEXPRESS
if not "%~1"=="" set SERVER=%~1

where sqlcmd >nul 2>&1
if errorlevel 1 (
  echo sqlcmd が見つかりません。SQL Server のコマンドラインツールを入れてください。
  pause
  exit /b 1
)

echo 接続先: %SERVER%
echo.
echo ** いまの HousingErpDb の中身は失われます **
choice /c YN /m "続けますか"
if errorlevel 2 exit /b 0

rem -f 65001 : .sql は BOM 無し UTF-8。付けないと cp932 として読まれて日本語が壊れる
echo [1/3] テーブルとビューを作ります...
sqlcmd -S "%SERVER%" -E -b -f 65001 -i "db\01_schema.sql"
if errorlevel 1 goto :failed

echo [2/3] マスタを入れます...
sqlcmd -S "%SERVER%" -E -b -f 65001 -d HousingErpDb -i "db\02_master_seed.sql"
if errorlevel 1 goto :failed

echo [3/3] デモデータを入れます...
sqlcmd -S "%SERVER%" -E -b -f 65001 -d HousingErpDb -i "db\03_demo_seed.sql"
if errorlevel 1 goto :failed

echo.
echo できました。利用者はすべて Password1! で入れます (admin / buchou / tanto1 など)。
echo.
pause
exit /b 0

:failed
echo.
echo 途中で失敗しました。上のメッセージを確認してください。
echo.
pause
exit /b 1
