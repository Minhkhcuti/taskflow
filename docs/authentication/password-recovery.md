# Password recovery via email OTP

## User flow

Login → Quên mật khẩu? → enter registered email → request a six-digit code →
verify code → enter new password twice → success → sign in again.

The request response does not confirm whether an account exists. Only enabled
accounts receive reset mail. Check spam if needed. The same Gmail SMTP settings
used for registration are reused; no new provider or secret is required.

## Backend contracts

All endpoints use the existing browser-origin and X-TaskFlow-CSRF checks.

| Method | Path | Body | Success |
|---|---|---|---|
| GET | /api/v1/auth/options | — | passwordResetEnabled (boolean), existing fields |
| POST | /api/v1/auth/password-reset-code | email | 204 |
| POST | /api/v1/auth/verify-password-reset-code | email, code | 200 (resetToken) |
| POST | /api/v1/auth/reset-password | email, resetToken, newPassword | 204 |

Verification uses the exact 6-digit string, including leading zeroes. Only success
opens the new-password screen. Verification consumes OTP and returns a random
256-bit reset-only token with a separate ten-minute lifetime and no-store header.
The token remains in React state (not local/session storage). Only its purpose-separated
HMAC is stored. New OTP requests invalidate previous tokens. Password length
12–64, nonblank, different from the current password. Invalid/expired/consumed
code/token or locked/missing account receives a generic 400. Limit responses are 429.
If mail is disabled, requesting a code returns 503. A successful send request
does not promise inbox delivery. Provider-specific delivery failures are not
returned to the client, to avoid revealing that an account exists. The server
logs a generic warning and invalidates the failed code.

## Database and security behavior

Flyway V4 creates password_reset_codes without changing V1–V3 or deleting
users. V5 adds two nullable reset-grant columns without rewriting V4. Separate code purpose, HMAC-SHA256 with the existing server secret,
binding to email/user ID/current password hash, constant-time comparison,
secure random code, 10-minute lifetime, 60-second resend cooldown, 5 sends
per hour per email, 5 wrong codes per issuance, 25 reset requests per hour
per email and IP limits. Keep consumed rows for throttling; old rows are
cleaned during requests. Reset is atomic: update Argon2 password hash, revoke
all auth_sessions, consume the reset token. Invalid attempts persist even if HTTP 400.
A valid reset token may be retried with a corrected password when password validation fails.
No OTP or password is exposed in API responses or written to browser storage.

Legacy user policy: any enabled account may recover by proving control of
its stored email, including previously unverified local users and administrators.
Successful recovery sets email_verified_at if missing. Google identity, roles,
memberships and existing business data are preserved. A Google-only account may
establish a local password via recovery; the linked Google identity still works.
An admin should ensure legacy account addresses really belong to their intended
owners before production deployment. Locked accounts cannot use recovery.

A password change via account settings invalidates outstanding recovery codes
because the HMAC binds to the previous password hash. Existing access tokens
check the session table on every authenticated request, and refresh tokens
also require an active session. Login after reset creates a new session.

Production: HTTPS, stable server secret, appropriate proxy/IP configuration,
additional abuse controls and monitoring. The local synchronous email transport
may have different response latency for accounts that receive mail; identical
status/body is not a timing-side-channel guarantee. For public high-volume use,
move email delivery to a durable asynchronous queue, add perimeter throttling
and scheduled cleanup/retention monitoring.

## Run locally

From the repository root, stop the existing backend and start again:
```powershell
cd backend
.\scripts\start-gmail-dev.ps1
```
Use the same sender address, App Password, and PostgreSQL configuration as
before. Keep GOOGLE_CLIENT_ID configured in that terminal as before.
Flyway should apply V5 automatically after V4. Never run migrations manually before Flyway. Restart backend and refresh frontend together; the old reset API no longer accepts OTP directly.

Open another PowerShell terminal from the project root:
```powershell
cd frontend
npm run dev
```
Open http://localhost:5173, check the recovery UI and verify delivery to an
email account you own. In DBeaver check flyway_schema_history version 5.
No manual database updates are needed.

## Tests

Use an isolated database and Mailpit in local-only mode; never run integration
scripts on production or with real email delivery.
```powershell
python backend/scripts/test-password-reset.py
python backend/scripts/test-verification.py
```
Frontend (Vite running, Playwright Chromium installed):
```powershell
cd frontend
npm run build
npm run test:e2e -- tests/password-recovery.spec.mjs tests/otp-ui.spec.mjs
```

Manual smoke check with Gmail: request reset on your test account, verify sender
and email content, enter an incorrect code then correct code, confirm old password
no longer works, new password works, and a second previously logged-in browser
session must authenticate again. Google Login and registration should still work.
