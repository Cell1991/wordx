[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "      ⚔️ CROSSWORD GAME - SERVER LAUNCHER ⚔️" -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Please choose launch mode:"
Write-Host "[1] Docker Compose (Full Stack + PostgreSQL + Gateway + Ngrok) - Recommended" -ForegroundColor Green
Write-Host "[2] Local Dev Mode (FastAPI SQLite + Next.js + Ngrok)" -ForegroundColor Magenta
Write-Host "[3] Stop all running services" -ForegroundColor Red
Write-Host ""

$choice = Read-Host "Enter choice (1, 2, or 3, default is 1)"
if ([string]::IsNullOrWhiteSpace($choice)) { $choice = "1" }

$rootPath = $PSScriptRoot

if ($choice -eq "1") {
    Write-Host "`n[1/3] Checking Docker Desktop..." -ForegroundColor Yellow
    docker info 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Docker Desktop is not running. Starting Docker Desktop..." -ForegroundColor Yellow
        if (Test-Path "C:\Program Files\Docker\Docker\Docker Desktop.exe") {
            Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
        }
        Write-Host "Waiting for Docker engine to become ready (this may take 20-40 seconds)..." -ForegroundColor Gray
        while ($true) {
            Start-Sleep -Seconds 3
            docker info 2>&1 | Out-Null
            if ($LASTEXITCODE -eq 0) { break }
            Write-Host "." -NoNewline -ForegroundColor Gray
        }
        Write-Host "`nDocker Engine is ready!" -ForegroundColor Green
    }

    Write-Host "`n[2/3] Launching containers with Docker Compose..." -ForegroundColor Yellow
    docker compose up -d

    Write-Host "`n[3/3] Checking services..." -ForegroundColor Yellow
    docker compose ps

    Write-Host "`n========================================================" -ForegroundColor Green
    Write-Host " Server is UP and RUNNING!" -ForegroundColor Green
    Write-Host " - Local Web:    http://localhost:3000 (or http://localhost:8090)"
    Write-Host " - Backend API:  http://localhost:8000/docs"
    Write-Host " - Public URL:   https://driven-display-slingshot.ngrok-free.dev"
    Write-Host "========================================================`n" -ForegroundColor Green
}
elseif ($choice -eq "2") {
    Write-Host "`n[1/3] Starting Backend (FastAPI + SQLite)..." -ForegroundColor Yellow
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$rootPath\backend'; python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload"

    Write-Host "[2/3] Starting Frontend (Next.js)..." -ForegroundColor Yellow
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$rootPath\frontend'; npm run dev"

    Write-Host "[3/3] Starting Ngrok Tunnel..." -ForegroundColor Yellow
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "ngrok http 3000 --domain driven-display-slingshot.ngrok-free.dev"

    Write-Host "`n========================================================" -ForegroundColor Green
    Write-Host " Local servers launched in separate PowerShell windows!" -ForegroundColor Green
    Write-Host " - Web Client: http://localhost:3000"
    Write-Host " - Backend:    http://localhost:8000/docs"
    Write-Host " - Public URL: https://driven-display-slingshot.ngrok-free.dev"
    Write-Host "========================================================`n" -ForegroundColor Green
}
elseif ($choice -eq "3") {
    Write-Host "`nStopping Docker containers..." -ForegroundColor Yellow
    docker compose down
    Write-Host "Stopping local processes..." -ForegroundColor Yellow
    Stop-Process -Name ngrok -ErrorAction SilentlyContinue
    Write-Host "Done! All services stopped." -ForegroundColor Green
}
else {
    Write-Host "Invalid choice." -ForegroundColor Red
}
