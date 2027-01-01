-- Definitions are project-scoped, and values cannot link across projects.
CREATE TABLE project_custom_fields (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL CHECK (btrim(name)<>''),
    kind VARCHAR(12) NOT NULL CHECK (kind IN ('TEXT','NUMBER','DATE','SELECT','CHECKBOX')),
    options TEXT NOT NULL DEFAULT '' CHECK (char_length(options)<=1600),
    version BIGINT NOT NULL DEFAULT 0 CHECK (version>=0),
    UNIQUE(id,project_id)
);
CREATE UNIQUE INDEX ux_custom_field_name ON project_custom_fields(project_id,tf_search_normalize(name));
CREATE TABLE task_custom_values (
    project_id BIGINT NOT NULL,
    task_id BIGINT NOT NULL,
    field_id BIGINT NOT NULL,
    value VARCHAR(1000),
    version BIGINT NOT NULL DEFAULT 1 CHECK (version>=1),
    PRIMARY KEY(task_id,field_id),
    FOREIGN KEY(task_id,project_id) REFERENCES tasks(id,project_id) ON DELETE CASCADE,
    FOREIGN KEY(field_id,project_id) REFERENCES project_custom_fields(id,project_id) ON DELETE CASCADE
);
CREATE INDEX ix_custom_values_field ON task_custom_values(field_id,project_id);
CREATE TRIGGER tf_custom_fields_version AFTER INSERT OR UPDATE OR DELETE ON project_custom_fields
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_custom_values_version AFTER INSERT OR UPDATE OR DELETE ON task_custom_values
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();

-- A detached snapshot, private to workspace administrators; no live source FK.
CREATE TABLE project_templates (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (btrim(name)<>''),
    description VARCHAR(2000),
    snapshot JSONB NOT NULL CHECK (jsonb_typeof(snapshot)='object'),
    created_by BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_project_template_name ON project_templates(workspace_id,tf_search_normalize(name));
CREATE TRIGGER tf_templates_version AFTER INSERT OR DELETE ON project_templates
    FOR EACH ROW EXECUTE FUNCTION tf_workspace_version();

-- Called only by the transactional service after authorization and project creation.
-- No original IDs, assignees, dates, values or completed state are carried forward.
CREATE FUNCTION tf_instantiate_template(pid BIGINT, actor BIGINT, snap JSONB)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE item JSONB; tid BIGINT; pos BIGINT := 0;
BEGIN
    INSERT INTO project_custom_fields(project_id,name,kind,options)
        SELECT pid,f.name,f.kind,f.options FROM jsonb_to_recordset(snap->'fields') AS f(name TEXT,kind TEXT,options TEXT);
    INSERT INTO project_labels(project_id,name,color)
        SELECT pid,l.name,l.color FROM jsonb_to_recordset(snap->'labels') AS l(name TEXT,color TEXT);
    FOR item IN SELECT value FROM jsonb_array_elements(snap->'tasks') LOOP
        pos := pos+1024;
        INSERT INTO tasks(project_id,creator_id,title,description,status,priority,position)
            VALUES(pid,actor,item->>'title',item->>'description','TODO',item->>'priority',pos) RETURNING id INTO tid;
        INSERT INTO task_subtasks(project_id,task_id,title)
            SELECT pid,tid,value FROM jsonb_array_elements_text(item->'subtasks');
        INSERT INTO task_label_links(project_id,task_id,label_id)
            SELECT pid,tid,l.id FROM project_labels l
            WHERE l.project_id=pid AND l.name IN (SELECT value FROM jsonb_array_elements_text(item->'labels'));
    END LOOP;
END $$;
