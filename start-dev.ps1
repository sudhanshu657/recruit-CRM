Write-Host "Starting ResumeMatch AI Backend (port 8000) and Frontend (port 3000)..." -ForegroundColor Cyan

$backendCmd = "Set-Location '$PSScriptRoot'; .\backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000"
$frontendCmd = "Set-Location '$PSScriptRoot\frontend'; npm run dev"

Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCmd
Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontendCmd

Write-Host "Launched both servers in separate windows." -ForegroundColor Green
Write-Host "Open http://localhost:3000 in your browser." -ForegroundColor Yellow
