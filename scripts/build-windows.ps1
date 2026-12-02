# Builds Ultimatecord on Windows. Works whether or not git is installed.
$ErrorActionPreference = "Stop"

if (-not (Get-Command git -ErrorAction SilentlyContinue) -or -not (Test-Path ".git")) {
    $env:VENCORD_HASH = "custom"
    $env:VENCORD_REMOTE = "scoobs49783/Ultimatecord"
    Write-Host "git repo not available, using fallback build labels."
}

pnpm build --disable-updater @args
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (Test-Path "dist\patcher.js") { Write-Host "Build OK: dist\patcher.js exists." }
else { Write-Host "Build finished but dist\patcher.js is missing." -ForegroundColor Red; exit 1 }
