$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if (-not (Test-Path .\node_modules)) {
    throw "Dependencies are not installed. Run 'npm install' first."
}

$npm = (Get-Command npm.cmd -ErrorAction Stop).Source
Write-Host "==> Running the complete credential proof demo"
& $npm run full-demo
if ($LASTEXITCODE -ne 0) {
    throw "The credential proof demo failed with exit code $LASTEXITCODE."
}

Write-Host "==> Demo complete"
