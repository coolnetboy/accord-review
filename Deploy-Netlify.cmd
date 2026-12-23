@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.13 or later from https://nodejs.org/ and run again.
  pause
  exit /b 1
)
chcp 65001 >nul
node scripts/deploy.mjs
pause
