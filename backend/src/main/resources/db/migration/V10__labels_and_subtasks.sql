-- Project-scoped vocabulary; the composite foreign keys reject cross-project links.
ALTER TABLE tasks ADD CONSTRAINT ux_tasks_id_project UNIQUE (id, project_id);
CREATE TABLE project_labels (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name VARCHAR(40) NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
    color VARCHAR(16) NOT NULL CHECK (color IN ('SLATE','BLUE','CYAN','GREEN','AMBER','ROSE','VIOLET','ORANGE')),
    version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
    UNIQUE (id, project_id)
);
CREATE UNIQUE INDEX ux_project_label_name ON project_labels(project_id, tf_search_normalize(name));

CREATE TABLE task_label_links (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL,
    task_id BIGINT NOT NULL,
    label_id BIGINT NOT NULL,
    UNIQUE (task_id, label_id),
    FOREIGN KEY (task_id, project_id) REFERENCES tasks(id, project_id) ON DELETE CASCADE,
    FOREIGN KEY (label_id, project_id) REFERENCES project_labels(id, project_id) ON DELETE CASCADE
);
CREATE INDEX ix_task_labels_project ON task_label_links(project_id, task_id);
CREATE INDEX ix_task_labels_label ON task_label_links(label_id, project_id);

-- A subtask is a one-level checklist item, not a second Kanban task.
CREATE TABLE task_subtasks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL,
    task_id BIGINT NOT NULL,
    title VARCHAR(200) NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
    done BOOLEAN NOT NULL DEFAULT false,
    version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (task_id, project_id) REFERENCES tasks(id, project_id) ON DELETE CASCADE
);
CREATE INDEX ix_subtasks_task ON task_subtasks(task_id,id);
CREATE INDEX ix_subtasks_project ON task_subtasks(project_id,task_id);

-- Mutations use existing transaction-local actor and project locks.
CREATE TRIGGER tf_labels_version AFTER INSERT OR UPDATE OR DELETE ON project_labels
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_task_labels_version AFTER INSERT OR DELETE ON task_label_links
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_subtasks_version AFTER INSERT OR UPDATE OR DELETE ON task_subtasks
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
