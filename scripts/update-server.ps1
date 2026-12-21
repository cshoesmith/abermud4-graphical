<#
  One-command update & rebuild script for the dedicated server PC (192.168.0.222).
  Run this after OneDrive syncs new changes from your dev PC (zero Node.js required).

  Usage:
    powershell -ExecutionPolicy Bypass -File .\scripts\update-server.ps1
#>
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
Set-Location $RootDir

Write-Host "`n=== AberMUD IV — Rebuild & Restart Live Server ===`n" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $RootDir ".env"))) {
  throw "Missing .env in $RootDir."
}

docker compose --env-file .env -f docker-compose.yml -f docker-compose.cloudflare.yml up --build -d
if ($LASTEXITCODE -ne 0) { throw "docker compose up failed." }

Write-Host "`nVerifying health endpoints..." -ForegroundColor Yellow
foreach ($check in @(
  @{ Url = "http://127.0.0.1:6780/api/health"; Label = "Local Docker Bridge" },
  @{ Url = "https://abermud.online/api/health"; Label = "Public Cloudflare Domain" }
)) {
  $passed = $false
  for ($i = 1; $i -le 15; $i++) {
    try {
      $resp = Invoke-RestMethod -Uri $check.Url -TimeoutSec 5
      if ($resp.ok -eq $true) {
        Write-Host "  [OK] $($check.Label) ($($check.Url))" -ForegroundColor Green
        $passed = $true
        break
      }
    } catch {}
    Start-Sleep -Seconds 2
  }
  if (-not $passed) {
    Write-Host "  [FAIL] $($check.Label) ($($check.Url))" -ForegroundColor Red
    exit 1
  }
}

Write-Host "`n=== Server updated and healthy! ===`n" -ForegroundColor Green
