@echo off
REM Double-clickable wrapper for start-local.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1"
pause
