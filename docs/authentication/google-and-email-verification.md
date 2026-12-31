# TaskFlow – Google Sign-In & email verification

This increment assumes the System Admin patch is present, including V2.
It changes registration from direct creation to proof of email ownership.
Existing password users and System Admin accounts keep their data and access.

## Database
Start backend to apply `V3__email_verification_and_google.sql`. Do not edit V1/V2.
- users.email_verified_at: NULL for historical accounts (not retroactively verified).
- users.google_subject: stable Google sub, unique per account.
- registration_codes: HMAC of a six-digit code, 10 minute expiry, 60 second resend,
  5 sends per email/hour and 5 failed attempts per code. No raw code or password stored.
- google_login_challenges: one-time nonce hashes, 5 minute expiry.
- auth_rate_limits: fixed 1-hour windows per server-observed IP. With a local
  proxy all requests may share a bucket; production must use trusted proxy
  configuration and additional gateway-level rate limits. Do not trust arbitrary
  X-Forwarded-For headers. Do not deploy with unlimited public traffic.

OTP HMAC uses the existing server JWT secret with a distinct message prefix.
Restarting with a new development JWT secret invalidates outstanding OTP.
Email sending happens inside the transaction with short HTTP timeouts so failed
delivery rolls back the request. Provider acceptance does not guarantee inbox delivery.

## 1. Start with local email capture (optional)
Install Mailpit for Windows from https://mailpit.axllent.org/docs/install/
or, if Docker is installed:
```powershell
docker run --rm --name taskflow-mailpit -p 127.0.0.1:8025:8025 axllent/mailpit
```
Keep the Mailpit UI private (loopback only, no production deployment).
Set the following in the backend PowerShell terminal:
```powershell
$env:AUTH_MAIL_MODE = "mailpit"
.\scripts\start-dev.ps1
```
Register with a new disposable email, open http://localhost:8025/ and copy the
six digit code to TaskFlow. Mailpit captures mail locally, not in Gmail.

## 2. Send real email through Brevo
Create your own Brevo account, configure and verify an authorized sending domain
and sender, and create a transactional email API key.
https://developers.brevo.com/docs/send-a-transactional-email

Run these from the backend folder:
```powershell
$env:AUTH_MAIL_MODE = "brevo"
$env:AUTH_MAIL_FROM = "your-verified-sender@example.com"
$secret = Read-Host "Brevo API key" -AsSecureString
$env:BREVO_API_KEY = ([PSCredential]::new("brevo", $secret)).GetNetworkCredential().Password
.\scripts\start-dev.ps1
```
Do not paste a real API key into Git, YAML, frontend, screenshots or chat.
When done, close the terminal or remove the secret from its environment.
If the provider is not configured, normal password login still works. New
email registrations are disabled until mail is configured. Google is separate.

## 3. Configure Google Identity Services
https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid

1. Open https://console.cloud.google.com/auth/clients and create/select a project.
2. Configure Google Auth Platform Branding and Audience; for a testing app
   configure test users if required. Standard openid/email/profile scopes only.
3. Create OAuth client type **Web application**.
4. Add Authorized JavaScript origins `http://localhost` and `http://localhost:5173`.
   No authorized redirect URL is needed for the GIS popup callback flow.
5. Copy OAuth **client ID** (not client secret). In the same backend terminal
   before start-dev.ps1:
```powershell
$env:GOOGLE_CLIENT_ID = "YOUR_CLIENT_ID.apps.googleusercontent.com"
```
6. Start backend, start frontend (`npm ci`, `npm run dev`), open http://localhost:5173.
   Google button is rendered only when the server has a client ID.

Backend validates Google's signed ID token against Google's public keys,
issuer, audience, expiry, verified email and the per-browser nonce. Login
requires the challenge cookie plus one-time database nonce. A new authoritative
Gmail/Workspace account is created as USER. An existing email account must
confirm its existing TaskFlow password once before linking. Subsequently the
stable Google sub identifies it; email is never used alone to authenticate.
Locked accounts remain locked. New Google-only users have a random unusable
local password; they can set one using [password recovery](password-recovery.md)
if they control their registered email. Unlinking remains a future feature.
Google Accounts using a third-party email without Google-hosted domain are
not supported by this increment. Historical password users are not forced
to reverify, and their verification timestamp remains NULL until Google is
linked or a password reset succeeds.

## API
- GET /api/v1/auth/options: public provider availability (no secrets)
- POST /api/v1/auth/registration-code: {email}, HTTP 204 on accepted request
- POST /api/v1/auth/register: {email,fullName,password,code}, HTTP 201
- POST /api/v1/auth/google/challenge: nonce (also sets HttpOnly cookie)
- POST /api/v1/auth/google: {credential,currentPassword?}, existing JWT/session
All POSTs require the existing X-TaskFlow-CSRF header, enforce allowed origin.
Codes and credentials must not be logged. No API returns a registration code.
Only local capture mailbox is readable by test helpers.

## Test
Use a separate DB (not production), mailpit mode and Mailpit running.
- `python scripts/test-verification.py` checks OTP and attempts.
- `python scripts/test-all.py` runs existing backend tests using local captured OTP.
- `npm run build`, then `npm run test:e2e` with backend/frontend running.
- Google requires a real configured client ID, permitted local origins and
  a real test account. Check new account, existing-account linking (wrong/right
  password), repeat login, locked account, and cancellation.
- Brevo requires authorized sender/API key and delivery validation in a real inbox.
When shipping production, use HTTPS, secure cookies, configured sender,
appropriate OAuth audience, an additional abuse-control layer, and a durable
JWT key. Do not expose Mailpit publicly or enable its mode in production.

## Gmail SMTP alternative

If Brevo activation is blocked, follow [Gmail SMTP setup](gmail-smtp.md)
and use the new start-gmail-dev.ps1 helper. Mailpit remains the test transport.
