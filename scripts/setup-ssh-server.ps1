<#
  One-time Windows OpenSSH Server setup for the dedicated AberMUD IV PC (192.168.0.222).
  Must be run in an Administrator PowerShell window on the server PC.

  What it does:
    1. Installs & enables Windows' built-in OpenSSH Server (`sshd`)
    2. Restricts SSH port 22 firewall access to Private (LAN) networks only
    3. Authorizes the public key from .\backups\abermud_server.pub with strict Windows ACLs
    4. Restarts sshd and prints your exact SSH username & repo path

  Usage (Run PowerShell as Administrator):
    powershell -ExecutionPolicy Bypass -File .\scripts\setup-ssh-server.ps1
#>
param(
  [string]$PublicKeyFile = ""
)

$ErrorActionPreference = "Stop"

# Verify Administrator privileges
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw "Please run this script in an Administrator PowerShell window (Right-click PowerShell -> Run as Administrator)."
}

$RootDir = Split-Path -Parent $PSScriptRoot
if (-not $PublicKeyFile) {
  $PublicKeyFile = Join-Path $RootDir "backups\abermud_server.pub"
}
if (-not (Test-Path $PublicKeyFile)) {
  throw "Public key not found at $PublicKeyFile. Wait for OneDrive to finish syncing backups\abermud_server.pub."
}
$pubKey = (Get-Content -Raw $PublicKeyFile).Trim()
if (-not $pubKey.StartsWith("ssh-")) {
  throw "Invalid SSH public key in $PublicKeyFile."
}

Write-Host "`n=== AberMUD IV — OpenSSH Server Setup ===`n" -ForegroundColor Cyan

# 1. Install OpenSSH Server if needed
Write-Host "[1/4] Checking Windows OpenSSH Server capability..." -ForegroundColor Yellow
$cap = Get-WindowsCapability -Online | Where-Object Name -like 'OpenSSH.Server*' | Select-Object -First 1
if (-not $cap -or $cap.State -ne 'Installed') {
  Write-Host "  Installing OpenSSH.Server (this may take ~30 seconds)..."
  Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0 | Out-Null
}
Write-Host "  [OK] OpenSSH Server installed." -ForegroundColor Green

# 2. Start & auto-start sshd service
Write-Host "[2/4] Enabling sshd service..." -ForegroundColor Yellow
Start-Service sshd
Set-Service -Name sshd -StartupType Automatic
Write-Host "  [OK] sshd running and set to Automatic." -ForegroundColor Green

# 3. Restrict firewall rule to Private (LAN) profile only
Write-Host "[3/4] Configuring LAN-only (Private profile) Firewall rule for port 22..." -ForegroundColor Yellow
Get-NetFirewallRule -Name "OpenSSH-Server-In-TCP" -ErrorAction SilentlyContinue | Set-NetFirewallRule -Profile Private | Out-Null
$lanRule = Get-NetFirewallRule -Name "AberMUD-SSH-LAN-In" -ErrorAction SilentlyContinue
if (-not $lanRule) {
  New-NetFirewallRule -Name "AberMUD-SSH-LAN-In" -DisplayName "OpenSSH Server (AberMUD LAN Only)" `
    -Enabled True -Direction Inbound -Protocol TCP -Action Allow -LocalPort 22 -Profile Private | Out-Null
}
Write-Host "  [OK] Firewall allows TCP 22 on Private LAN only." -ForegroundColor Green

# 4. Install public key for both Administrator and standard user accounts with strict Windows ACLs
Write-Host "[4/4] Authorizing deploy public key..." -ForegroundColor Yellow

function Add-UniqueKeyLine($FilePath, $KeyLine) {
  $dir = Split-Path -Parent $FilePath
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $existing = if (Test-Path $FilePath) { Get-Content $FilePath -ErrorAction SilentlyContinue } else { @() }
  if ($existing -notcontains $KeyLine) {
    Add-Content -Path $FilePath -Value $KeyLine -Encoding ascii
  }
}

# 4a. Administrators authorized_keys (required by Windows OpenSSH whenever the user is in Administrators group)
$adminKeys = "C:\ProgramData\ssh\administrators_authorized_keys"
Add-UniqueKeyLine $adminKeys $pubKey
icacls.exe $adminKeys /inheritance:r /grant "Administrators:F" /grant "SYSTEM:F" | Out-Null

# 4b. Current user's ~/.ssh/authorized_keys (used if the user is a standard non-admin account)
$userKeys = Join-Path $env:USERPROFILE ".ssh\authorized_keys"
Add-UniqueKeyLine $userKeys $pubKey
icacls.exe $userKeys /inheritance:r /grant "${env:USERNAME}:F" /grant "SYSTEM:F" /grant "Administrators:F" | Out-Null

Restart-Service sshd
Write-Host "  [OK] Key authorized and sshd restarted." -ForegroundColor Green

Write-Host "`n=== SSH Server Ready! ===" -ForegroundColor Green
Write-Host "  Username : $env:USERNAME"
Write-Host "  Repo Path: $RootDir"
Write-Host "  You can now deploy remotely from your dev PC with: npm run ship:remote -- `"Your message`"`n"
