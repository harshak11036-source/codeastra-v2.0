# ============================================================
# BriefReady - Single-Host Launcher (Windows PowerShell)
#
#   .\start.ps1             # build if needed, serve on :8000
#   .\start.ps1 --rebuild   # force a fresh frontend build
#   $env:PORT=9000; .\start.ps1
#
# One link serves the React app AND the API:
#   http://localhost:8000
# ============================================================
param(
    [string]$Rebuild = ""
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$Port = if ($env:PORT) { $env:PORT } else { "8000" }

# 1. Frontend build
if ($Rebuild -eq "--rebuild" -or -not (Test-Path "frontend\dist")) {
    Write-Host "==> Building frontend (frontend/dist)..." -ForegroundColor Cyan
    Push-Location frontend
    try {
        if (Test-Path package-lock.json) { npm ci } else { npm install }
        if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
    } finally {
        Pop-Location
    }
} else {
    Write-Host "==> Using existing frontend build (frontend/dist)"
}

# 2. Backend virtualenv
if (-not (Test-Path "backend\venv\Scripts\python.exe")) {
    Write-Host "==> Creating backend virtualenv..." -ForegroundColor Cyan
    python -m venv backend\venv
    .\backend\venv\Scripts\python.exe -m pip install -r backend\requirements.txt
}

# 3. Launch (FastAPI serves the SPA at /)
Write-Host "==> Starting BriefReady on http://localhost:$Port" -ForegroundColor Green
Push-Location backend
try {
    .\venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port $Port
} finally {
    Pop-Location
}
