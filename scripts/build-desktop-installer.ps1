[CmdletBinding()]
param(
    [string]$ApiUrl = "https://pareto-backend.kindgrass-6cb50414.brazilsouth.azurecontainerapps.io/api/v1",
    [string]$DownloadBaseUrl = "",
    [string]$Notes = "",
    [switch]$SkipFrontend
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $RepoRoot "frontend"
$DesktopDir = Join-Path $RepoRoot "desktop-tauri"
$NsisDir = Join-Path $DesktopDir "target\release\bundle\nsis"

Write-Host "Pareto Aurora - build do instalador Windows"
Write-Host "API: $ApiUrl"

# Encerra qualquer instância do app para evitar arquivos bloqueados no bundle.
$running = @(Get-Process -Name "pareto-app" -ErrorAction SilentlyContinue)
if ($running.Count -gt 0) {
    Write-Host "Encerrando $($running.Count) instância(s) de pareto-app.exe..."
    foreach ($process in $running) {
        try {
            Stop-Process -Id $process.Id -Force -ErrorAction Stop
        } catch {
            if (Get-Process -Id $process.Id -ErrorAction SilentlyContinue) {
                throw "Não foi possível encerrar pareto-app.exe (PID $($process.Id)): $($_.Exception.Message)"
            }
        }
    }
    $deadline = (Get-Date).AddSeconds(10)
    while ((Get-Date) -lt $deadline) {
        if (@(Get-Process -Name "pareto-app" -ErrorAction SilentlyContinue).Count -eq 0) {
            break
        }
        Start-Sleep -Milliseconds 250
    }
    if (@(Get-Process -Name "pareto-app" -ErrorAction SilentlyContinue).Count -gt 0) {
        throw "pareto-app.exe continua em execução após 10 segundos."
    }
}

$env:NEXT_PUBLIC_API_URL = $ApiUrl
$env:PARETO_DESKTOP_API_URL = $ApiUrl

if (-not $SkipFrontend) {
    Write-Host "Gerando exportação desktop do frontend..."
    Push-Location $FrontendDir
    try {
        & npm run build:desktop
        if ($LASTEXITCODE -ne 0) {
            throw "npm run build:desktop falhou com código de saída $LASTEXITCODE."
        }
    } finally {
        Pop-Location
    }
} else {
    Write-Host "Build do frontend ignorado (-SkipFrontend)."
}

Write-Host "Compilando instalador NSIS com Tauri..."
$overrideConfigPath = Join-Path ([System.IO.Path]::GetTempPath()) ("pareto-tauri-config-{0}.json" -f [guid]::NewGuid().ToString("N"))
$overrideConfigJson = '{"build":{"beforeBuildCommand":""}}'
[System.IO.File]::WriteAllText($overrideConfigPath, $overrideConfigJson, (New-Object System.Text.UTF8Encoding($false)))
try {
    Push-Location $DesktopDir
    try {
        # O frontend já foi gerado acima (ou foi ignorado com -SkipFrontend),
        # então evitamos que o beforeBuildCommand do tauri.conf.json rode de novo.
        & npx --yes '@tauri-apps/cli@2' build --bundles nsis --config $overrideConfigPath
        if ($LASTEXITCODE -ne 0) {
            throw "tauri build falhou com código de saída $LASTEXITCODE."
        }
    } finally {
        Pop-Location
    }
} finally {
    Remove-Item -LiteralPath $overrideConfigPath -Force -ErrorAction SilentlyContinue
}

if (-not (Test-Path -LiteralPath $NsisDir)) {
    throw "Pasta de saída NSIS não encontrada: $NsisDir"
}
$installer = Get-ChildItem -LiteralPath $NsisDir -Filter "*-setup.exe" -File |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
if ($null -eq $installer) {
    throw "Nenhum instalador NSIS *-setup.exe encontrado em $NsisDir."
}

$tauriConfigPath = Join-Path $DesktopDir "tauri.conf.json"
$tauriConfig = Get-Content -LiteralPath $tauriConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
$version = ([string]$tauriConfig.version).Trim()
if ([string]::IsNullOrWhiteSpace($version)) {
    throw "Versão ausente em $tauriConfigPath."
}

$sha256 = (Get-FileHash -LiteralPath $installer.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
$downloadUrl = ""
if (-not [string]::IsNullOrWhiteSpace($DownloadBaseUrl)) {
    $base = $DownloadBaseUrl.Trim().TrimEnd("/")
    if ($base -match '\.(exe|msi)$') {
        $downloadUrl = $base
    } else {
        $downloadUrl = "$base/$($installer.Name)"
    }
}

$manifest = [ordered]@{
    version = $version
    downloadUrl = $downloadUrl
    notes = $Notes
    publishedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    sha256 = $sha256
}
$latestJsonPath = Join-Path $NsisDir "latest.json"
$latestJson = $manifest | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($latestJsonPath, $latestJson, (New-Object System.Text.UTF8Encoding($false)))

$sizeMb = [math]::Round($installer.Length / 1MB, 2)
Write-Host ""
Write-Host "Instalador: $($installer.FullName)"
Write-Host ("Tamanho: {0:N2} MB" -f $sizeMb)
Write-Host "SHA-256: $sha256"
Write-Host "latest.json: $latestJsonPath"
Write-Host $latestJson
