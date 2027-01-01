-- Server-owned timers and completed work sessions; retain history if assignment changes.
CREATE TABLE task_time_estimates (
    task_id BIGINT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    minutes INTEGER NOT NULL CHECK (minutes BETWEEN 0 AND 60000),
    version BIGINT NOT NULL DEFAULT 1 CHECK (version > 0),
    FOREIGN KEY (task_id,project_id) REFERENCES tasks(id,project_id) ON DELETE CASCADE
);
CREATE TABLE task_time_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task_id BIGINT NOT NULL,
    project_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL REFERENCES users(id),
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    source VARCHAR(10) NOT NULL CHECK (source IN ('TIMER','MANUAL')),
    note VARCHAR(240) NOT NULL DEFAULT '',
    version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (task_id,project_id) REFERENCES tasks(id,project_id) ON DELETE CASCADE,
    CHECK (ended_at IS NULL OR ended_at>started_at),
    CHECK (source='TIMER' OR ended_at IS NOT NULL)
);
CREATE UNIQUE INDEX ux_time_one_running ON task_time_entries(user_id) WHERE ended_at IS NULL;
CREATE INDEX ix_time_task ON task_time_entries(task_id,started_at DESC,id DESC);
CREATE INDEX ix_time_user ON task_time_entries(user_id,started_at,ended_at);
CREATE INDEX ix_time_project_completed ON task_time_entries(project_id,started_at,ended_at) WHERE ended_at IS NOT NULL;
CREATE TRIGGER tf_time_estimate_version AFTER INSERT OR UPDATE OR DELETE ON task_time_estimates
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_time_entry_version AFTER INSERT OR UPDATE OR DELETE ON task_time_entries
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
