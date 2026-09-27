# ==============================================================================
# Student Life OS — Java SE Engine Test Runner
# ==============================================================================
# Compiles and runs all Java unit and concurrency/resilience test suites.
# Usage:
#   .\test.ps1
# ==============================================================================

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

# Ensure up-to-date build
& (Join-Path $scriptDir "build.ps1")
if ($LASTEXITCODE -ne 0) {
    Write-Error "[FAIL] Build step failed. Cannot execute tests."
    exit 1
}

$outDir = Join-Path $scriptDir "out"

Write-Host "`n[1/2] Running CalorieCalculator Unit Tests..." -ForegroundColor Cyan
& java -cp $outDir com.studentlifeos.engine.calculator.CalorieCalculatorTest
if ($LASTEXITCODE -ne 0) {
    Write-Error "[FAIL] CalorieCalculatorTest failed with exit code $LASTEXITCODE."
    exit $LASTEXITCODE
}

Write-Host "`n[2/2] Running EngineServer Concurrency & Resilience Tests..." -ForegroundColor Cyan
& java -cp $outDir com.studentlifeos.engine.test.EngineConcurrencyTest
if ($LASTEXITCODE -ne 0) {
    Write-Error "[FAIL] EngineConcurrencyTest failed with exit code $LASTEXITCODE."
    exit $LASTEXITCODE
}

Write-Host "`n[SUCCESS] All Java Engine tests passed cleanly!`n" -ForegroundColor Green
exit 0
