-- Reporting reuses business audit events and current task assignments.
CREATE INDEX ix_activity_report_completion
    ON activity_events(workspace_id,created_at,project_id,task_id)
    WHERE category='TASK' AND action='UPDATED' AND field='STATUS' AND new_value='DONE';
CREATE INDEX ix_activity_report_task_completion
    ON activity_events(task_id,created_at DESC,id DESC)
    WHERE category='TASK' AND action='UPDATED' AND field='STATUS' AND new_value='DONE';
CREATE INDEX ix_tasks_report_created
    ON tasks(project_id,created_at) WHERE deleted_at IS NULL;
