-- Fixed Vietnam wall-clock schedule. Monthly recurrence retains the anchor day
-- (31 Jan -> 28 Feb -> 31 Mar), rather than drifting after short months.
CREATE FUNCTION tf_recurring_next(anchor DATE, wall TIME, step INTEGER, cadence TEXT, after_time TIMESTAMPTZ)
RETURNS TIMESTAMPTZ LANGUAGE plpgsql STABLE STRICT AS $$
DECLARE local_day DATE := (after_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
    n INTEGER; candidate DATE; result TIMESTAMPTZ; span INTEGER;
BEGIN
    IF step<1 OR step>30 OR cadence NOT IN ('DAILY','WEEKLY','MONTHLY') THEN
        RAISE EXCEPTION 'Invalid recurrence';
    END IF;
    IF cadence='MONTHLY' THEN
        n := greatest(0, ((extract(year FROM local_day)::int-extract(year FROM anchor)::int)*12
             +extract(month FROM local_day)::int-extract(month FROM anchor)::int)/step);
        candidate := (anchor+make_interval(months=>n*step))::date;
        result := (candidate+wall) AT TIME ZONE 'Asia/Ho_Chi_Minh';
        IF result<=after_time THEN candidate := (anchor+make_interval(months=>(n+1)*step))::date; END IF;
    ELSE
        span := step * CASE WHEN cadence='WEEKLY' THEN 7 ELSE 1 END;
        n := greatest(0,(local_day-anchor)/span);
        candidate := anchor+n*span;
        result := (candidate+wall) AT TIME ZONE 'Asia/Ho_Chi_Minh';
        IF result<=after_time THEN candidate := candidate+span; END IF;
    END IF;
    RETURN (candidate+wall) AT TIME ZONE 'Asia/Ho_Chi_Minh';
END $$;

CREATE TABLE recurring_rules (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id),
    title VARCHAR(200) NOT NULL CHECK (btrim(title)<>''),
    description VARCHAR(10000),
    priority VARCHAR(20) NOT NULL CHECK (priority IN ('LOW','MEDIUM','HIGH','URGENT')),
    assignee_id BIGINT REFERENCES users(id),
    cadence VARCHAR(12) NOT NULL CHECK (cadence IN ('DAILY','WEEKLY','MONTHLY')),
    interval_count INTEGER NOT NULL CHECK (interval_count BETWEEN 1 AND 30),
    anchor_date DATE NOT NULL,
    run_time TIME(0) NOT NULL CHECK (extract(second FROM run_time)=0),
    due_after_days INTEGER CHECK (due_after_days BETWEEN 0 AND 365),
    enabled BOOLEAN NOT NULL,
    next_run_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0 CHECK (version>=0),
    actor_id BIGINT NOT NULL REFERENCES users(id),
    retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count BETWEEN 0 AND 2),
    retry_after TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    UNIQUE(id,project_id),
    CHECK (enabled=(next_run_at IS NOT NULL)),
    CHECK (deleted_at IS NULL OR NOT enabled)
);
CREATE INDEX ix_recurring_due ON recurring_rules(next_run_at,id) WHERE enabled AND deleted_at IS NULL;
CREATE INDEX ix_recurring_project ON recurring_rules(project_id,id) WHERE deleted_at IS NULL;
CREATE TABLE recurring_runs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rule_id BIGINT NOT NULL,
    project_id BIGINT NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    task_id BIGINT,
    title VARCHAR(200) NOT NULL,
    state VARCHAR(12) NOT NULL CHECK (state IN ('SUCCEEDED','SKIPPED','FAILED')),
    result VARCHAR(40) NOT NULL,
    finished_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY(rule_id,project_id) REFERENCES recurring_rules(id,project_id),
    FOREIGN KEY(task_id,project_id) REFERENCES tasks(id,project_id),
    UNIQUE(rule_id,scheduled_at),
    CHECK ((state='SUCCEEDED')=(task_id IS NOT NULL))
);
CREATE INDEX ix_recurring_history ON recurring_runs(project_id,id DESC);
CREATE TRIGGER tf_recurring_rules_version AFTER INSERT OR UPDATE ON recurring_rules
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
CREATE TRIGGER tf_recurring_runs_version AFTER INSERT ON recurring_runs
    FOR EACH ROW EXECUTE FUNCTION tf_project_version();
