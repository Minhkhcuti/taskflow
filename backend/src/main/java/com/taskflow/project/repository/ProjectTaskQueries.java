package com.taskflow.project.repository;

import com.taskflow.project.dto.ProjectProgressResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ProjectTaskQueries {
    private final JdbcTemplate jdbc;

    public ProjectTaskQueries(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public ProjectProgressResponse progress(Long projectId) {
        return jdbc.queryForObject("""
            select count(*) as total,
                   count(*) filter (where status = 'DONE') as completed
            from tasks where project_id = ? and deleted_at is null
            """, (rs, rowNum) -> ProjectProgressResponse.of(projectId,
                rs.getLong("total"), rs.getLong("completed")), projectId);
    }

    // Call in transaction with workspace and project locked.
    public void clearAssignments(Long projectId, Long userId) {
        jdbc.update("""
            update tasks set assignee_id = null, version = version + 1,
                updated_at = greatest(clock_timestamp(), updated_at)
            where project_id = ? and assignee_id = ?
            """, projectId, userId);
    }
}
