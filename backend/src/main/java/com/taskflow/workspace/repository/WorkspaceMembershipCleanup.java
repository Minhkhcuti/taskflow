package com.taskflow.workspace.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class WorkspaceMembershipCleanup {
    private final JdbcTemplate jdbc;

    public WorkspaceMembershipCleanup(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // Called in the same transaction after locking the workspace.
    // Lock projects in a stable order, including archived projects.
    public void removeProjectAccess(Long workspaceId, Long userId) {
        jdbc.queryForList("""
            select id from projects where workspace_id = ? order by id for update
            """, Long.class, workspaceId);

        // Composite task FK requires assignee references to be cleared FIRST.
        // Do not filter out completed or soft-deleted tasks.
        jdbc.update("""
            update tasks t
            set assignee_id = null, version = version + 1,
                updated_at = greatest(clock_timestamp(), t.updated_at)
            from projects p
            where t.project_id = p.id and p.workspace_id = ? and t.assignee_id = ?
            """, workspaceId, userId);

        jdbc.update("""
            delete from project_members where workspace_id = ? and user_id = ?
            """, workspaceId, userId);
    }
}
