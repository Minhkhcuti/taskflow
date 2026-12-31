-- Existing accounts keep their existing password/session access; their email was not verified.
ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN google_subject VARCHAR(255) UNIQUE;
CREATE TABLE registration_codes (
    email VARCHAR(254) PRIMARY KEY,
    code_hash VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL,
    attempts INT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
    window_start TIMESTAMPTZ NOT NULL,
    send_count INT NOT NULL CHECK (send_count BETWEEN 1 AND 5)
);
CREATE TABLE google_login_challenges (
    nonce_hash VARCHAR(64) PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ix_google_challenges_expiry ON google_login_challenges(expires_at);
CREATE TABLE auth_rate_limits (
    bucket VARCHAR(100) PRIMARY KEY,
    window_start TIMESTAMPTZ NOT NULL,
    hits INT NOT NULL
);
