-- Business audit history; append-only through the application. Historical labels
-- are snapshots. No credential, email, description body, comment body or file data.
CREATE TABLE activity_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id BIGINT NOT NULL,
    project_id BIGINT,
    task_id BIGINT,
    actor_id BIGINT NOT NULL,
    actor_name VARCHAR(100) NOT NULL,
    category VARCHAR(20) NOT NULL CHECK (category IN ('TASK','COMMENT','FILE','MEMBER','PROJECT','WORKSPACE','INVITATION')),
    action VARCHAR(30) NOT NULL CHECK (action IN ('CREATED','UPDATED','DELETED','ADDED','REMOVED','REORDERED','INVITED','RESOLVED')),
    field VARCHAR(30),
    old_value VARCHAR(200),
    new_value VARCHAR(200),
    subject_name VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CHECK (task_id IS NULL OR project_id IS NOT NULL)
);
CREATE INDEX ix_activity_workspace ON activity_events(workspace_id,id DESC);
CREATE INDEX ix_activity_project ON activity_events(project_id,id DESC) WHERE project_id IS NOT NULL;
CREATE INDEX ix_activity_task ON activity_events(task_id,id DESC) WHERE task_id IS NOT NULL;

-- The application sets a transaction-local actor only after establishing identity.
-- No session-level value survives commit/rollback on pooled connections.
-- Direct maintenance SQL without this context is intentionally outside this trail.
CREATE FUNCTION tf_audit_emit(wid BIGINT,pid BIGINT,tid BIGINT,cat TEXT,act TEXT,
    fld TEXT DEFAULT NULL,oldval TEXT DEFAULT NULL,newval TEXT DEFAULT NULL,subject TEXT DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE actor BIGINT; label TEXT;
BEGIN
    actor := NULLIF(current_setting('taskflow.audit_actor',true),'')::BIGINT;
    IF actor IS NULL OR wid IS NULL THEN RETURN; END IF;
    SELECT full_name INTO label FROM users WHERE id=actor;
    IF label IS NULL THEN RETURN; END IF;
    INSERT INTO activity_events(workspace_id,project_id,task_id,actor_id,actor_name,category,action,field,old_value,new_value,subject_name)
    VALUES(wid,pid,tid,actor,label,cat,act,fld,oldval,newval,subject);
END $$;

CREATE FUNCTION tf_audit_user_label(uid BIGINT) RETURNS TEXT LANGUAGE sql STABLE AS $$
    SELECT full_name::TEXT FROM users WHERE id=uid
$$;

CREATE FUNCTION tf_audit_workspace() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='INSERT' THEN
        PERFORM tf_audit_emit(NEW.id,NULL,NULL,'WORKSPACE','CREATED',NULL,NULL,NULL,NEW.name);
    ELSE
        IF OLD.name IS DISTINCT FROM NEW.name THEN
            PERFORM tf_audit_emit(NEW.id,NULL,NULL,'WORKSPACE','UPDATED','NAME',OLD.name,NEW.name);
        END IF;
        IF OLD.description IS DISTINCT FROM NEW.description THEN
            PERFORM tf_audit_emit(NEW.id,NULL,NULL,'WORKSPACE','UPDATED','DESCRIPTION');
        END IF;
        IF OLD.status IS DISTINCT FROM NEW.status THEN
            PERFORM tf_audit_emit(NEW.id,NULL,NULL,'WORKSPACE','UPDATED','STATUS',OLD.status,NEW.status);
        END IF;
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION tf_audit_project() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='INSERT' THEN
        PERFORM tf_audit_emit(NEW.workspace_id,NEW.id,NULL,'PROJECT','CREATED',NULL,NULL,NULL,NEW.name);
    ELSE
        IF OLD.name IS DISTINCT FROM NEW.name THEN
            PERFORM tf_audit_emit(NEW.workspace_id,NEW.id,NULL,'PROJECT','UPDATED','NAME',OLD.name,NEW.name);
        END IF;
        IF OLD.description IS DISTINCT FROM NEW.description THEN
            PERFORM tf_audit_emit(NEW.workspace_id,NEW.id,NULL,'PROJECT','UPDATED','DESCRIPTION');
        END IF;
        IF OLD.status IS DISTINCT FROM NEW.status THEN
            PERFORM tf_audit_emit(NEW.workspace_id,NEW.id,NULL,'PROJECT','UPDATED','STATUS',OLD.status,NEW.status);
        END IF;
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION tf_audit_membership() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE wid BIGINT; pid BIGINT; uid BIGINT; label TEXT;
BEGIN
    IF TG_OP='DELETE' THEN wid:=OLD.workspace_id; uid:=OLD.user_id;
    ELSE wid:=NEW.workspace_id; uid:=NEW.user_id; END IF;
    IF TG_TABLE_NAME='project_members' THEN
        IF TG_OP='DELETE' THEN pid:=OLD.project_id; ELSE pid:=NEW.project_id; END IF;
    END IF;
    label:=tf_audit_user_label(uid);
    IF TG_OP='INSERT' THEN
        PERFORM tf_audit_emit(wid,pid,NULL,'MEMBER','ADDED',NULL,NULL,NULL,label);
    ELSIF TG_OP='DELETE' THEN
        PERFORM tf_audit_emit(wid,pid,NULL,'MEMBER','REMOVED',NULL,NULL,NULL,label);
    ELSIF TG_TABLE_NAME='workspace_members' THEN
        IF OLD.role IS DISTINCT FROM NEW.role THEN
            PERFORM tf_audit_emit(wid,NULL,NULL,'MEMBER','UPDATED','ROLE',OLD.role,NEW.role,label);
        END IF;
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;

CREATE FUNCTION tf_audit_invitation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='INSERT' THEN
        PERFORM tf_audit_emit(NEW.workspace_id,NULL,NULL,'INVITATION','INVITED',NULL,NULL,NULL,tf_audit_user_label(NEW.recipient_id));
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
        -- Expired rows are housekeeping, not an actor's intentional action.
        IF NEW.status <> 'EXPIRED' THEN
            PERFORM tf_audit_emit(NEW.workspace_id,NULL,NULL,'INVITATION','RESOLVED','STATUS',OLD.status,NEW.status,tf_audit_user_label(NEW.recipient_id));
        END IF;
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION tf_audit_task() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE wid BIGINT;
BEGIN
    SELECT workspace_id INTO wid FROM projects WHERE id=NEW.project_id;
    IF TG_OP='INSERT' THEN
        PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','CREATED',NULL,NULL,NULL,NEW.title);
    ELSIF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
        PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','DELETED',NULL,NULL,NULL,NEW.title);
    ELSIF NEW.deleted_at IS NULL THEN
        IF OLD.title IS DISTINCT FROM NEW.title THEN
            PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','UPDATED','TITLE',OLD.title,NEW.title);
        END IF;
        IF OLD.description IS DISTINCT FROM NEW.description THEN
            PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','UPDATED','DESCRIPTION');
        END IF;
        IF OLD.status IS DISTINCT FROM NEW.status THEN
            PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','UPDATED','STATUS',OLD.status,NEW.status);
        END IF;
        IF OLD.priority IS DISTINCT FROM NEW.priority THEN
            PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','UPDATED','PRIORITY',OLD.priority,NEW.priority);
        END IF;
        IF OLD.assignee_id IS DISTINCT FROM NEW.assignee_id THEN
            PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','UPDATED','ASSIGNEE',tf_audit_user_label(OLD.assignee_id),tf_audit_user_label(NEW.assignee_id));
        END IF;
        IF OLD.start_date IS DISTINCT FROM NEW.start_date THEN
            PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','UPDATED','START_DATE',OLD.start_date::TEXT,NEW.start_date::TEXT);
        END IF;
        IF OLD.due_date IS DISTINCT FROM NEW.due_date THEN
            PERFORM tf_audit_emit(wid,NEW.project_id,NEW.id,'TASK','UPDATED','DUE_DATE',OLD.due_date::TEXT,NEW.due_date::TEXT);
        END IF;
        -- position/version/updated_at alone are technical updates, not events.
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION tf_audit_comment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE wid BIGINT; pid BIGINT;
BEGIN
    SELECT p.workspace_id,t.project_id INTO wid,pid FROM tasks t JOIN projects p ON p.id=t.project_id WHERE t.id=NEW.task_id;
    IF TG_OP='INSERT' THEN
        PERFORM tf_audit_emit(wid,pid,NEW.task_id,'COMMENT','ADDED');
    ELSIF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
        PERFORM tf_audit_emit(wid,pid,NEW.task_id,'COMMENT','DELETED');
    ELSIF NEW.deleted_at IS NULL AND OLD.content IS DISTINCT FROM NEW.content THEN
        PERFORM tf_audit_emit(wid,pid,NEW.task_id,'COMMENT','UPDATED');
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION tf_audit_attachment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE wid BIGINT; pid BIGINT; tid BIGINT; label TEXT;
BEGIN
    IF TG_OP='DELETE' THEN tid:=OLD.task_id; label:=OLD.filename;
    ELSE tid:=NEW.task_id; label:=NEW.filename; END IF;
    -- The task deletion event covers automatic file cleanup; avoid redundant rows.
    SELECT p.workspace_id,t.project_id INTO wid,pid FROM tasks t JOIN projects p ON p.id=t.project_id
        WHERE t.id=tid AND t.deleted_at IS NULL;
    IF TG_OP='DELETE' THEN
        PERFORM tf_audit_emit(wid,pid,tid,'FILE','REMOVED',NULL,NULL,NULL,label);
        RETURN OLD;
    ELSE
        PERFORM tf_audit_emit(wid,pid,tid,'FILE','ADDED',NULL,NULL,NULL,label);
        RETURN NEW;
    END IF;
END $$;

CREATE TRIGGER tf_audit_workspaces AFTER INSERT OR UPDATE ON workspaces FOR EACH ROW EXECUTE FUNCTION tf_audit_workspace();
CREATE TRIGGER tf_audit_projects AFTER INSERT OR UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION tf_audit_project();
CREATE TRIGGER tf_audit_workspace_members AFTER INSERT OR UPDATE OR DELETE ON workspace_members FOR EACH ROW EXECUTE FUNCTION tf_audit_membership();
CREATE TRIGGER tf_audit_project_members AFTER INSERT OR DELETE ON project_members FOR EACH ROW EXECUTE FUNCTION tf_audit_membership();
CREATE TRIGGER tf_audit_invitations AFTER INSERT OR UPDATE ON workspace_invitations FOR EACH ROW EXECUTE FUNCTION tf_audit_invitation();
CREATE TRIGGER tf_audit_tasks AFTER INSERT OR UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION tf_audit_task();
CREATE TRIGGER tf_audit_comments AFTER INSERT OR UPDATE ON comments FOR EACH ROW EXECUTE FUNCTION tf_audit_comment();
CREATE TRIGGER tf_audit_attachments AFTER INSERT OR DELETE ON task_attachments FOR EACH ROW EXECUTE FUNCTION tf_audit_attachment();
