-- Existing OTP rows and throttling history are preserved.
ALTER TABLE password_reset_codes
    ADD COLUMN reset_token_hash VARCHAR(64),
    ADD COLUMN reset_token_expires_at TIMESTAMPTZ,
    ADD CONSTRAINT ck_reset_token_pair CHECK (
        (reset_token_hash IS NULL AND reset_token_expires_at IS NULL)
        OR (reset_token_hash IS NOT NULL AND reset_token_expires_at IS NOT NULL
            AND consumed_at IS NOT NULL)
    );
