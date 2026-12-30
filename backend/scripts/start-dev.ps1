# Local development only. Prompts for the real PostgreSQL password; never writes it to disk.
$ErrorActionPreference = "Stop"

if (-not $env:DB_URL) {
    $env:DB_URL = "jdbc:postgresql://localhost:5432/taskflow_dev"
}
if (-not $env:DB_USERNAME) {
    $env:DB_USERNAME = "taskflow_app"
}
Write-Host "Development DB: $env:DB_URL"
$chosen = Read-Host "Database username (Enter to keep $env:DB_USERNAME)"
if (-not [string]::IsNullOrWhiteSpace($chosen)) {
    $env:DB_USERNAME = $chosen.Trim()
}
$secret = Read-Host "PostgreSQL password for $env:DB_USERNAME" -AsSecureString
$env:DB_PASSWORD = ([PSCredential]::new("database", $secret)).GetNetworkCredential().Password
if (-not $env:JWT_SECRET) {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $env:JWT_SECRET = [Convert]::ToBase64String($bytes)
    Write-Host "Generated an ephemeral development JWT key; previous access tokens require login/refresh."
}
$env:AUTH_COOKIE_SECURE = "false"

Push-Location (Join-Path $PSScriptRoot "..")
try {
    & .\mvnw.cmd spring-boot:run
    if ($LASTEXITCODE -ne 0) { throw "Backend exited with code $LASTEXITCODE" }
} finally {
    Pop-Location
}
