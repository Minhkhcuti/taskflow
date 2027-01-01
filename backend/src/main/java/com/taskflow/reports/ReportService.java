package com.taskflow.reports;

import com.taskflow.workspace.service.WorkspaceAccess;
import com.taskflow.workspace.entity.WorkspaceRole;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
public class ReportService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final NamedParameterJdbcTemplate db;
    private final WorkspaceAccess access;
    public ReportService(NamedParameterJdbcTemplate db, WorkspaceAccess access) {
        this.db = db;
        this.access = access;
    }

    public record Project(long id, String name, String status, boolean active) {}
    public record Member(long id, String name) {}
    public record Bucket(long projectId, long memberId, long backlog, long todo, long inProgress,
            long inReview, long done, long low, long medium, long high, long urgent,
            long overdue, long onTime, long lateDone, long unknownCompletion,
            long subtaskTotal, long subtaskDone) {}
    public record Day(long projectId, long memberId, LocalDate date, long created, long completed) {}
    public record Report(LocalDate today, LocalDate from, LocalDate to, Instant generatedAt,
            List<Project> projects, List<Member> members, List<Bucket> buckets, List<Day> days) {}

    // Same workspace/project visibility as DashboardService. Reuse for every aggregation.
    private static final String SCOPE = """
        WITH visible_projects AS (
            SELECT p.id,p.name,p.status,(p.status='ACTIVE' AND w.status='ACTIVE') AS active
            FROM projects p JOIN workspaces w ON w.id=p.workspace_id
            WHERE p.workspace_id=:workspace AND (:admin OR EXISTS (
                SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.user_id=:actor
            ))
        ), visible_tasks AS (
            SELECT t.*,p.active FROM tasks t JOIN visible_projects p ON p.id=t.project_id
            WHERE t.deleted_at IS NULL
        )
        """;

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Report get(long workspace,long actor,LocalDate from,LocalDate to) {
        var membership=access.forRead(workspace,actor);
        LocalDate today=LocalDate.now(ZONE);
        to=to==null?today:to;
        from=from==null?to.minusDays(29):from;
        if(from.getYear()<1||to.getYear()>9999||from.isAfter(to)||to.isAfter(today)
                ||ChronoUnit.DAYS.between(from,to)>89)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Report dates must span 1 to 90 days and end no later than today");
        var params=new MapSqlParameterSource()
            .addValue("workspace",workspace).addValue("actor",actor)
            .addValue("admin",membership.getRole()!=WorkspaceRole.MEMBER)
            .addValue("today",today)
            .addValue("start",from.atStartOfDay(ZONE).toOffsetDateTime())
            .addValue("end",to.plusDays(1).atStartOfDay(ZONE).toOffsetDateTime());
        var projects=db.query(SCOPE+"SELECT id,name,status,active FROM visible_projects ORDER BY name,id",params,
            (rs,i)->new Project(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getBoolean(4)));
        var members=db.query(SCOPE+"""
            SELECT DISTINCT u.id,u.full_name FROM project_members pm
            JOIN visible_projects p ON p.id=pm.project_id JOIN users u ON u.id=pm.user_id
            ORDER BY u.full_name,u.id
            """,params,(rs,i)->new Member(rs.getLong(1),rs.getString(2)));
        var buckets=db.query(SCOPE+"""
            SELECT t.project_id,coalesce(t.assignee_id,0),
                count(*) FILTER (WHERE t.status='BACKLOG'),
                count(*) FILTER (WHERE t.status='TODO'),
                count(*) FILTER (WHERE t.status='IN_PROGRESS'),
                count(*) FILTER (WHERE t.status='IN_REVIEW'),
                count(*) FILTER (WHERE t.status='DONE'),
                count(*) FILTER (WHERE t.priority='LOW'),
                count(*) FILTER (WHERE t.priority='MEDIUM'),
                count(*) FILTER (WHERE t.priority='HIGH'),
                count(*) FILTER (WHERE t.priority='URGENT'),
                count(*) FILTER (WHERE t.active AND t.status<>'DONE' AND t.due_date<:today),
                count(*) FILTER (WHERE t.status='DONE' AND t.due_date IS NOT NULL
                    AND (c.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date<=t.due_date),
                count(*) FILTER (WHERE t.status='DONE' AND t.due_date IS NOT NULL
                    AND (c.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date>t.due_date),
                count(*) FILTER (WHERE t.status='DONE' AND (t.due_date IS NULL OR c.completed_at IS NULL)),
                coalesce(sum(s.total),0),coalesce(sum(s.done),0)
            FROM visible_tasks t
            LEFT JOIN LATERAL (
                SELECT e.created_at AS completed_at FROM activity_events e
                WHERE e.task_id=t.id AND e.project_id=t.project_id AND e.workspace_id=:workspace
                  AND e.category='TASK' AND e.action='UPDATED' AND e.field='STATUS'
                  AND e.new_value='DONE' AND t.status='DONE' AND t.due_date IS NOT NULL
                ORDER BY e.created_at DESC,e.id DESC LIMIT 1
            ) c ON true
            LEFT JOIN LATERAL (
                SELECT count(*) total,count(*) FILTER (WHERE done) done
                FROM task_subtasks s WHERE s.task_id=t.id
            ) s ON true
            GROUP BY t.project_id,t.assignee_id ORDER BY t.project_id,t.assignee_id
            """,params,(rs,i)->new Bucket(rs.getLong(1),rs.getLong(2),rs.getLong(3),rs.getLong(4),
            rs.getLong(5),rs.getLong(6),rs.getLong(7),rs.getLong(8),rs.getLong(9),rs.getLong(10),
            rs.getLong(11),rs.getLong(12),rs.getLong(13),rs.getLong(14),rs.getLong(15),
            rs.getLong(16),rs.getLong(17)));
        // Historical trend: actual task creation and recorded transitions to DONE.
        // Attribution uses CURRENT assignee; reopening and completing again is another event.
        var days=db.query(SCOPE+"""
            , points AS (
                SELECT t.project_id,coalesce(t.assignee_id,0) member_id,
                    (t.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS report_day,1 created,0 completed
                FROM visible_tasks t WHERE t.created_at>=:start AND t.created_at<:end
                UNION ALL
                SELECT t.project_id,coalesce(t.assignee_id,0),
                    (e.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,0,1
                FROM activity_events e JOIN visible_tasks t ON t.id=e.task_id AND t.project_id=e.project_id
                WHERE e.workspace_id=:workspace AND e.category='TASK' AND e.action='UPDATED'
                    AND e.field='STATUS' AND e.new_value='DONE'
                    AND e.created_at>=:start AND e.created_at<:end
            )
            SELECT project_id,member_id,report_day,sum(created),sum(completed)
            FROM points GROUP BY project_id,member_id,report_day ORDER BY report_day,project_id,member_id
            """,params,(rs,i)->new Day(rs.getLong(1),rs.getLong(2),rs.getObject(3,LocalDate.class),rs.getLong(4),rs.getLong(5)));
        return new Report(today,from,to,Instant.now(),projects,members,buckets,days);
    }
}
