[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_][A-Za-z0-9_.-]*@[A-Za-z0-9][A-Za-z0-9.-]*$')][string]$Destination,
    [Parameter(Mandatory)][string]$KeyPath,
    [Parameter(Mandatory)][ValidatePattern('^[a-z0-9][a-z0-9.-]+$')][string]$PreviewHost,
    [ValidatePattern('^[a-z0-9][a-z0-9.-]+$')][string[]]$HealthHosts = @()
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$keyPath = (Resolve-Path -LiteralPath $KeyPath -ErrorAction Stop).Path
$sshOptions = @('-i', $keyPath, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=15')
$healthChecks = $HealthHosts -join ' '
function Invoke-Checked([string]$Exe, [string[]]$Arguments) {
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Exe failed: $LASTEXITCODE" }
}
Push-Location -LiteralPath $projectRoot
try {
    Invoke-Checked 'npm.cmd' @('run', 'build')
    Invoke-Checked 'node' @((Join-Path $PSScriptRoot 'build-release.mjs'))
    $release = Get-Content -LiteralPath (Join-Path $projectRoot '.artifacts\latest-vps-release.json') -Raw | ConvertFrom-Json
    if ($release.id -notmatch '^\d{8}T\d{6}Z$') { throw 'Invalid release ID' }
    $remote = "/opt/partyhouse/releases/$($release.id)"
    Invoke-Checked 'ssh' ($sshOptions + @($destination, "install -d -m 755 $remote"))
    Invoke-Checked 'scp' ($sshOptions + @($release.archive, $release.manifest, "${destination}:$remote/"))
    $activation = Join-Path $PSScriptRoot 'activate.sh'
    Invoke-Checked 'scp' ($sshOptions + @($activation, "${destination}:$remote/activate.sh"))
    Invoke-Checked 'ssh' ($sshOptions + @($destination, "bash -n $remote/activate.sh"))
    # Keep the release running even if the desktop loses its SSH connection.
    Invoke-Checked 'ssh' ($sshOptions + @($destination, "PARTYCHAOS_PREVIEW_HOST='$PreviewHost' PARTYCHAOS_HEALTH_HOSTS='$healthChecks' nohup bash $remote/activate.sh $($release.id) > $remote/activation.log 2>&1 < /dev/null &"))
    $completed = $false
    for ($attempt = 0; $attempt -lt 240; $attempt++) {
        $status = & ssh @sshOptions $destination "if test -f $remote/activation.exit; then cat $remote/activation.exit; else echo running; fi"
        if ($LASTEXITCODE -eq 0 -and (($status | Out-String).Trim() -match '^\d+$')) {
            $code = [int](($status | Out-String).Trim())
            & ssh @sshOptions $destination "tail -n 45 $remote/activation.log"
            if ($code -ne 0) { throw "Remote deployment failed with exit code $code. Log: $remote/activation.log" }
            $completed = $true
            break
        }
        Start-Sleep -Seconds 5
    }
    if (-not $completed) { throw "Deployment is still running. Check $remote/activation.log on the VPS." }
} finally {
    Pop-Location
}
