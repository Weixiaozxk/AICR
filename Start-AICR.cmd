@echo off
cd /d "%~dp0"
start "" /b node review\ui.mjs
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:4317
pause
