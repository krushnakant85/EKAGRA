# ==============================================================================
# Student Life OS — Java SE Engine Runner Script
# ==============================================================================
# Launches the EngineServer using compiled classes from out/.
# Automatically invokes build.ps1 if output classes are missing.
# Usage:
#   .\run.ps1
#   .\run.ps1 8082
# ==============================================================================

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

$serverClass = Join-Path $scriptDir "out\com\studentlifeos\engine\EngineServer.class"
if (-not (Test-Path $serverClass)) {
    Write-Host "[INFO] Compiled classes not found. Invoking build.ps1..." -ForegroundColor Yellow
    & (Join-Path $scriptDir "build.ps1")
    if ($LASTEXITCODE -ne 0) {
        Write-Error "[FAIL] Build step failed. Cannot start EngineServer."
        exit 1
    }
}

$outDir = Join-Path $scriptDir "out"

Write-Host "Starting Student Life OS Java Calculation Engine..." -ForegroundColor Cyan

# Forward any command line arguments to EngineServer (e.g. custom port)
$javaArgs = @("-cp", $outDir, "com.studentlifeos.engine.EngineServer") + $args
& java $javaArgs
