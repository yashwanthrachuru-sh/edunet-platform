@echo off
setlocal
title EduNet Backend Server
chcp 65001 >nul

REM ============================================================
REM  EduNet — Start Backend Server (double-click to run)
REM  - Installs dependencies (only the first time / if missing)
REM  - Starts the API server on http://localhost:5000
REM ============================================================

cd /d "%~dp0backend"

REM --- Check Node.js is available ---
where node >nul 2>nul
if not errorlevel 1 goto :have_node
echo.
echo [ERROR] Node.js was not found on your PATH.
echo         Install it from https://nodejs.org (LTS version),
echo         then double-click this file again.
echo.
pause
exit /b 1

:have_node
REM --- Install dependencies if missing ---
if exist "node_modules" goto :skip_install
echo [1/2] Installing dependencies (npm install)... this may take a minute.
call npm install --no-audit --no-fund
if errorlevel 1 goto :install_failed
goto :run_server

:skip_install
echo [1/2] Dependencies already installed.
echo        To force a refresh, delete the "backend\node_modules" folder
echo        and run this file again.

:run_server
echo.
echo [2/2] Starting EduNet API server...
echo        Open http://localhost:5000 in your browser.
echo        Press Ctrl+C to stop the server.
echo.
call node server.js

echo.
echo Server stopped.
pause
exit /b 0

:install_failed
echo.
echo [ERROR] npm install failed. Check your internet connection and try again.
pause
exit /b 1
