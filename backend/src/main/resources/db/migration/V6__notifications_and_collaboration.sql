-- Persistent inbox. References, not duplicated task/comment text, are retained.
CREATE TABLE notifications (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipient_id BIGINT NOT NULL REFERENCES users(id),
    actor_id BIGINT REFERENCES users(id),
    workspace_id BIGINT NOT NULL REFERENCES workspaces(id),
    project_id BIGINT REFERENCES projects(id),
    task_id BIGINT REFERENCES tasks(id),
    kind VARCHAR(32) NOT NULL CHECK (kind IN (
      'TASK_ASSIGNED','TASK_UNASSIGNED','TASK_STATUS_CHANGED','TASK_COMMENTED',
      'PROJECT_MEMBER_ADDED','WORKSPACE_INVITED','INVITATION_ACCEPTED',
      'TASK_DUE_SOON','TASK_OVERDUE')),
    detail VARCHAR(20),
    dedupe_key VARCHAR(180),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at TIMESTAMPTZ,
    CHECK (task_id IS NULL OR project_id IS NOT NULL),
    UNIQUE (recipient_id, dedupe_key)
);
CREATE INDEX ix_notifications_recipient ON notifications(recipient_id,id DESC);
CREATE INDEX ix_notifications_unread ON notifications(recipient_id,id DESC) WHERE read_at IS NULL;

-- Scope revisions are transactional: rolls back with the original mutation.
-- One row per project/workspace rather than one row for every task update.
CREATE TABLE collaboration_project_versions (
    project_id BIGINT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE collaboration_workspace_versions (
    workspace_id BIGINT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL DEFAULT 0
);

CREATE FUNCTION tf_project_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pid BIGINT;
BEGIN
    IF TG_TABLE_NAME = 'projects' THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        pid := NEW.id;
    ELSIF TG_TABLE_NAME = 'comments' THEN
        SELECT project_id INTO pid FROM tasks
          WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.task_id ELSE NEW.task_id END;
    ELSE
        pid := CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END;
    END IF;
    IF pid IS NOT NULL THEN
        INSERT INTO collaboration_project_versions(project_id,revision) VALUES(pid,1)
        ON CONFLICT(project_id) DO UPDATE SET revision=collaboration_project_versions.revision+1;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;

CREATE FUNCTION tf_workspace_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE wid BIGINT;
BEGIN
    IF TG_TABLE_NAME = 'workspaces' THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        wid := NEW.id;
    ELSE
        wid := CASE WHEN TG_OP = 'DELETE' THEN OLD.workspace_id ELSE NEW.workspace_id END;
    END IF;
    INSERT INTO collaboration_workspace_versions(workspace_id,revision) VALUES(wid,1)
    ON CONFLICT(workspace_id) DO UPDATE SET revision=collaboration_workspace_versions.revision+1;
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;

CREATE TRIGGER tf_projects_version AFTER INSERT OR UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_project_members_version AFTER INSERT OR UPDATE OR DELETE ON project_members FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_tasks_version AFTER INSERT OR UPDATE OR DELETE ON tasks FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_comments_version AFTER INSERT OR UPDATE OR DELETE ON comments FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_workspaces_version AFTER INSERT OR UPDATE ON workspaces FOR EACH ROW EXECUTE FUNCTION tf_workspace_version();
CREATE TRIGGER tf_workspace_members_version AFTER INSERT OR UPDATE OR DELETE ON workspace_members FOR EACH ROW EXECUTE FUNCTION tf_workspace_version();
