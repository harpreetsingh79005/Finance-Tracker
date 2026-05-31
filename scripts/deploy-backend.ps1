# Deploy backend to Railway from your PC (run after: npx @railway/cli login)
# Usage: .\scripts\deploy-backend.ps1

$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\..\backend"

Write-Host "Checking Railway login..." -ForegroundColor Cyan
npx --yes @railway/cli@latest whoami
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "Not logged in. Run this first (opens browser):" -ForegroundColor Yellow
  Write-Host "  npx @railway/cli@latest login" -ForegroundColor White
  exit 1
}

Write-Host ""
Write-Host "Deploying backend..." -ForegroundColor Cyan
npx --yes @railway/cli@latest up --detach

Write-Host ""
Write-Host "Done. In Railway: Service -> Networking -> copy your public URL." -ForegroundColor Green
Write-Host "Test: https://YOUR-URL/api/health" -ForegroundColor Green
