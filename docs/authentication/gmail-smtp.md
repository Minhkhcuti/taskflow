# Gmail SMTP — TaskFlow

This patch adds the Gmail transport without removing the prior Brevo and Mailpit modes.
No database migration, Google OAuth client change or new registration mechanism is required.

## Local setup
Use a separate Gmail account you control for testing if possible.
Google App Passwords require 2-Step Verification and may be unavailable for
organization-managed or Advanced Protection accounts:
https://support.google.com/accounts/answer/185833

1. Enable 2-Step Verification at https://myaccount.google.com/security.
2. Open https://myaccount.google.com/apppasswords and create a dedicated TaskFlow credential.
3. Stop the old backend (Ctrl+C). From backend, in the same PowerShell terminal
   that already holds GOOGLE_CLIENT_ID:
   ```powershell
   .\scripts\start-gmail-dev.ps1
   ```
4. Enter your Gmail sender address, the 16-character App Password, then the
   PostgreSQL username/password as before.
5. Check `GET http://localhost:8080/api/v1/auth/options`:
   emailRegistrationEnabled should be true; googleClientId should still be present.
   This confirms configuration only, not that Google accepted SMTP credentials.
6. Refresh http://localhost:5173 and register an unused email you can access.
   Check inbox/spam for the code, then verify.

The Maven wrapper downloads the new Spring Boot Mail dependency on first build.
SMTP uses smtp.gmail.com:587 with required STARTTLS, certificate hostname
verification and bounded connect/read/write timeouts. Emails include HTML and
plain-text alternatives. The sender is the authenticated Gmail account; no arbitrary
From address. Existing OTP expiry, rate limits and one-time consumption remain.

Do not expose the App Password in screenshots, commits, frontend, chat or logs.
The helper clears the password from its environment after exiting.
If it is compromised, revoke it from Google account settings.
Do not use the ordinary Google account password.

## Troubleshooting
- No App Password option: verify 2-Step Verification and account restrictions.
- Send fails: check App Password, sender address and SMTP network access:
  `Test-NetConnection smtp.gmail.com -Port 587`. A successful TCP probe
  does not validate credentials. Re-enter them and retry the app.
- No message: check spam, the recipient address and whether that address was
  already registered (existing accounts receive no registration OTP).
- The options API is not a mail delivery health check.
- For local automated tests keep using AUTH_MAIL_MODE=mailpit and the existing
  Mailpit API helpers. Do not run smoke tests against the real Gmail sender.
- Gmail App Password is suitable for limited development/demo use, but Gmail
  has quotas and account-level restrictions. Production should use a dedicated
  transactional service with a verified domain and abuse/monitoring controls.
