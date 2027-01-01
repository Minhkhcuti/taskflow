-- Give pre-V17 deleted tasks a fresh recovery window. Previously removed
-- attachments/dependencies cannot be reconstructed from existing data.
ALTER TABLE tasks ADD COLUMN deleted_by BIGINT REFERENCES users(id);
ALTER TABLE tasks ADD COLUMN restore_until TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN purged_at TIMESTAMPTZ;
UPDATE tasks SET restore_until=greatest(deleted_at+interval '720 hours',now()+interval '720 hours')
    WHERE deleted_at IS NOT NULL;
ALTER TABLE tasks ADD CONSTRAINT ck_task_trash_state CHECK (
    (deleted_at IS NULL AND deleted_by IS NULL AND restore_until IS NULL AND purged_at IS NULL)
    OR (deleted_at IS NOT NULL AND restore_until IS NOT NULL AND restore_until>=deleted_at
        AND (purged_at IS NULL OR purged_at>=deleted_at))
);
CREATE INDEX ix_tasks_trash ON tasks(project_id,deleted_at DESC,id DESC)
    WHERE deleted_at IS NOT NULL AND purged_at IS NULL;

-- Attachments remain private because all file endpoints already check active
-- tasks; their bytes still count against the existing workspace quota.
DROP TRIGGER tf_cleanup_task_files ON tasks;

CREATE FUNCTION tf_task_trash_metadata() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
        NEW.deleted_by := NULLIF(current_setting('taskflow.audit_actor',true),'')::bigint;
        NEW.restore_until := NEW.deleted_at+interval '720 hours';
    ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
        IF OLD.purged_at IS NOT NULL OR OLD.restore_until<=now() THEN
            RAISE EXCEPTION 'Task recovery window expired';
        END IF;
        NEW.deleted_by := NULL;
        NEW.restore_until := NULL;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER tf_task_trash_metadata BEFORE UPDATE OF deleted_at ON tasks
    FOR EACH ROW EXECUTE FUNCTION tf_task_trash_metadata();

-- Never replay old pending events when the task is later restored.
CREATE FUNCTION tf_task_trash_cancel_automation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
        UPDATE automation_runs SET state='SKIPPED',result='TASK_MISSING',finished_at=now()
        WHERE task_id=NEW.id AND state='PENDING';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER tf_task_trash_cancel_automation AFTER UPDATE OF deleted_at ON tasks
    FOR EACH ROW EXECUTE FUNCTION tf_task_trash_cancel_automation();
