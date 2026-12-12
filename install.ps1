[CmdletBinding()]
param(
  [string]$InstallDir = (Join-Path $HOME '.crossmem\app'),
  [string]$VaultDir   = (Join-Path $HOME '.crossmem\vault'),
  [string]$StateDir   = (Join-Path $HOME '.crossmem\state'),
  [string]$Clients    = '',
  [string]$RepoUrl    = 'https://github.com/liuxiufan1-cell/crossmem.git'
)

$ErrorActionPreference = 'Stop'

function Fail-Install {
  param([string]$Message)
  Write-Host "[CrossMem] ERROR: $Message" -ForegroundColor Red
  exit 1
}

Write-Host '[CrossMem] Checking prerequisites (Git & Node.js 22.16+ (22.x) or >=24.0.0)...' -ForegroundColor Cyan

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Fail-Install 'Git is not installed. Please install Git from https://git-scm.com/ and reopen PowerShell.'
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Fail-Install 'Node.js is not installed. Please install Node.js 22.16+ (22.x) or >=24.0.0 (LTS) from https://nodejs.org/ and reopen PowerShell.'
}

$nodeRaw = (& node -v).Trim()
$verClean = $nodeRaw.TrimStart('v', 'V')
$parts = $verClean.Split('.')
$major = [int]$parts[0]
$minor = [int]$parts[1]
if ($major -lt 22 -or $major -eq 23 -or ($major -eq 22 -and $minor -lt 16)) {
  Fail-Install "Node.js 22.16+ (22.x) or >=24.0.0 is required (found $nodeRaw). Please upgrade at https://nodejs.org/."
}
Write-Host "[CrossMem] Found Git & Node.js $nodeRaw" -ForegroundColor Green

$parentDir = Split-Path -Parent $InstallDir
if ($parentDir -and -not (Test-Path $parentDir)) {
  New-Item -ItemType Directory -Path $parentDir -Force | Out-Null
}

if (Test-Path (Join-Path $InstallDir '.git')) {
  Write-Host "[CrossMem] Updating existing repository at $InstallDir ..." -ForegroundColor Cyan
  Push-Location $InstallDir
  try {
    & git pull --ff-only
    if ($LASTEXITCODE -ne 0) { Fail-Install 'git pull failed.' }
  } finally {
    Pop-Location
  }
} else {
  Write-Host "[CrossMem] Cloning CrossMem into $InstallDir ..." -ForegroundColor Cyan
  & git clone --depth 1 $RepoUrl $InstallDir
  if ($LASTEXITCODE -ne 0) { Fail-Install 'git clone failed.' }
}

Push-Location $InstallDir
try {
  Write-Host '[CrossMem] Installing npm dependencies...' -ForegroundColor Cyan
  & npm install
  if ($LASTEXITCODE -ne 0) { Fail-Install 'npm install failed.' }

  Write-Host '[CrossMem] Building CrossMem & single-file UI...' -ForegroundColor Cyan
  & npm run build
  if ($LASTEXITCODE -ne 0) { Fail-Install 'npm run build failed.' }

  Write-Host "[CrossMem] Configuring vault, index, and clients ($Clients)..." -ForegroundColor Cyan
  $setupArgs = @('dist/src/cli/setup.js', '--vault', $VaultDir, '--state', $StateDir)
  if ($Clients) { $setupArgs += @('--clients', $Clients) }
  & node @setupArgs
  if ($LASTEXITCODE -ne 0) { Fail-Install 'CrossMem setup failed.' }

  Write-Host '[CrossMem] Running diagnostics (doctor)...' -ForegroundColor Cyan
  & node dist/src/cli/setup.js --doctor --state $StateDir
  if ($LASTEXITCODE -ne 0) {
    Write-Host '[CrossMem] Doctor reported warnings or failures. Check output above.' -ForegroundColor Yellow
  }
} finally {
  Pop-Location
}

Write-Host ''
Write-Host '[CrossMem] Installation complete!' -ForegroundColor Green
Write-Host 'Next steps:' -ForegroundColor Cyan
Write-Host '  1. Restart Antigravity / Claude Code / Codex completely.'
Write-Host '  2. Open the trilingual visual settings center anytime with:'
Write-Host "     cd `"$InstallDir`"; npm run ui"
