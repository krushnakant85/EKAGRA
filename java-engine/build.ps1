# ==============================================================================
# Student Life OS — Java SE Engine Build Script
# ==============================================================================
# Compiles all main and test Java source files into the out/ directory.
# Usage:
#   .\build.ps1
# ==============================================================================

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

$outDir = Join-Path $scriptDir "out"
if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir | Out-Null
}

# Collect all .java source files recursively from src/
$sourceFiles = Get-ChildItem -Path (Join-Path $scriptDir "src") -Filter "*.java" -Recurse | Select-Object -ExpandProperty FullName

if (-not $sourceFiles) {
    Write-Error "[ERROR] No Java source files discovered under src/."
    exit 1
}

Write-Host "Compiling $($sourceFiles.Count) Java source files to out/..." -ForegroundColor Cyan

# Execute javac compiler
$javacArgs = @("-encoding", "UTF-8", "-d", $outDir) + $sourceFiles
$proc = Start-Process -FilePath "javac" -ArgumentList $javacArgs -NoNewWindow -PassThru -Wait

if ($proc.ExitCode -ne 0) {
    Write-Error "[FAIL] Java compilation failed with exit code $($proc.ExitCode)."
    exit $proc.ExitCode
}

Write-Host "[SUCCESS] Java Calculation Engine compiled cleanly to out/." -ForegroundColor Green
exit 0
