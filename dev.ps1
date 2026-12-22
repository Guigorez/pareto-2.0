#requires -Version 5.1
<#
Pareto dev launcher (standalone PowerShell 5.1+).

Usage:
    .\dev.ps1                 # Docker db + Rust backend + Next.js frontend
    .\dev.ps1 -BackendOnly    # Docker db + Rust backend
    .\dev.ps1 -FrontendOnly   # Next.js frontend only
    .\dev.ps1 -Release        # cargo run --release
    .\dev.ps1 -SkipDb         # Do not start the Docker db service
    .\dev.ps1 -Kill           # Free ports 8000, 8788 and 3000
#>

[CmdletBinding()]
param(
    [switch]$SkipDb,
    [switch]$Release,
    [switch]$BackendOnly,
    [switch]$FrontendOnly,
    [switch]$Kill
)

$ErrorActionPreference = 'Continue'

$RootDir = $PSScriptRoot
if ([string]::IsNullOrEmpty($RootDir)) {
    $RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}
$BackendDir = Join-Path $RootDir 'backend-rust'
$FrontendDir = Join-Path $RootDir 'frontend'
$ComposeFile = Join-Path $RootDir 'docker-compose.yml'

$BackendPort = 8000
$LegacyBackendPort = 8788
$FrontendPort = 3000
$DevPorts = @($BackendPort, $LegacyBackendPort, $FrontendPort)

$script:ChildProcesses = @()

function Write-Section {
    param([string]$Title)
    Write-Host ''
    Write-Host ("=== {0} ===" -f $Title) -ForegroundColor Cyan
    Write-Host ''
}

function Test-PortInUse {
    param([int]$Port)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
        $connected = $async.AsyncWaitHandle.WaitOne(300, $false)
        if (-not $connected) {
            return $false
        }
        try {
            $client.EndConnect($async)
        } catch {
            return $false
        }
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

function Get-ListeningProcessIds {
    param([int]$Port)
    $ids = @()
    if (Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue) {
        try {
            $ids = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
                Select-Object -ExpandProperty OwningProcess -Unique)
        } catch {
            $ids = @()
        }
    }
    if ($ids.Count -eq 0) {
        try {
            $lines = & netstat.exe -ano -p tcp 2>$null
            foreach ($line in $lines) {
                if ($line -match '^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$') {
                    if ([int]$Matches[1] -eq $Port) {
                        $ids += [int]$Matches[2]
                    }
                }
            }
        } catch {
        }
    }
    return @($ids | Where-Object { $_ -and ([int]$_ -gt 0) } | Sort-Object -Unique)
}

function Stop-ProcessTree {
    param([int]$TargetPid)
    if ($TargetPid -le 0) {
        return
    }
    try {
        & taskkill.exe /PID $TargetPid /T /F 2>$null | Out-Null
    } catch {
    }
    Start-Sleep -Milliseconds 150
}

function Stop-PortProcesses {
    param([int[]]$Ports)
    $killed = 0
    foreach ($port in $Ports) {
        $pids = @(Get-ListeningProcessIds -Port $port)
        foreach ($targetPid in $pids) {
            Write-Host ("  Stopping PID {0} on port {1}" -f $targetPid, $port) -ForegroundColor Yellow
            Stop-ProcessTree -TargetPid $targetPid
            $killed++
        }
        if (Test-PortInUse -Port $port) {
            Start-Sleep -Milliseconds 400
            if (Test-PortInUse -Port $port) {
                foreach ($targetPid in (Get-ListeningProcessIds -Port $port)) {
                    Stop-ProcessTree -TargetPid $targetPid
                    $killed++
                }
            }
        }
    }
    return $killed
}

function Remove-NextDevLock {
    $nextLock = Join-Path $FrontendDir '.next\dev\lock'
    if (Test-Path -LiteralPath $nextLock) {
        Remove-Item -LiteralPath $nextLock -Force -ErrorAction SilentlyContinue
    }
}

function Stop-TrackedProcesses {
    foreach ($proc in $script:ChildProcesses) {
        if ($null -ne $proc) {
            try {
                if (-not $proc.HasExited) {
                    Stop-ProcessTree -TargetPid $proc.Id
                }
            } catch {
            }
        }
    }
    if ($script:ChildProcesses.Count -gt 0) {
        Write-Host '  Services stopped.' -ForegroundColor DarkGray
    }
    $script:ChildProcesses = @()
}

function Resolve-PortConflict {
    param(
        [int]$Port,
        [string]$ServiceName
    )
    if (-not (Test-PortInUse -Port $Port)) {
        return $true
    }
    Write-Host ("  Port {0} is already in use ({1})." -f $Port, $ServiceName) -ForegroundColor Yellow
    $answer = Read-Host '  Kill existing process? [Y/n]'
    $answer = ([string]$answer).Trim().ToLowerInvariant()
    if ($answer -eq '' -or $answer -eq 'y' -or $answer -eq 'yes') {
        [void](Stop-PortProcesses -Ports @($Port))
        Start-Sleep -Milliseconds 500
        if (-not (Test-PortInUse -Port $Port)) {
            return $true
        }
        Write-Host ("  Port {0} is still in use." -f $Port) -ForegroundColor Red
        return $false
    }
    return $false
}

function Start-DockerDb {
    if ($SkipDb) {
        Write-Host '  Skipping database startup (-SkipDb).' -ForegroundColor DarkGray
        return $true
    }
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Write-Host '  Docker not found. Skipping database startup.' -ForegroundColor Yellow
        return $false
    }
    & docker info 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host '  Docker is not running. Skipping database startup.' -ForegroundColor Yellow
        return $false
    }
    if (-not (Test-Path -LiteralPath $ComposeFile)) {
        Write-Host '  docker-compose.yml not found. Skipping database startup.' -ForegroundColor Yellow
        return $false
    }

    Write-Host '  Starting PostgreSQL container (service: db)...' -ForegroundColor Cyan
    & docker compose -f $ComposeFile up -d db | Out-Host
    if ($LASTEXITCODE -ne 0) {
        Write-Host '  docker compose up -d db failed.' -ForegroundColor Red
        return $false
    }

    for ($i = 0; $i -lt 15; $i++) {
        $cid = (& docker compose -f $ComposeFile ps -q db 2>$null | Select-Object -First 1)
        if ($cid) {
            $cid = ([string]$cid).Trim()
            $state = (& docker inspect --format '{{.State.Status}}' $cid 2>$null | Select-Object -First 1)
            $health = (& docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' $cid 2>$null | Select-Object -First 1)
            $state = ([string]$state).Trim()
            $health = ([string]$health).Trim()
            if ($state -eq 'running' -and ($health -eq 'healthy' -or $health -eq 'none')) {
                Write-Host '  PostgreSQL is ready.' -ForegroundColor Green
                return $true
            }
            if ($health -eq 'unhealthy') {
                Write-Host '  PostgreSQL container is unhealthy.' -ForegroundColor Red
                return $false
            }
        }
        Start-Sleep -Seconds 1
    }
    Write-Host '  PostgreSQL started, but health check timed out after 15s.' -ForegroundColor Yellow
    return $true
}

function Start-Backend {
    if (-not (Test-Path -LiteralPath (Join-Path $BackendDir 'Cargo.toml'))) {
        Write-Host ("  backend-rust not found at {0}" -f $BackendDir) -ForegroundColor Red
        return $null
    }
    $cargo = Get-Command cargo -ErrorAction SilentlyContinue
    if (-not $cargo) {
        Write-Host '  cargo not found. Install Rust (rustup) and retry.' -ForegroundColor Red
        return $null
    }
    if (-not (Resolve-PortConflict -Port $BackendPort -ServiceName 'backend')) {
        return $null
    }

    $cargoArgs = @('run')
    if ($Release) {
        $cargoArgs += '--release'
    }

    $previousBindAddr = $env:BIND_ADDR
    $env:BIND_ADDR = "0.0.0.0:$BackendPort"
    Write-Host ("  Starting backend: cargo {0} (BIND_ADDR={1})" -f ($cargoArgs -join ' '), $env:BIND_ADDR) -ForegroundColor Cyan
    try {
        $proc = Start-Process -FilePath $cargo.Source -ArgumentList $cargoArgs -WorkingDirectory $BackendDir -NoNewWindow -PassThru
    } finally {
        if ($null -eq $previousBindAddr) {
            Remove-Item Env:BIND_ADDR -ErrorAction SilentlyContinue
        } else {
            $env:BIND_ADDR = $previousBindAddr
        }
    }
    if ($null -eq $proc) {
        Write-Host '  Failed to start backend.' -ForegroundColor Red
        return $null
    }
    $script:ChildProcesses += $proc
    return $proc
}

function Start-Frontend {
    if (-not (Test-Path -LiteralPath (Join-Path $FrontendDir 'package.json'))) {
        Write-Host ("  frontend not found at {0}" -f $FrontendDir) -ForegroundColor Red
        return $null
    }
    $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npm) {
        $npm = Get-Command npm -ErrorAction SilentlyContinue
    }
    if (-not $npm) {
        Write-Host '  npm not found. Install Node.js and retry.' -ForegroundColor Red
        return $null
    }
    if (-not (Resolve-PortConflict -Port $FrontendPort -ServiceName 'frontend')) {
        return $null
    }

    Write-Host '  Starting frontend: npm run dev' -ForegroundColor Cyan
    if ($env:OS -eq 'Windows_NT') {
        $cmdExe = $env:ComSpec
        if ([string]::IsNullOrEmpty($cmdExe)) {
            $cmdExe = 'cmd.exe'
        }
        $proc = Start-Process -FilePath $cmdExe -ArgumentList @('/d', '/c', 'npm run dev') -WorkingDirectory $FrontendDir -NoNewWindow -PassThru
    } else {
        $proc = Start-Process -FilePath $npm.Source -ArgumentList @('run', 'dev') -WorkingDirectory $FrontendDir -NoNewWindow -PassThru
    }
    if ($null -eq $proc) {
        Write-Host '  Failed to start frontend.' -ForegroundColor Red
        return $null
    }
    $script:ChildProcesses += $proc
    return $proc
}

function Wait-ForChildren {
    param([System.Diagnostics.Process[]]$Processes)
    if ($null -eq $Processes -or $Processes.Count -eq 0) {
        return $true
    }
    while ($true) {
        foreach ($proc in $Processes) {
            if ($proc.HasExited) {
                Write-Host ("  Process exited (PID {0}, exit code {1})." -f $proc.Id, $proc.ExitCode) -ForegroundColor Yellow
                return $false
            }
        }
        Start-Sleep -Milliseconds 500
    }
}

Write-Host ''
Write-Host 'PARETO 2.0 - Dev Launcher' -ForegroundColor White
Write-Host 'Rust backend + Next.js frontend' -ForegroundColor DarkGray

if ($BackendOnly -and $FrontendOnly) {
    Write-Host '  -BackendOnly and -FrontendOnly cannot be used together.' -ForegroundColor Red
    exit 1
}

if ($Kill) {
    Write-Section 'Clean & Kill'
    $killed = Stop-PortProcesses -Ports $DevPorts
    Remove-NextDevLock
    Write-Host ("  Processed {0} process(es)." -f $killed) -ForegroundColor DarkGray
    $allFree = $true
    foreach ($port in $DevPorts) {
        if (Test-PortInUse -Port $port) {
            Write-Host ("  Port {0}: STILL IN USE" -f $port) -ForegroundColor Red
            $allFree = $false
        } else {
            Write-Host ("  Port {0}: free" -f $port) -ForegroundColor Green
        }
    }
    if ($allFree) {
        Write-Host '  Environment is clean.' -ForegroundColor Green
        exit 0
    }
    Write-Host '  Some ports are still occupied.' -ForegroundColor Yellow
    exit 1
}

$runBackend = -not $FrontendOnly
$runFrontend = -not $BackendOnly

if ($runBackend) {
    Write-Section 'Database'
    [void](Start-DockerDb)
}

$processes = @()

if ($runBackend) {
    Write-Section 'Backend'
    $backendProc = Start-Backend
    if ($null -eq $backendProc) {
        Write-Host '  Backend failed to start.' -ForegroundColor Red
        exit 1
    }
    $processes += $backendProc
}

if ($runFrontend) {
    if ($FrontendOnly -and -not (Test-PortInUse -Port $BackendPort)) {
        Write-Host ("  Warning: backend is not listening on port {0}; API calls will fail until it starts." -f $BackendPort) -ForegroundColor Yellow
    }
    Write-Section 'Frontend'
    $frontendProc = Start-Frontend
    if ($null -eq $frontendProc) {
        Write-Host '  Frontend failed to start.' -ForegroundColor Red
        Stop-TrackedProcesses
        exit 1
    }
    $processes += $frontendProc
}

$exitCode = 0
try {
    Write-Host ''
    if ($runBackend) {
        Write-Host ("  Backend  : http://localhost:{0}" -f $BackendPort) -ForegroundColor Cyan
    }
    if ($runFrontend) {
        Write-Host ("  Frontend : http://localhost:{0}" -f $FrontendPort) -ForegroundColor Cyan
    }
    Write-Host '  Press Ctrl+C to stop all services.' -ForegroundColor DarkGray
    Write-Host ''
    if (-not (Wait-ForChildren -Processes $processes)) {
        $exitCode = 1
    }
} finally {
    Stop-TrackedProcesses
}

exit $exitCode
