# BriefReady - start backend + frontend locally without Docker.
# Opens one PowerShell window per service. Close a window to stop that service.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

$backendScript = Join-Path $root "start-backend.ps1"
$frontendScript = Join-Path $root "start-frontend.ps1"

if (-not (Test-Path $backendScript)) { throw "start-backend.ps1 is missing" }
if (-not (Test-Path $frontendScript)) { throw "start-frontend.ps1 is missing" }

Start-Process powershell -ArgumentList @(
    "-NoExit", "-ExecutionPolicy", "Bypass", "-File", "`"$backendScript`""
)

Start-Process powershell -ArgumentList @(
    "-NoExit", "-ExecutionPolicy", "Bypass", "-File", "`"$frontendScript`""
)

Write-Host ""
Write-Host "Starting BriefReady..." -ForegroundColor Green
Write-Host ""
Write-Host "  Web app:  http://localhost:5173" -ForegroundColor Cyan
Write-Host "  API docs: http://127.0.0.1:8000/docs" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Demo login: test@briefready.in / password" -ForegroundColor Yellow
Write-Host ""
Write-Host "Backend and frontend each open in their own window." -ForegroundColor DarkGray
Write-Host "The first backend start seeds demo data and can take ~30 seconds." -ForegroundColor DarkGray
Write-Host "Allow ~10 seconds after startup before opening the web app." -ForegroundColor DarkGray
