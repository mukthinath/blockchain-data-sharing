$ErrorActionPreference = "Stop"
$ProjectRoot = "C:\BlockchainProject"
Set-Location $ProjectRoot

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host " Starting Blockchain Large Data Cooperation Demo" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# Check if Hardhat node is already listening on 8545
$hhRunning = $false
try {
    $tcp = Test-NetConnection -ComputerName 127.0.0.1 -Port 8545 -WarningAction SilentlyContinue
    $hhRunning = $tcp.TcpTestSucceeded
} catch {}

if (-not $hhRunning) {
    Write-Host "[1/4] Launching Hardhat local blockchain node (port 8545)..." -ForegroundColor Yellow
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$ProjectRoot'; Write-Host 'Hardhat Node (Chain ID 31337) — Keep this window open!' -ForegroundColor Green; npx hardhat node --hostname 0.0.0.0"

    Write-Host "      Waiting for Hardhat node on port 8545..." -ForegroundColor Gray
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 800
        try {
            $check = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8545" -ContentType "application/json" -Body '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}' -TimeoutSec 2
            if ($check.result) { break }
        } catch {}
    }
} else {
    Write-Host "[1/4] Hardhat node is already running on port 8545." -ForegroundColor Green
}

Write-Host "[2/4] Compiling & deploying DataRegistry smart contract..." -ForegroundColor Yellow
npx hardhat compile
npx hardhat run scripts/deploy.js --network localhost

# Check if backend server is already listening on 5000
$beRunning = $false
try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:5000/health" -TimeoutSec 2
    if ($health.ok) { $beRunning = $true }
} catch {}

if (-not $beRunning) {
    Write-Host "[3/4] Launching Express backend & frontend server (port 5000)..." -ForegroundColor Yellow
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$ProjectRoot\backend'; Write-Host 'Express Backend + Frontend (port 5000) — Keep this window open!' -ForegroundColor Green; node server.js"
    Start-Sleep -Seconds 2
} else {
    Write-Host "[3/4] Backend server is already running on port 5000." -ForegroundColor Green
}

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -match "Wi-Fi|Ethernet" -and $_.IPAddress -notlike "169.254.*" } | Select-Object -First 1).IPAddress

Write-Host ""
Write-Host "[4/4] DEMO IS READY!" -ForegroundColor Green
Write-Host "-----------------------------------------------------"
Write-Host " Company A (This Laptop):  http://localhost:5000" -ForegroundColor Cyan
if ($lanIp) {
    Write-Host " Company B (Same Wi-Fi):   http://$($lanIp):5000" -ForegroundColor Cyan
}
Write-Host " Blockchain RPC URL:       http://127.0.0.1:8545"
Write-Host " Chain ID:                 31337"
Write-Host "-----------------------------------------------------"
Write-Host "Opening http://localhost:5000 in your default browser..."
Start-Process "http://localhost:5000"
