# Operator-only backup. No database writes, no password on command line.
[CmdletBinding()]
param(
    [string]$DbHost = "localhost",
    [ValidateRange(1,65535)][int]$Port = 5432,
    [string]$Database = "taskflow_dev",
    [Parameter(Mandatory=$true)][string]$Username,
    [string]$OutputDirectory = (Join-Path $env:USERPROFILE "TaskFlowBackups"),
    [string]$PgBin = ""
)
$ErrorActionPreference = "Stop"
# Use an explicit client directory, PATH, or a standard Windows installation.
if (-not $PgBin) {
    $cmd = Get-Command pg_dump.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd) {
        $candidate = Split-Path -Parent $cmd.Source
        if (Test-Path -LiteralPath (Join-Path $candidate "pg_restore.exe")) { $PgBin = $candidate }
    }
}
if (-not $PgBin) {
    $roots = @($env:ProgramFiles, ${env:ProgramFiles(x86)}) | Where-Object { $_ } | Select-Object -Unique
    $candidates = @(foreach ($rootPath in $roots) {
        $postgres = Join-Path $rootPath "PostgreSQL"
        if (Test-Path -LiteralPath $postgres) {
            foreach ($install in (Get-ChildItem -LiteralPath $postgres -Directory)) {
                $bin = Join-Path $install.FullName "bin"
                if ((Test-Path -LiteralPath (Join-Path $bin "pg_dump.exe")) -and
                    (Test-Path -LiteralPath (Join-Path $bin "pg_restore.exe"))) { $bin }
            }
        }
    })
    if ($candidates.Count -eq 1) { $PgBin = $candidates[0] }
    elseif ($candidates.Count -gt 1) {
        Write-Host "Multiple PostgreSQL clients found:"
        $candidates | ForEach-Object { Write-Host "  $_" }
        throw 'Run again with -PgBin "the matching bin directory".'
    } else {
        throw 'PostgreSQL command-line tools not found. Install them or specify -PgBin "C:\Program Files\PostgreSQL\17\bin" (actual version).'
    }
}
$dump = Join-Path $PgBin "pg_dump.exe"
$restore = Join-Path $PgBin "pg_restore.exe"
if (-not (Test-Path -LiteralPath $dump -PathType Leaf) -or -not (Test-Path -LiteralPath $restore -PathType Leaf)) {
    throw "pg_dump.exe or pg_restore.exe not found in PgBin."
}
Write-Host "PostgreSQL client: $PgBin"
if ($Database -notmatch '^[a-zA-Z0-9_]+$') { throw "Use a simple database name." }
# Never write inside the repository, where a dump might be committed.
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\..")).TrimEnd('\','/')
$dir = [IO.Path]::GetFullPath($OutputDirectory).TrimEnd('\','/')
if ($dir -eq $root -or $dir.StartsWith($root + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) {
    throw "Choose an output directory outside the repository."
}
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$stamp = [DateTime]::UtcNow.ToString("yyyyMMdd-HHmmss")
$nonce = [Guid]::NewGuid().ToString("N").Substring(0,8)
$final = Join-Path $dir "$Database-$stamp-$nonce.dump"
$temp = "$final.partial"
$old = $env:PGPASSWORD
try {
    # pg_dump prompts for the real DB password in its own terminal.
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    & $dump --host=$DbHost --port=$Port --username=$Username --dbname=$Database --password --format=custom --file=$temp
    if ($LASTEXITCODE -ne 0) { throw "pg_dump failed (exit $LASTEXITCODE)." }
    & $restore --list $temp | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "pg_restore cannot read backup (exit $LASTEXITCODE)." }
    Move-Item -LiteralPath $temp -Destination $final
    $hash = (Get-FileHash -LiteralPath $final -Algorithm SHA256).Hash
    Set-Content -LiteralPath "$final.sha256" -Value "$hash  $([IO.Path]::GetFileName($final))" -Encoding ascii
    Write-Host "Backup created: $final"
    Write-Host "SHA256: $hash"
    Write-Host "Keep this private; it contains the database, including sensitive authentication data."
} finally {
    if ($null -ne $old) { $env:PGPASSWORD = $old } else { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force }
}
