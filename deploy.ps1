#requires -Version 5.1
<#
Pareto deploy helper (standalone PowerShell 5.1+).

Usage:
    .\deploy.ps1                                # Interactive pipeline
    .\deploy.ps1 -SkipTests                     # Skip verification phase
    .\deploy.ps1 -Message "feat: new feature"   # Direct commit message
    .\deploy.ps1 -SkipTests -Message "fix: hotfix"
#>

[CmdletBinding()]
param(
    [switch]$SkipTests,
    [Alias('m')]
    [string]$Message
)

$ErrorActionPreference = 'Continue'

$RootDir = $PSScriptRoot
if ([string]::IsNullOrEmpty($RootDir)) {
    $RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}
$BackendDir = Join-Path $RootDir 'backend-rust'
$FrontendDir = Join-Path $RootDir 'frontend'

function Write-Section {
    param([string]$Title)
    Write-Host ''
    Write-Host ("=== {0} ===" -f $Title) -ForegroundColor Cyan
    Write-Host ''
}

function Invoke-Checked {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$Arguments = @(),
        [Parameter(Mandatory = $true)][string]$WorkingDirectory
    )
    Write-Host ("  > {0} {1}" -f $FilePath, ($Arguments -join ' ')) -ForegroundColor DarkGray
    Push-Location -LiteralPath $WorkingDirectory
    try {
        & $FilePath @Arguments | Out-Host
        $exitCode = $LASTEXITCODE
    } finally {
        Pop-Location
    }
    return $exitCode
}

function Get-GitValue {
    param([string[]]$Arguments)
    $output = & git @Arguments 2>$null
    if ($LASTEXITCODE -ne 0) {
        return ''
    }
    return (($output | Out-String).Trim())
}

function Get-GitHubCommitUrl {
    param([string]$CommitHash)
    $remote = Get-GitValue @('remote', 'get-url', 'origin')
    if ([string]::IsNullOrWhiteSpace($remote) -or $remote -notmatch 'github\.com') {
        return ''
    }
    $clean = $remote.Trim()
    $clean = $clean -replace '^git@github\.com:', 'https://github.com/'
    $clean = $clean -replace '\.git$', ''
    if ($clean -notmatch '^https://github\.com/') {
        return ''
    }
    return ("{0}/commit/{1}" -f $clean.TrimEnd('/'), $CommitHash)
}

function Invoke-Verification {
    if ($SkipTests) {
        Write-Host '  Verification skipped (-SkipTests).' -ForegroundColor Yellow
        return $true
    }

    $hygieneScript = Join-Path (Join-Path $RootDir 'scripts') 'project.mjs'
    if (-not (Test-Path -LiteralPath $hygieneScript)) {
        Write-Host ("  Missing required hygiene script: {0}" -f $hygieneScript) -ForegroundColor Red
        return $false
    }

    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCmd) {
        Write-Host '  node not found. Install Node.js and retry.' -ForegroundColor Red
        return $false
    }
    $cargoCmd = Get-Command cargo -ErrorAction SilentlyContinue
    if (-not $cargoCmd) {
        Write-Host '  cargo not found. Install Rust (rustup) and retry.' -ForegroundColor Red
        return $false
    }
    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npmCmd) {
        $npmCmd = Get-Command npm -ErrorAction SilentlyContinue
    }
    if (-not $npmCmd) {
        Write-Host '  npm not found. Install Node.js and retry.' -ForegroundColor Red
        return $false
    }
    if (-not (Test-Path -LiteralPath (Join-Path $BackendDir 'Cargo.toml'))) {
        Write-Host ("  backend-rust not found at {0}" -f $BackendDir) -ForegroundColor Red
        return $false
    }
    if (-not (Test-Path -LiteralPath (Join-Path $FrontendDir 'package.json'))) {
        Write-Host ("  frontend not found at {0}" -f $FrontendDir) -ForegroundColor Red
        return $false
    }

    $steps = @(
        [pscustomobject]@{
            Name = 'Repository hygiene'
            File = $nodeCmd.Source
            Args = @('scripts/project.mjs', 'hygiene')
            Dir = $RootDir
        },
        [pscustomobject]@{
            Name = 'Rust tests'
            File = $cargoCmd.Source
            Args = @('test', '--locked', '--all-targets')
            Dir = $BackendDir
        },
        [pscustomobject]@{
            Name = 'Frontend typecheck'
            File = $npmCmd.Source
            Args = @('run', 'typecheck')
            Dir = $FrontendDir
        },
        [pscustomobject]@{
            Name = 'Frontend tests'
            File = $npmCmd.Source
            Args = @('run', 'test')
            Dir = $FrontendDir
        }
    )

    foreach ($step in $steps) {
        Write-Host ("  [{0}]" -f $step.Name) -ForegroundColor Cyan
        $code = Invoke-Checked -FilePath $step.File -Arguments $step.Args -WorkingDirectory $step.Dir
        if ($code -ne 0) {
            Write-Host ("  FAILED: {0} (exit code {1}). Deploy aborted." -f $step.Name, $code) -ForegroundColor Red
            return $false
        }
        Write-Host ("  OK: {0}" -f $step.Name) -ForegroundColor Green
    }
    return $true
}

$commitTemplates = @(
    [pscustomobject]@{ Key = '1'; Prefix = 'feat'; Description = 'Nova funcionalidade' },
    [pscustomobject]@{ Key = '2'; Prefix = 'fix'; Description = 'Correcao de bug' },
    [pscustomobject]@{ Key = '3'; Prefix = 'chore'; Description = 'Manutencao / refatoracao' },
    [pscustomobject]@{ Key = '4'; Prefix = 'docs'; Description = 'Documentacao' },
    [pscustomobject]@{ Key = '5'; Prefix = 'style'; Description = 'Estilo / formatacao' },
    [pscustomobject]@{ Key = '6'; Prefix = 'perf'; Description = 'Performance' }
)

Write-Host ''
Write-Host 'PARETO 2.0 // DEPLOY' -ForegroundColor White
Write-Host 'PRE-FLIGHT -> VERIFY -> COMMIT -> PUSH -> DONE' -ForegroundColor DarkGray

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host '  git not found.' -ForegroundColor Red
    exit 1
}

Set-Location -LiteralPath $RootDir

# PHASE 1: PRE-FLIGHT
Write-Section 'PHASE 1/4 - PRE-FLIGHT CHECKS'

$branch = Get-GitValue @('rev-parse', '--abbrev-ref', 'HEAD')
if ([string]::IsNullOrWhiteSpace($branch)) {
    $branch = 'unknown'
    Write-Host '  Failed to determine current branch.' -ForegroundColor Red
    exit 1
}
if ($branch -eq 'main') {
    Write-Host ("  Branch: {0}" -f $branch) -ForegroundColor Green
} else {
    Write-Host ("  Branch: {0} (not main)" -f $branch) -ForegroundColor Yellow
}

$statusOutput = @(& git status --porcelain 2>$null)
if ($LASTEXITCODE -ne 0) {
    Write-Host '  git status failed.' -ForegroundColor Red
    exit 1
}
$changes = @($statusOutput | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_) })
if ($changes.Count -eq 0) {
    Write-Host '  Working tree is clean - nothing to deploy.' -ForegroundColor Green
    exit 0
}

Write-Host ("  Changes detected: {0} file(s)" -f $changes.Count) -ForegroundColor Yellow
foreach ($line in $changes) {
    Write-Host ("    {0}" -f $line)
}

# PHASE 2: VERIFICATION
Write-Section 'PHASE 2/4 - VERIFICATION'
if (-not (Invoke-Verification)) {
    exit 1
}
Write-Host '  All checks passed.' -ForegroundColor Green

# PHASE 3: STAGE & COMMIT
Write-Section 'PHASE 3/4 - STAGE & COMMIT'

if (-not [string]::IsNullOrWhiteSpace($Message)) {
    $commitMessage = $Message.Trim()
    Write-Host ("  Using preset message: {0}" -f $commitMessage) -ForegroundColor DarkGray
} else {
    Write-Host '  Commit type:' -ForegroundColor White
    foreach ($template in $commitTemplates) {
        Write-Host ("    {0}) {1}: {2}" -f $template.Key, $template.Prefix, $template.Description)
    }
    Write-Host '    7) custom: Write a free-form message'

    $choice = (Read-Host '  Select type [1]').Trim()
    if ([string]::IsNullOrWhiteSpace($choice)) {
        $choice = '1'
    }
    if ($choice -eq '7') {
        $commitMessage = (Read-Host '  Commit message').Trim()
    } else {
        $selected = @($commitTemplates | Where-Object { $_.Key -eq $choice }) | Select-Object -First 1
        if ($null -eq $selected) {
            Write-Host '  Invalid commit type. Deploy aborted.' -ForegroundColor Red
            exit 1
        }
        $description = (Read-Host ("  {0}: " -f $selected.Prefix)).Trim()
        if ([string]::IsNullOrWhiteSpace($description)) {
            Write-Host '  Commit description cannot be empty. Deploy aborted.' -ForegroundColor Red
            exit 1
        }
        $commitMessage = "{0}: {1}" -f $selected.Prefix, $description
    }
}

if ([string]::IsNullOrWhiteSpace($commitMessage)) {
    Write-Host '  Commit message cannot be empty. Deploy aborted.' -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host '  Commit preview:' -ForegroundColor DarkGray
Write-Host ("    {0}" -f $commitMessage) -ForegroundColor White
Write-Host ''

if ([string]::IsNullOrWhiteSpace($Message)) {
    $confirm = (Read-Host '  Confirm commit? [Y/n]').Trim().ToLowerInvariant()
    if (-not ($confirm -eq '' -or $confirm -eq 'y' -or $confirm -eq 'yes')) {
        [void](Invoke-Checked -FilePath 'git' -Arguments @('reset') -WorkingDirectory $RootDir)
        Write-Host '  Commit cancelled. Changes unstaged.' -ForegroundColor Yellow
        exit 0
    }
}

Write-Host '  Staging all changes...' -ForegroundColor Cyan
$code = Invoke-Checked -FilePath 'git' -Arguments @('add', '-A') -WorkingDirectory $RootDir
if ($code -ne 0) {
    Write-Host '  git add failed. Deploy aborted.' -ForegroundColor Red
    exit 1
}

$code = Invoke-Checked -FilePath 'git' -Arguments @('commit', '-m', $commitMessage) -WorkingDirectory $RootDir
if ($code -ne 0) {
    Write-Host '  git commit failed. Deploy aborted.' -ForegroundColor Red
    exit 1
}

$commitHash = Get-GitValue @('rev-parse', '--short', 'HEAD')
Write-Host ("  Committed: {0}" -f $commitHash) -ForegroundColor Green

# PHASE 4: PUSH
Write-Section 'PHASE 4/4 - GIT PUSH'
Write-Host ("  Pushing to origin/{0}..." -f $branch) -ForegroundColor Cyan
$code = Invoke-Checked -FilePath 'git' -Arguments @('push', 'origin', $branch) -WorkingDirectory $RootDir
if ($code -ne 0) {
    Write-Host '  Push failed.' -ForegroundColor Red
    Write-Host ("  If the remote has new commits, run: git pull --rebase origin {0} and retry." -f $branch) -ForegroundColor Yellow
    exit 1
}

Write-Section 'DEPLOY COMPLETE'
Write-Host ("  Commit : {0}" -f $commitHash) -ForegroundColor Cyan
Write-Host ("  Branch : {0}" -f $branch)
Write-Host ("  Files  : {0} changed" -f $changes.Count)
$githubUrl = Get-GitHubCommitUrl -CommitHash $commitHash
if (-not [string]::IsNullOrWhiteSpace($githubUrl)) {
    Write-Host ("  GitHub : {0}" -f $githubUrl) -ForegroundColor DarkCyan
}
Write-Host ''
Write-Host '  Deploy completed successfully.' -ForegroundColor Green
exit 0
