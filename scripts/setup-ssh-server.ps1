<#
  SSH Public Key & ACL Setup for AberMUD IV Dedicated Server PC (192.168.0.222).
  Does NOT install or download OpenSSH — configures key auth, strict Windows ACLs,
  LAN-only firewall rule, and restarts the existing Windows `sshd` service.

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
  throw "Public key not found at $PublicKeyFile. Wait for OneDrive to sync backups\abermud_server.pub."
}
$pubKey = (Get-Content -Raw $PublicKeyFile).Trim()
if (-not $pubKey.StartsWith("ssh-")) {
  throw "Invalid SSH public key in $PublicKeyFile."
}

Write-Host "`n=== AberMUD IV — SSH Key Authorization ===`n" -ForegroundColor Cyan

# 1. Verify existing sshd service (never installs/downloads OpenSSH)
$svc = Get-Service -Name sshd -ErrorAction SilentlyContinue
if (-not $svc) {
  throw "Windows OpenSSH Server service ('sshd') is not installed. Install OpenSSH Server via Windows Settings -> Optional Features first."
}
$svcWmi = Get-CimInstance Win32_Service -Filter "Name='sshd'"
Write-Host "[1/4] Found sshd service: $($svcWmi.PathName)" -ForegroundColor Green

# 2. Ensure PubkeyAuthentication is enabled in C:\ProgramData\ssh\sshd_config
Write-Host "[2/4] Checking C:\ProgramData\ssh\sshd_config..." -ForegroundColor Yellow
$sshdCfg = "C:\ProgramData\ssh\sshd_config"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
if (Test-Path $sshdCfg) {
  $cfgText = Get-Content -Raw $sshdCfg
  if ($cfgText -match '(?m)^#\s*PubkeyAuthentication\s+yes') {
    $cfgText = $cfgText -replace '(?m)^#\s*PubkeyAuthentication\s+yes', 'PubkeyAuthentication yes'
    [System.IO.File]::WriteAllText($sshdCfg, $cfgText, $utf8NoBom)
    Write-Host "  Enabled PubkeyAuthentication yes."
  }
}

# 3. Install public key into both administrators_authorized_keys and ~/.ssh/authorized_keys with spotless ACLs
Write-Host "[3/4] Writing key & setting strict Windows OpenSSH ACLs..." -ForegroundColor Yellow

function Add-UniqueKeyLine($FilePath, $KeyLine) {
  $dir = Split-Path -Parent $FilePath
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $lines = @()
  if (Test-Path $FilePath) {
    $lines = @(Get-Content $FilePath -ErrorAction SilentlyContinue | Where-Object { $_.Trim() -ne "" })
  }
  if ($lines -notcontains $KeyLine) {
    $lines += $KeyLine
  }
  [System.IO.File]::WriteAllText($FilePath, (($lines -join "`n") + "`n"), $utf8NoBom)
}

function Set-StrictAcl($FilePath, [string[]]$AllowedSids, [string]$OwnerSid) {
  $acl = New-Object System.Security.AccessControl.FileSecurity
  $acl.SetOwner((New-Object System.Security.Principal.SecurityIdentifier($OwnerSid)))
  $acl.SetAccessRuleProtection($true, $false) # Disable inheritance and drop all inherited rules
  foreach ($sidStr in $AllowedSids) {
    $sid = New-Object System.Security.Principal.SecurityIdentifier($sidStr)
    $rule = New-Object System.Security.AccessControl.FileSystemAccessRule(
      $sid,
      [System.Security.AccessControl.FileSystemRights]::FullControl,
      [System.Security.AccessControl.AccessControlType]::Allow
    )
    $acl.AddAccessRule($rule)
  }
  Set-Acl -Path $FilePath -AclObject $acl
}

$sidSystem = "S-1-5-18"
$sidAdmins = "S-1-5-32-544"
$userSid = ([System.Security.Principal.WindowsIdentity]::GetCurrent()).User.Value

# 3a. C:\ProgramData\ssh\administrators_authorized_keys (ONLY SYSTEM + Administrators, zero other ACEs)
$adminKeys = "C:\ProgramData\ssh\administrators_authorized_keys"
Add-UniqueKeyLine $adminKeys $pubKey
Set-StrictAcl $adminKeys @($sidSystem, $sidAdmins) $sidAdmins

# 3b. Current user's ~/.ssh/authorized_keys (ONLY current user + SYSTEM + Administrators)
$userKeys = Join-Path $env:USERPROFILE ".ssh\authorized_keys"
Add-UniqueKeyLine $userKeys $pubKey
Set-StrictAcl $userKeys @($userSid, $sidSystem, $sidAdmins) $userSid

Write-Host "  [OK] Key written with clean ACLs." -ForegroundColor Green

# 4. LAN-only Firewall rule & restart sshd
Write-Host "[4/4] Ensuring LocalSubnet-only Firewall rule & restarting sshd..." -ForegroundColor Yellow
$lanRule = Get-NetFirewallRule -Name "AberMUD-SSH-LAN-In" -ErrorAction SilentlyContinue
if (-not $lanRule) {
  New-NetFirewallRule -Name "AberMUD-SSH-LAN-In" -DisplayName "OpenSSH Server (AberMUD LAN Only)" `
    -Enabled True -Direction Inbound -Protocol TCP -Action Allow -LocalPort 22 -Profile Any -RemoteAddress LocalSubnet | Out-Null
} else {
  Set-NetFirewallRule -Name "AberMUD-SSH-LAN-In" -Enabled True -Profile Any -RemoteAddress LocalSubnet | Out-Null
}

Set-Service -Name sshd -StartupType Automatic
Restart-Service sshd

Write-Host "`n=== SSH Key Setup Complete! ===" -ForegroundColor Green
Write-Host "  Username : $env:USERNAME"
Write-Host "  Repo Path: $RootDir"
Write-Host "  AdminKeys ACL:"
icacls.exe $adminKeys
