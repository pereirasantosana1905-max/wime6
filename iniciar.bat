@echo off
chcp 65001 >nul
title WIME - Servidor
setlocal

if /I "%~1"=="local" set DB_CLIENT=sqlite

cd /d "%~dp0backend"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [ERRO] Node.js nao foi encontrado. Instale em https://nodejs.org e execute novamente.
  echo.
  pause
  exit /b 1
)

if not exist ".env" if exist ".env.example" copy ".env.example" ".env" >nul

if not exist "node_modules" (
  echo Instalando dependencias pela primeira vez, aguarde...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [ERRO] Falha ao instalar dependencias.
    pause
    exit /b 1
  )
)

start "" cmd /c "timeout /t 4 >nul & start http://localhost:3000"

node servidor-principal.js
echo.
pause
