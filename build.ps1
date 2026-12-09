# ============================================================
# BriefReady - Build Script (Windows PowerShell)
# Builds the frontend (frontend/dist) and installs backend deps.
#
#   .\build.ps1
#
# After building, run .\start.ps1 to serve everything on :8000
# ============================================================
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "==> Checking prerequisites..." -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 18+ is required (https://nodejs.org)" }
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { throw "Python 3.11+ is required (https://python.org)" }

# ---------- Frontend ----------
Write-Host "==> Building frontend (frontend/dist)..." -ForegroundColor Cyan
Push-Location frontend
try {
    if (Test-Path package-lock.json) {
        npm ci
    } else {
        npm install
    }
    if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
} finally {
    Pop-Location
}

# ---------- Backend ----------
Write-Host "==> Setting up backend virtualenv..." -ForegroundColor Cyan
Push-Location backend
try {
    if (-not (Test-Path venv\Scripts\python.exe)) {
        python -m venv venv
    }
    .\venv\Scripts\python.exe -m pip install --upgrade pip --quiet
    .\venv\Scripts\python.exe -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw "pip install failed" }
} finally {
    Pop-Location
}

Write-Host ""
Write-Host "Build complete!" -ForegroundColor Green
Write-Host "  Frontend build : frontend\dist"
Write-Host "  Backend venv   : backend\venv"
Write-Host ""
Write-Host "Start locally with: .\start.ps1" -ForegroundColor Yellow
Write-Host "Or deploy with   : docker compose -f docker-compose.prod.yml up --build -d"
