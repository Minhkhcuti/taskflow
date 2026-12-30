package com.taskflow.dashboard.service;

import com.taskflow.dashboard.dto.DashboardResponse;
import com.taskflow.project.dto.ProjectProgressResponse;
import com.taskflow.task.entity.TaskStatus;
import com.taskflow.workspace.service.WorkspaceAccess;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.sql.Types;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.EnumMap;

@Service
public class DashboardService {
    private final NamedParameterJdbcTemplate jdbc;
    private final WorkspaceAccess workspaces;

    public DashboardService(NamedParameterJdbcTemplate jdbc, WorkspaceAccess workspaces) {
        this.jdbc = jdbc;
        this.workspaces = workspaces;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public DashboardResponse get(Long actorId, Long workspaceId) {
        if (workspaceId != null) workspaces.forRead(workspaceId, actorId);
        var params = new MapSqlParameterSource().addValue("actor", actorId)
                .addValue("workspace", workspaceId, Types.BIGINT)
                .addValue("today", LocalDate.now(ZoneOffset.UTC));
        return jdbc.queryForObject("""
            with my_workspaces as (
                select w.id, w.status, m.role from workspaces w
                join workspace_members m on m.workspace_id = w.id
                where m.user_id = :actor
                  and (cast(:workspace as bigint) is null or w.id = :workspace)
            ), visible_projects as (
                select p.id, (p.status = 'ACTIVE' and w.status = 'ACTIVE') as active
                from projects p join my_workspaces w on p.workspace_id = w.id
                where w.role in ('OWNER', 'ADMIN') or exists (
                    select 1 from project_members pm where pm.project_id = p.id and pm.user_id = :actor
                )
            ), visible_tasks as (
                select t.status, t.assignee_id, t.due_date, p.active
                from tasks t join visible_projects p on t.project_id = p.id
                where t.deleted_at is null
            )
            select (select count(*) from my_workspaces) as workspaces,
                   (select count(*) from my_workspaces where status = 'ACTIVE') as active_workspaces,
                   (select count(*) from visible_projects) as projects,
                   (select count(*) from visible_projects where active) as active_projects,
                   count(*) as total_tasks,
                   count(*) filter (where status = 'BACKLOG') as backlog,
                   count(*) filter (where status = 'TODO') as todo,
                   count(*) filter (where status = 'IN_PROGRESS') as in_progress,
                   count(*) filter (where status = 'IN_REVIEW') as in_review,
                   count(*) filter (where status = 'DONE') as done,
                   count(*) filter (where active and status <> 'DONE' and assignee_id = :actor) as my_open,
                   count(*) filter (where active and status <> 'DONE' and due_date < :today) as overdue
            from visible_tasks
            """, params, (rs, i) -> {
            var counts = new EnumMap<TaskStatus, Long>(TaskStatus.class);
            for (TaskStatus status : TaskStatus.values()) counts.put(status, rs.getLong(status.name()));
            long total = rs.getLong("total_tasks");
            long done = rs.getLong("done");
            return new DashboardResponse(workspaceId, rs.getLong("workspaces"), rs.getLong("active_workspaces"),
                    rs.getLong("projects"), rs.getLong("active_projects"), total, done,
                    ProjectProgressResponse.of(workspaceId, total, done).progressPercent(),
                    rs.getLong("my_open"), rs.getLong("overdue"), counts);
        });
    }
}
