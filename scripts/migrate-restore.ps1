<#
  One-time migration & restore script for a dedicated Docker Desktop PC (e.g. 192.168.0.222).
  Zero Node.js required — only Docker Desktop + PowerShell.

  What it does:
    1. Finds the newest player backup in .\backups\ (or uses -BackupFile)
    2. Creates Docker volume `abermud4-graphical_abermud_player_data`
    3. Restores player accounts, explored maps & suggestions with UID 10001 ownership
    4. Builds & starts `abermud4-graphical` + `abermud4-cloudflared`
    5. Verifies local (127.0.0.1:6780) and public (https://abermud.online) health endpoints

  Usage:
    powershell -ExecutionPolicy Bypass -File .\scripts\migrate-restore.ps1
#>
param(
  [string]$BackupFile = ""
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
Set-Location $RootDir

Write-Host "`n=== AberMUD IV — Dedicated PC Migration & Restore ===`n" -ForegroundColor Cyan

# 1. Pre-flight checks
if (-not (Test-Path (Join-Path $RootDir ".env"))) {
  throw "Missing .env in $RootDir. Ensure OneDrive has synced .env before running."
}
docker info *> $null
if ($LASTEXITCODE -ne 0) {
  throw "Docker Desktop is not running. Start Docker Desktop and try again."
}

# 2. Pick backup archive
$BackupsDir = Join-Path $RootDir "backups"
if (-not $BackupFile) {
  $latest = Get-ChildItem -Path $BackupsDir -Filter "abermud-players-*.tar.gz" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
  if (-not $latest) {
    throw "No backup archive found in $BackupsDir. Run 'npm run backup' on your dev PC first."
  }
  $BackupName = $latest.Name
} else {
  $BackupName = Split-Path -Leaf $BackupFile
  if (-not (Test-Path (Join-Path $BackupsDir $BackupName))) {
    throw "Backup file not found: $BackupFile"
  }
}

Write-Host "[1/4] Using backup archive: backups\$BackupName" -ForegroundColor Yellow

# 3. Create volume and restore with non-root abermud UID 10001 ownership
$VolumeName = "abermud4-graphical_abermud_player_data"
Write-Host "[2/4] Creating Docker volume '$VolumeName' and restoring player data..." -ForegroundColor Yellow
docker volume create $VolumeName | Out-Null
docker run --rm `
  -v "${VolumeName}:/data" `
  -v "${BackupsDir}:/backup:ro" `
  node:22-bookworm-slim `
  sh -c "rm -rf /data/* && tar xzf /backup/${BackupName} -C /data && chown -R 10001:10001 /data && ls -la /data"
if ($LASTEXITCODE -ne 0) { throw "Volume restore failed." }

# 4. Build & start live Cloudflare Tunnel stack
Write-Host "`n[3/4] Building and starting Docker + Cloudflare Tunnel stack..." -ForegroundColor Yellow
docker compose --env-file .env -f docker-compose.yml -f docker-compose.cloudflare.yml up --build -d
if ($LASTEXITCODE -ne 0) { throw "docker compose up failed." }

# 5. Verify live health
Write-Host "`n[4/4] Verifying live health endpoints..." -ForegroundColor Yellow
function Test-Health($Url, $Label) {
  for ($i = 1; $i -le 15; $i++) {
    try {
      $resp = Invoke-RestMethod -Uri $Url -TimeoutSec 5
      if ($resp.ok -eq $true) {
        Write-Host "  [OK] $Label ($Url) -> ok: true" -ForegroundColor Green
        return $true
      }
    } catch {}
    Start-Sleep -Seconds 2
  }
  Write-Host "  [FAIL] $Label ($Url) did not respond ok: true" -ForegroundColor Red
  return $false
}

$okLocal = Test-Health "http://127.0.0.1:6780/api/health" "Local Docker Bridge"
$okPublic = Test-Health "https://abermud.online/api/health" "Public Cloudflare Domain"

Write-Host ""
docker ps --format "table {{.Names}}`t{{.Status}}`t{{.Ports}}"

if ($okLocal -and $okPublic) {
  Write-Host "`n=== Migration complete! https://abermud.online is LIVE on this PC. ===`n" -ForegroundColor Green
} else {
  Write-Host "`nContainers started, but a health check failed. Run: docker logs abermud4-graphical" -ForegroundColor Red
  exit 1
}
