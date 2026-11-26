@echo off
chcp 65001 >nul
title Crossword Game Launcher

echo ========================================================
echo       ⚔️ CROSSWORD GAME - SERVER LAUNCHER ⚔️
echo ========================================================
echo.
echo Please choose launch mode:
echo [1] Docker Compose (Full Stack + PostgreSQL + Gateway + Ngrok) - Recommended
echo [2] Local Dev Mode (FastAPI SQLite + Next.js + Ngrok)
echo [3] Stop all running services
echo.
set /p choice="Enter choice (1, 2, or 3, default is 1): "

if "%choice%"=="" set choice=1

if "%choice%"=="1" goto docker_mode
if "%choice%"=="2" goto local_mode
if "%choice%"=="3" goto stop_mode

echo Invalid choice. Exiting.
pause
exit /b 1

:docker_mode
echo.
echo [1/3] Checking Docker Desktop...
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo Docker Desktop is not running. Starting Docker Desktop...
    if exist "C:\Program Files\Docker\Docker\Docker Desktop.exe" (
        start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    )
    echo Waiting for Docker engine to become ready (this may take 20-40 seconds)...
    :wait_docker
    timeout /t 3 /nobreak >nul
    docker info >nul 2>&1
    if %errorlevel% neq 0 (
        goto wait_docker
    )
    echo Docker Engine is ready!
)

echo [2/3] Launching containers with Docker Compose...
docker compose up -d

echo [3/3] Checking services...
docker compose ps
echo.
echo ========================================================
echo  Server is UP and RUNNING!
echo  - Local Web:    http://localhost:3000 (or http://localhost:8090)
echo  - Backend API:  http://localhost:8000/docs
echo  - Public URL:   https://driven-display-slingshot.ngrok-free.dev
echo ========================================================
pause
exit /b 0

:local_mode
echo.
echo [1/3] Starting Backend (FastAPI + SQLite)...
start "Crossword Backend (Port 8000)" cmd /k "cd /d %~dp0backend && python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload"

echo [2/3] Starting Frontend (Next.js)...
start "Crossword Frontend (Port 3000)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo [3/3] Starting Ngrok Tunnel...
start "Crossword Ngrok Tunnel" cmd /k "ngrok http 3000 --domain driven-display-slingshot.ngrok-free.dev"

echo.
echo ========================================================
echo  Local servers launched in separate terminal windows!
echo  - Web Client: http://localhost:3000
echo  - Backend:    http://localhost:8000/docs
echo  - Public URL: https://driven-display-slingshot.ngrok-free.dev
echo ========================================================
pause
exit /b 0

:stop_mode
echo.
echo Stopping Docker containers...
docker compose down
echo Stopping local processes...
taskkill /f /im ngrok.exe >nul 2>&1
echo Done! All services stopped.
pause
exit /b 0
