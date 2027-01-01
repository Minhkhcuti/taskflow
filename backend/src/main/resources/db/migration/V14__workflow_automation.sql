-- Project-scoped rules and transactional delivery ledger.
CREATE TABLE automation_rules (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id),
    name VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
    trigger_code VARCHAR(24) NOT NULL CHECK (trigger_code IN ('TASK_CREATED','STATUS_CHANGED','DUE_SOON','OVERDUE','DEPENDENCY_READY','MILESTONE_COMPLETED')),
    condition_status VARCHAR(20) CHECK (condition_status IN ('BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE')),
    condition_priority VARCHAR(20) CHECK (condition_priority IN ('LOW','MEDIUM','HIGH','URGENT')),
    action_code VARCHAR(20) NOT NULL CHECK (action_code IN ('ASSIGN','SET_PRIORITY','NOTIFY')),
    target_user_id BIGINT REFERENCES users(id),
    target_priority VARCHAR(20) CHECK (target_priority IN ('LOW','MEDIUM','HIGH','URGENT')),
    enabled BOOLEAN NOT NULL DEFAULT true,
    deleted_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0 CHECK (version>=0),
    actor_id BIGINT NOT NULL REFERENCES users(id),
    CHECK ((action_code='ASSIGN' AND target_user_id IS NOT NULL AND target_priority IS NULL)
        OR (action_code='SET_PRIORITY' AND target_user_id IS NULL AND target_priority IS NOT NULL)
        OR (action_code='NOTIFY' AND target_priority IS NULL))
);
CREATE INDEX ix_automation_rules_project ON automation_rules(project_id,trigger_code) WHERE enabled AND deleted_at IS NULL;
CREATE TABLE automation_runs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rule_id BIGINT NOT NULL REFERENCES automation_rules(id),
    rule_version BIGINT NOT NULL,
    project_id BIGINT NOT NULL REFERENCES projects(id),
    task_id BIGINT NOT NULL REFERENCES tasks(id),
    rule_name VARCHAR(100) NOT NULL,
    trigger_code VARCHAR(24) NOT NULL,
    event_key VARCHAR(160) NOT NULL,
    event_status VARCHAR(20),
    event_due DATE,
    milestone_id BIGINT,
    state VARCHAR(12) NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','SUCCEEDED','SKIPPED','FAILED')),
    result VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    UNIQUE(rule_id,event_key)
);
CREATE INDEX ix_automation_pending ON automation_runs(id) WHERE state='PENDING';
CREATE INDEX ix_automation_history ON automation_runs(project_id,id DESC);
ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check CHECK(kind IN (
    'TASK_ASSIGNED','TASK_UNASSIGNED','TASK_STATUS_CHANGED','TASK_COMMENTED','PROJECT_MEMBER_ADDED',
    'WORKSPACE_INVITED','INVITATION_ACCEPTED','TASK_DUE_SOON','TASK_OVERDUE','AUTOMATION'));

CREATE FUNCTION tf_enqueue_automation(pid BIGINT, tid BIGINT, event VARCHAR, eventkey VARCHAR, status VARCHAR, mid BIGINT DEFAULT NULL)
RETURNS void LANGUAGE SQL AS $$
    INSERT INTO automation_runs(rule_id,rule_version,project_id,task_id,rule_name,trigger_code,event_key,event_status,milestone_id)
    SELECT r.id,r.version,pid,tid,r.name,event,eventkey,status,mid
    FROM automation_rules r WHERE r.project_id=pid AND r.enabled AND r.deleted_at IS NULL AND r.trigger_code=event
    ORDER BY r.id
    ON CONFLICT(rule_id,event_key) DO NOTHING;
$$;

CREATE FUNCTION tf_automation_task_events() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k text; successor record; mid bigint;
BEGIN
    IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
    k := NEW.id || ':' || NEW.version;
    IF TG_OP='INSERT' THEN
        PERFORM tf_enqueue_automation(NEW.project_id,NEW.id,'TASK_CREATED','create:'||NEW.id,NULL);
        RETURN NEW;
    END IF;
    IF OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NEW; END IF;
    PERFORM tf_enqueue_automation(NEW.project_id,NEW.id,'STATUS_CHANGED','status:'||k,NEW.status);
    IF NEW.status='DONE' AND OLD.status<>'DONE' THEN
        FOR successor IN
            SELECT t.id FROM task_dependencies d JOIN tasks t ON t.id=d.task_id
            WHERE d.predecessor_id=NEW.id AND t.deleted_at IS NULL AND t.status<>'DONE'
            AND NOT EXISTS (SELECT 1 FROM task_dependencies a JOIN tasks p ON p.id=a.predecessor_id
                WHERE a.task_id=t.id AND p.deleted_at IS NULL AND p.status<>'DONE')
        LOOP
            PERFORM tf_enqueue_automation(NEW.project_id,successor.id,'DEPENDENCY_READY','ready:'||k||':'||successor.id,NULL);
        END LOOP;
        SELECT milestone_id INTO mid FROM task_milestone_links WHERE task_id=NEW.id;
        IF mid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM task_milestone_links l JOIN tasks t ON t.id=l.task_id
            WHERE l.milestone_id=mid AND t.deleted_at IS NULL AND t.status<>'DONE') THEN
            PERFORM tf_enqueue_automation(NEW.project_id,NEW.id,'MILESTONE_COMPLETED','milestone:'||mid||':'||k,'DONE',mid);
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER tf_automation_task_events AFTER INSERT OR UPDATE OF status ON tasks
    FOR EACH ROW EXECUTE FUNCTION tf_automation_task_events();
CREATE TRIGGER tf_automation_rule_version AFTER INSERT OR UPDATE ON automation_rules
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
