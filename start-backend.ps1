# BriefReady - local backend (SQLite, no Docker)
# Run this in its own PowerShell window, or use .\start-local.ps1 to launch both.

$ErrorActionPreference = "Stop"
$backend = Join-Path $PSScriptRoot "backend"
Set-Location $backend

# Local-only settings. These match the demo seed data in test.db.
$env:SECRET_KEY = "test-secret-key-min-32-characters-long"
$env:ENCRYPTION_KEY = "Yj9Kq8vGx7N3mP2sR5tY8uI1oP4aS6dF9gH2jK5lM8n="
$env:DATABASE_URL = "sqlite:///./test.db"
$env:APP_ENV = "development"
$env:DEBUG = "true"
$env:FRONTEND_URL = "http://localhost:5173"

python -c "import fastapi, uvicorn" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Backend dependencies are missing. Install them with:" -ForegroundColor Yellow
    Write-Host "  python -m pip install -r backend/requirements.txt"
    exit 1
}

# First run: create tables and seed the demo account/project.
$seedNeeded = $true
if (Test-Path "test.db") {
    $count = python -c "import sqlite3; print(sqlite3.connect('test.db').execute('select count(*) from profiles').fetchone()[0])" 2>$null
    if ($LASTEXITCODE -eq 0 -and [int]$count -gt 0) { $seedNeeded = $false }
}

if ($seedNeeded) {
    Write-Host "Seeding demo data (first run)..." -ForegroundColor Cyan
    python test_all_features.py
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Seeding failed. See the output above." -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "BriefReady API:  http://127.0.0.1:8000" -ForegroundColor Green
Write-Host "API docs:        http://127.0.0.1:8000/docs" -ForegroundColor DarkGray
Write-Host "Demo login:      test@briefready.in / password" -ForegroundColor Green
Write-Host ""

python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
