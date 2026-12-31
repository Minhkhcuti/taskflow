# Local development only. App Password is provided through the terminal, never written to disk.
$ErrorActionPreference = "Stop"
$env:AUTH_MAIL_MODE = "gmail"
$env:GMAIL_USERNAME = (Read-Host "Gmail sender address").Trim()
if ([string]::IsNullOrWhiteSpace($env:GMAIL_USERNAME)) {
    throw "Gmail sender address is required."
}
$appSecret = Read-Host "Google App Password (16 characters, not account password)" -AsSecureString
try {
    $env:GMAIL_APP_PASSWORD = ([PSCredential]::new("gmail", $appSecret)).GetNetworkCredential().Password -replace '\s',''
    if ($env:GMAIL_APP_PASSWORD.Length -ne 16) {
        throw "Expected a 16-character Google App Password."
    }
    # Existing GOOGLE_CLIENT_ID (if set) and the previous startup workflow are preserved.
    & (Join-Path $PSScriptRoot "start-dev.ps1")
} finally {
    Remove-Item Env:GMAIL_APP_PASSWORD -ErrorAction SilentlyContinue
    if ($appSecret) { $appSecret.Dispose() }
}
