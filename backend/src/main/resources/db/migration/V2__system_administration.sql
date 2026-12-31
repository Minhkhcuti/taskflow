-- Existing users remain enabled and have no system administration privileges.
ALTER TABLE users
    ADD COLUMN system_role VARCHAR(12) NOT NULL DEFAULT 'USER'
        CHECK (system_role IN ('USER', 'ADMIN')),
    ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE admin_audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id BIGINT REFERENCES users(id),
    target_user_id BIGINT NOT NULL REFERENCES users(id),
    action VARCHAR(32) NOT NULL CHECK (action IN (
        'BOOTSTRAP_ADMIN', 'CHANGE_ROLE', 'LOCK_USER', 'UNLOCK_USER', 'REVOKE_SESSIONS')),
    previous_value VARCHAR(32),
    new_value VARCHAR(32),
    reason VARCHAR(500) NOT NULL CHECK (btrim(reason) <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_admin_audit_time ON admin_audit_logs (created_at DESC, id DESC);
CREATE INDEX ix_users_admin ON users (system_role, enabled);
