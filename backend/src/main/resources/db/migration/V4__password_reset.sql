-- Separate purpose: registration codes can never reset a password.
CREATE TABLE password_reset_codes (
    email VARCHAR(254) PRIMARY KEY CHECK (email = lower(btrim(email))),
    code_hash VARCHAR(64) NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
    expires_at TIMESTAMPTZ NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL,
    attempts INT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
    window_start TIMESTAMPTZ NOT NULL,
    send_count INT NOT NULL CHECK (send_count BETWEEN 1 AND 5),
    consumed_at TIMESTAMPTZ,
    CHECK (expires_at > sent_at)
);
CREATE INDEX ix_password_reset_expiry ON password_reset_codes(expires_at);
