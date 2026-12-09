@echo off
chcp 65001 >nul
title 穿越布料｜全球服裝設計實驗室
cd /d "%~dp0"
set PORT=8080
echo.
echo  正在啟動「穿越布料｜全球服裝設計實驗室」...
echo  啟動後瀏覽器會自動開啟 http://localhost:%PORT%/
echo  展場結束時，關閉這個黑色視窗即可。
echo.
python -c "import sys" >nul 2>nul
if %errorlevel%==0 (
  start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:%PORT%/'"
  python -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)
py -c "import sys" >nul 2>nul
if %errorlevel%==0 (
  start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:%PORT%/'"
  py -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Port %PORT%
