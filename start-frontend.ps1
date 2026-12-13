# BriefReady - local frontend (Vite dev server)
# Run this in its own PowerShell window, or use .\start-local.ps1 to launch both.

$ErrorActionPreference = "Stop"
$frontend = Join-Path $PSScriptRoot "frontend"
Set-Location $frontend

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing frontend dependencies (first run)..." -ForegroundColor Cyan
    npm install
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host ""
Write-Host "BriefReady Web:  http://localhost:5173" -ForegroundColor Green
Write-Host "The dev server proxies /api to http://localhost:8000." -ForegroundColor DarkGray
Write-Host ""

npm run dev -- --host 127.0.0.1 --port 5173
