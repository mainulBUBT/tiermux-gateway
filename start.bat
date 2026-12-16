@echo off
REM Double-click this to set up TierMux Gateway.
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node is not installed.
  echo   Get it from https://nodejs.org/en/download ^(version 22.5 or newer^),
  echo   then double-click this file again.
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo   Installing dependencies ^(first run only^)...
  call npm ci --silent --no-audit --no-fund || call npm install --silent --no-audit --no-fund
)

node setup.mjs
pause
