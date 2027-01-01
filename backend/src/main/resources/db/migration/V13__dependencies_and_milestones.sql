-- Finish-to-start, directed links within one project. Application serializes
-- graph changes under the same project lock used by task status mutations.
CREATE TABLE task_dependencies (
    project_id BIGINT NOT NULL,
    task_id BIGINT NOT NULL,
    predecessor_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(task_id, predecessor_id),
    CHECK (task_id <> predecessor_id),
    FOREIGN KEY(task_id, project_id) REFERENCES tasks(id, project_id) ON DELETE CASCADE,
    FOREIGN KEY(predecessor_id, project_id) REFERENCES tasks(id, project_id) ON DELETE CASCADE
);
CREATE INDEX ix_dependency_project ON task_dependencies(project_id, task_id);
CREATE INDEX ix_dependency_predecessor ON task_dependencies(predecessor_id);

CREATE TABLE project_milestones (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title VARCHAR(120) NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
    description VARCHAR(500) NOT NULL DEFAULT '',
    due_date DATE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
    UNIQUE(id, project_id)
);
CREATE INDEX ix_milestone_project ON project_milestones(project_id, due_date, id);
CREATE TABLE task_milestone_links (
    task_id BIGINT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    milestone_id BIGINT NOT NULL,
    FOREIGN KEY(task_id, project_id) REFERENCES tasks(id, project_id) ON DELETE CASCADE,
    FOREIGN KEY(milestone_id, project_id) REFERENCES project_milestones(id, project_id) ON DELETE CASCADE
);
CREATE INDEX ix_task_milestone ON task_milestone_links(milestone_id, project_id);

CREATE TRIGGER tf_dependency_version AFTER INSERT OR DELETE ON task_dependencies
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_milestone_version AFTER INSERT OR UPDATE OR DELETE ON project_milestones
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_milestone_link_version AFTER INSERT OR UPDATE OR DELETE ON task_milestone_links
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();

-- Soft-deleted tasks must not leave a permanently blocked successor or
-- contribute to milestone progress. Task deletion is already audited.
CREATE FUNCTION tf_planning_task_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
        DELETE FROM task_dependencies WHERE task_id=NEW.id OR predecessor_id=NEW.id;
        DELETE FROM task_milestone_links WHERE task_id=NEW.id;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER tf_planning_task_cleanup AFTER UPDATE OF deleted_at ON tasks
    FOR EACH ROW EXECUTE FUNCTION tf_planning_task_cleanup();
