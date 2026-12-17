param(
    [switch]$SkipPyInstaller,
    [switch]$SkipInno
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

Write-Host "==> 1. Building React Doctor App into server/static..." -ForegroundColor Cyan
Push-Location (Join-Path $Root "app")
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Doctor app build failed." }
Pop-Location

Write-Host "==> 2. Building React Landing Page..." -ForegroundColor Cyan
Push-Location (Join-Path $Root "landing")
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Landing page build failed." }
Pop-Location

if (-not $SkipPyInstaller) {
    Write-Host "==> 3. Bundling FastAPI + pywebview with PyInstaller..." -ForegroundColor Cyan
    Push-Location (Join-Path $Root "server")
    & .\.venv\Scripts\pyinstaller.exe --noconfirm medidesk.spec
    if ($LASTEXITCODE -ne 0) { throw "PyInstaller build failed." }
    Pop-Location

    $installersPublic = Join-Path $Root "landing\public\installers"
    New-Item -ItemType Directory -Force -Path $installersPublic | Out-Null
    Copy-Item -Force (Join-Path $Root "server\dist\MediDesk.exe") (Join-Path $installersPublic "MediDesk-1.0.0.exe")
}

if (-not $SkipInno) {
    $iscc = Get-Command iscc.exe -ErrorAction SilentlyContinue
    if (-not $iscc) {
        $defaultIscc = "C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
        if (Test-Path $defaultIscc) { $iscc = $defaultIscc }
    }
    if ($iscc) {
        Write-Host "==> 4. Compiling Windows Installer via Inno Setup..." -ForegroundColor Cyan
        Push-Location (Join-Path $Root "installer")
        & $iscc medidesk.iss
        if ($LASTEXITCODE -ne 0) { throw "Inno Setup compilation failed." }
        Pop-Location
    } else {
        Write-Warning "Inno Setup (ISCC.exe) not found. Skipping .exe installer compilation."
    }
}

Write-Host "==> Build pipeline complete." -ForegroundColor Green
