-- Binary content is transactional and backed up with PostgreSQL, not served as static files.
ALTER TABLE users ADD COLUMN avatar_revision VARCHAR(36);
CREATE TABLE user_avatars (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 1048576)
);
CREATE TABLE task_attachments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task_id BIGINT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    uploader_id BIGINT NOT NULL REFERENCES users(id),
    filename VARCHAR(180) NOT NULL CHECK (length(btrim(filename)) > 0),
    media_type VARCHAR(100) NOT NULL,
    size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
    content BYTEA NOT NULL CHECK (octet_length(content) = size_bytes),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_task_attachments_task ON task_attachments(task_id,id);

-- Existing soft-delete lifecycle: release file storage when the task is deleted.
CREATE FUNCTION tf_cleanup_task_attachments() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
        DELETE FROM task_attachments WHERE task_id=NEW.id;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER tf_cleanup_task_files AFTER UPDATE OF deleted_at ON tasks
    FOR EACH ROW EXECUTE FUNCTION tf_cleanup_task_attachments();

-- File changes participate in the existing collaboration revision protocol.
CREATE FUNCTION tf_attachment_revision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pid BIGINT;
BEGIN
    SELECT project_id INTO pid FROM tasks WHERE id=CASE WHEN TG_OP='DELETE' THEN OLD.task_id ELSE NEW.task_id END;
    IF pid IS NOT NULL THEN
        INSERT INTO collaboration_project_versions(project_id,revision) VALUES(pid,1)
        ON CONFLICT(project_id) DO UPDATE SET revision=collaboration_project_versions.revision+1;
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER tf_attachment_version AFTER INSERT OR DELETE ON task_attachments
    FOR EACH ROW EXECUTE FUNCTION tf_attachment_revision();
