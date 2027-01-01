package com.taskflow.search;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Service
public class SearchService {
    private static final Set<String> TYPES = Set.of("ALL", "WORKSPACE", "PROJECT", "TASK", "FILE", "COMMENT");
    private static final Set<String> STATUSES = Set.of("", "BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "DONE");
    private static final Set<String> PRIORITIES = Set.of("", "LOW", "MEDIUM", "HIGH", "URGENT");
    private final JdbcTemplate db;
    public SearchService(JdbcTemplate db) { this.db = db; }

    public record Filter(String q, String type, Long workspaceId, String status, String priority,
                         boolean mine, int page, int size) {
        public Filter {
            q = q.strip();
            if (q.length() < 2 || q.length() > 120 || !TYPES.contains(type)
                    || !STATUSES.contains(status) || !PRIORITIES.contains(priority)
                    || (workspaceId != null && workspaceId <= 0) || page < 0 || page > 50
                    || size < 1 || size > 30
                    || ((!status.isEmpty() || !priority.isEmpty() || mine) && !type.equals("TASK")))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid search filters");
        }
    }
    public record Hit(String type, long id, long workspaceId, Long projectId, Long taskId,
                      String title, String excerpt, String workspaceName, String projectName,
                      String status, String priority) {}
    public record Page(List<Hit> items, int page, boolean hasMore) {}

    @Transactional(readOnly = true, timeout = 8)
    public Page search(long actor, Filter f) {
        // A single SQL snapshot: membership and results cannot diverge across queries.
        // Global ADMIN is deliberately NOT an authorization bypass.
        var args = new ArrayList<Object>();
        args.add(actor);
        args.add(f.workspaceId());
        args.add(f.workspaceId());
        args.add(actor);
        StringBuilder sql = new StringBuilder("""
            WITH visible_workspaces AS MATERIALIZED (
              SELECT w.*, wm.role
              FROM workspace_members wm JOIN workspaces w ON w.id = wm.workspace_id
              JOIN users u ON u.id = wm.user_id AND u.enabled
              WHERE wm.user_id = ? AND (CAST(? AS bigint) IS NULL OR w.id = CAST(? AS bigint))
            ), visible_projects AS MATERIALIZED (
              SELECT p.*, w.name AS workspace_name FROM projects p
              JOIN visible_workspaces w ON w.id = p.workspace_id
              WHERE w.role IN ('OWNER','ADMIN') OR EXISTS
                (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = ?)
            ), visible_tasks AS (
              SELECT t.*, p.workspace_id, p.workspace_name, p.name AS project_name
              FROM tasks t JOIN visible_projects p ON p.id = t.project_id
              WHERE t.deleted_at IS NULL
            ), candidates AS (
            """);
        List<String> parts = new ArrayList<>();
        if (includes(f, "WORKSPACE")) parts.add("""
            SELECT 'WORKSPACE' AS kind, id, id AS workspace_id, NULL::bigint AS project_id,
              NULL::bigint AS task_id, name AS title, description AS body, name AS workspace_name,
              NULL::text AS project_name, status, NULL::text AS priority, updated_at AS changed
            FROM visible_workspaces
            """);
        if (includes(f, "PROJECT")) parts.add("""
            SELECT 'PROJECT', id, workspace_id, id, NULL::bigint, name, description,
              workspace_name, name, status, NULL::text, updated_at FROM visible_projects
            """);
        if (includes(f, "TASK")) {
            String task = """
                SELECT 'TASK', t.id, t.workspace_id, t.project_id, t.id, t.title,
                  concat_ws(' ', t.description,
                    (SELECT string_agg(l.name, ' ' ORDER BY l.id) FROM task_label_links x JOIN project_labels l ON l.id=x.label_id WHERE x.task_id=t.id),
                    (SELECT string_agg(s.title, ' ' ORDER BY s.id) FROM task_subtasks s WHERE s.task_id=t.id)),
                  t.workspace_name, t.project_name, t.status, t.priority, t.updated_at FROM visible_tasks t WHERE true
                """;
            if (!f.status().isEmpty()) { task += " AND status = ?"; args.add(f.status()); }
            if (!f.priority().isEmpty()) { task += " AND priority = ?"; args.add(f.priority()); }
            if (f.mine()) { task += " AND assignee_id = ?"; args.add(actor); }
            parts.add(task);
        }
        if (includes(f, "FILE")) parts.add("""
            SELECT 'FILE', a.id, t.workspace_id, t.project_id, t.id, a.filename, NULL::text,
              t.workspace_name, t.project_name, t.status, t.priority, a.created_at
            FROM task_attachments a JOIN visible_tasks t ON t.id = a.task_id
            """);
        if (includes(f, "COMMENT")) parts.add("""
            SELECT 'COMMENT', c.id, t.workspace_id, t.project_id, t.id, t.title, c.content,
              t.workspace_name, t.project_name, t.status, t.priority, c.updated_at
            FROM comments c JOIN visible_tasks t ON t.id = c.task_id
            WHERE c.deleted_at IS NULL
            """);
        // Alias columns even for a single-type search.
        sql.append(String.join(" UNION ALL ", parts)).append("""
            ), lookup(kind,id,workspace_id,project_id,task_id,title,body,workspace_name,project_name,status,priority,changed) AS (
              SELECT * FROM candidates
            ), needle AS (SELECT tf_search_normalize(?) AS q),
            normalized AS (
              SELECT l.*, tf_search_normalize(title) AS label,
                tf_search_normalize(concat_ws(' ', title, body)) AS document
              FROM lookup l
            ), matches AS (
              SELECT n.*, CASE WHEN label = q THEN 0 WHEN strpos(label,q)=1 THEN 1
                 WHEN strpos(label,q)>0 THEN 2 WHEN strpos(document,q)>0 THEN 3 ELSE 4 END AS rank
              FROM normalized n CROSS JOIN needle
              WHERE char_length(q)>=2 AND NOT EXISTS (
                SELECT 1 FROM unnest(string_to_array(q,' ')) AS token(word)
                WHERE strpos(document,word)=0
              )
            )
            SELECT kind,id,workspace_id,project_id,task_id,title,left(body,220),workspace_name,project_name,status,priority
            FROM matches
            ORDER BY rank, changed DESC, kind, id DESC
            LIMIT ? OFFSET ?
            """);
        args.add(f.q());
        args.add(f.size() + 1);
        args.add(f.page() * f.size());
        var rows = db.query(sql.toString(), (rs, row) -> new Hit(
                rs.getString(1), rs.getLong(2), rs.getLong(3),
                rs.getObject(4, Long.class), rs.getObject(5, Long.class),
                rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9),
                rs.getString(10), rs.getString(11)), args.toArray());
        boolean more = rows.size() > f.size() && f.page() < 50;
        return new Page(List.copyOf(rows.subList(0, Math.min(rows.size(), f.size()))), f.page(), more);
    }

    private static boolean includes(Filter f, String kind) {
        return f.type().equals("ALL") || f.type().equals(kind);
    }
}
