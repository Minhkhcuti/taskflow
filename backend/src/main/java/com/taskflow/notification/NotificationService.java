package com.taskflow.notification;

import com.taskflow.task.entity.Task;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

@Service
public class NotificationService {
    private final JdbcTemplate db;
    public NotificationService(JdbcTemplate db) { this.db = db; }

    public record Item(long id, String kind, Long actorId, String actorName,
                       long workspaceId, String workspaceName, Long projectId, String projectName,
                       Long taskId, String taskTitle, String detail, Instant createdAt, Instant readAt) {}
    public record Inbox(List<Item> items, long unreadCount, Long nextBeforeId) {}

    // Every read rechecks current access. A former member cannot see old task titles.
    private static final String VISIBLE = """
        WITH visible AS (
          SELECT n.* FROM notifications n
          WHERE n.recipient_id = ?
            AND (
              n.kind = 'WORKSPACE_INVITED'
              OR EXISTS (SELECT 1 FROM workspace_members wm WHERE wm.workspace_id = n.workspace_id
                  AND wm.user_id = n.recipient_id
                  AND (n.project_id IS NULL OR wm.role IN ('OWNER','ADMIN')
                       OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = n.project_id AND pm.user_id = n.recipient_id)))
            )
            AND (n.task_id IS NULL OR EXISTS (SELECT 1 FROM tasks t WHERE t.id=n.task_id AND t.deleted_at IS NULL))
            AND (n.kind NOT IN ('TASK_DUE_SOON','TASK_OVERDUE') OR EXISTS (
                SELECT 1 FROM tasks t JOIN projects p ON p.id=t.project_id JOIN workspaces w ON w.id=p.workspace_id
                WHERE t.id=n.task_id AND t.assignee_id=n.recipient_id AND t.due_date::text=n.detail
                  AND t.status<>'DONE' AND p.status='ACTIVE' AND w.status='ACTIVE'
            ))
        )
        """;

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Inbox list(long uid, Long before, boolean unread, int size) {
        if (size < 1 || size > 50 || (before != null && before <= 0))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid notification page");
        long total = db.queryForObject(VISIBLE + "SELECT count(*) FROM visible WHERE read_at IS NULL", Long.class, uid);
        var items = db.query(VISIBLE + """
            SELECT n.id,n.kind,n.actor_id,a.full_name AS actor_name,n.workspace_id,w.name AS workspace_name,
              n.project_id,p.name AS project_name,n.task_id,t.title AS task_title,n.detail,n.created_at,n.read_at
            FROM visible n JOIN workspaces w ON w.id=n.workspace_id
            LEFT JOIN users a ON a.id=n.actor_id LEFT JOIN projects p ON p.id=n.project_id
            LEFT JOIN tasks t ON t.id=n.task_id
            WHERE (? = false OR n.read_at IS NULL) AND (n.id < ?)
            ORDER BY n.id DESC LIMIT ?
            """, (rs, row) -> new Item(rs.getLong("id"), rs.getString("kind"),
                rs.getObject("actor_id", Long.class), rs.getString("actor_name"),
                rs.getLong("workspace_id"), rs.getString("workspace_name"),
                rs.getObject("project_id", Long.class), rs.getString("project_name"),
                rs.getObject("task_id", Long.class), rs.getString("task_title"), rs.getString("detail"),
                rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("read_at") == null ? null : rs.getTimestamp("read_at").toInstant()),
            uid, unread, before == null ? Long.MAX_VALUE : before, size + 1);
        boolean more = items.size() > size;
        var page = more ? List.copyOf(items.subList(0, size)) : List.copyOf(items);
        return new Inbox(page, total, more ? page.getLast().id() : null);
    }

    @Transactional
    public void mark(long uid, long id) {
        int changed = db.update(VISIBLE + """
            UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE id=? AND id IN (SELECT id FROM visible)
            """, uid, id);
        if (changed == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found");
    }

    @Transactional
    public void markAll(long uid) {
        db.update(VISIBLE + """
            UPDATE notifications SET read_at=now() WHERE read_at IS NULL AND id IN (SELECT id FROM visible)
            """, uid);
    }

    // Called inside the original authorized business transaction, after entity flush.
    public void send(Long recipient, Long actor, long wid, Long pid, Long tid, String kind, String detail) {
        if (recipient == null || Objects.equals(recipient, actor)) return;
        db.update("""
            INSERT INTO notifications(recipient_id,actor_id,workspace_id,project_id,task_id,kind,detail)
            SELECT id,?,?,?,?,?,? FROM users WHERE id=? AND enabled
            """, actor, wid, pid, tid, kind, detail, recipient);
    }

    public void assignment(Task task, long wid, Long previous, Long actor) {
        if (Objects.equals(previous, task.getAssigneeId())) return;
        send(previous, actor, wid, task.getProjectId(), task.getId(), "TASK_UNASSIGNED", null);
        send(task.getAssigneeId(), actor, wid, task.getProjectId(), task.getId(), "TASK_ASSIGNED", null);
    }

    // Notify creator and current assignee once each, except the actor.
    public void taskActivity(Task task, long wid, Long actor, String kind, String detail) {
        Stream.of(task.getCreatorId(), task.getAssigneeId()).filter(Objects::nonNull).distinct()
              .forEach(uid -> send(uid, actor, wid, task.getProjectId(), task.getId(), kind, detail));
    }

    // Idempotent per recipient + task + due date + kind, safe on multiple app instances.
    // Date semantics: UTC calendar date, explicitly documented.
    @Transactional
    public int reminders() {
        return db.update("""
            INSERT INTO notifications(recipient_id,workspace_id,project_id,task_id,kind,detail,dedupe_key)
            SELECT t.assignee_id,p.workspace_id,t.project_id,t.id,
              CASE WHEN t.due_date < (now() AT TIME ZONE 'UTC')::date THEN 'TASK_OVERDUE' ELSE 'TASK_DUE_SOON' END,
              t.due_date::text,
              'due:' || t.id || ':' || t.due_date || ':' ||
                CASE WHEN t.due_date < (now() AT TIME ZONE 'UTC')::date THEN 'overdue' ELSE 'soon' END
            FROM tasks t JOIN projects p ON p.id=t.project_id JOIN workspaces w ON w.id=p.workspace_id
            JOIN users u ON u.id=t.assignee_id
            WHERE u.enabled AND t.deleted_at IS NULL AND t.status <> 'DONE' AND p.status='ACTIVE' AND w.status='ACTIVE'
              AND t.due_date BETWEEN (now() AT TIME ZONE 'UTC')::date - 30 AND (now() AT TIME ZONE 'UTC')::date + 1
            ON CONFLICT(recipient_id,dedupe_key) DO NOTHING
            """);
    }
}
