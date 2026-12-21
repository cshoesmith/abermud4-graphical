<#
  Player data backup script for the dedicated server PC (zero Node.js required).
  Saves a timestamped archive to .\backups\ (gitignored, automatically synced by OneDrive).

  Usage:
    powershell -ExecutionPolicy Bypass -File .\scripts\backup-server.ps1
#>
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$BackupsDir = Join-Path $RootDir "backups"
New-Item -ItemType Directory -Force -Path $BackupsDir | Out-Null

$VolumeName = "abermud4-graphical_abermud_player_data"
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$FileName = "abermud-players-$Stamp.tar.gz"
$FullPath = Join-Path $BackupsDir $FileName

Write-Host "Backing up '$VolumeName' -> backups\$FileName ..." -ForegroundColor Yellow
docker run --rm `
  -v "${VolumeName}:/data:ro" `
  -v "${BackupsDir}:/backup" `
  node:22-bookworm-slim `
  tar czf "/backup/$FileName" -C /data .

if ($LASTEXITCODE -ne 0 -or -not (Test-Path $FullPath)) {
  throw "Backup failed."
}

$SizeKb = [math]::Round((Get-Item $FullPath).Length / 1KB, 1)
Write-Host "[OK] Saved $FullPath ($SizeKb KB)" -ForegroundColor Green
