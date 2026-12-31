-- Run once in taskflow_dev AFTER starting backend with Flyway V2.
-- Change ONLY the email below to an existing account you own.
-- Run this whole transaction in DBeaver as the database owner / authorized operator.
BEGIN;
SELECT pg_advisory_xact_lock(771202601);
WITH promoted AS (
    UPDATE users SET system_role='ADMIN', updated_at=now()
    WHERE email=lower(btrim('nguyenthetu1512@gmail.com'))
      AND enabled
      AND NOT EXISTS (SELECT 1 FROM users WHERE system_role='ADMIN')
    RETURNING id, email
), logged AS (
    INSERT INTO admin_audit_logs(target_user_id, action, previous_value, new_value, reason)
    SELECT id, 'BOOTSTRAP_ADMIN', 'USER', 'ADMIN', 'Initial administrator provisioned by database operator'
    FROM promoted
    RETURNING target_user_id
)
SELECT p.email, 'ADMIN' AS system_role FROM promoted p JOIN logged l ON l.target_user_id=p.id;
COMMIT;
-- Expect exactly one returned email on the first run.
-- Zero rows: check the email and whether an administrator already exists.
SELECT id, email, system_role, enabled FROM users WHERE system_role='ADMIN' ORDER BY id;
