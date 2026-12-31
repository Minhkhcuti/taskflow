package com.taskflow.admin;

import java.util.List;
import java.util.Map;
import java.time.Instant;
import com.taskflow.auth.repository.AuthSessionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdminService {
    private final NamedParameterJdbcTemplate jdbc;
    private final JdbcClient client;
    private final AuthSessionRepository sessions;

    public AdminService(NamedParameterJdbcTemplate jdbc, AuthSessionRepository sessions) {
        this.jdbc = jdbc;
        this.client = JdbcClient.create(jdbc.getJdbcTemplate());
        this.sessions = sessions;
    }

    public record Page(List<Map<String, Object>> items, int page, int size, long totalElements, long totalPages) {}

    private void checkAdmin(long actor) {
        boolean allowed = client.sql("select exists(select 1 from users where id=:id and enabled and system_role='ADMIN')")
                .param("id", actor).query(Boolean.class).single();
        if (!allowed) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "System administrator required");
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Map<String, Object> overview(long actor) {
        checkAdmin(actor);
        return jdbc.queryForMap("""
            select (select count(*) from users) as "users",
                   (select count(*) from users where enabled) as "enabledUsers",
                   (select count(*) from users where enabled and system_role='ADMIN') as "admins",
                   (select count(*) from users where created_at >= now() - interval '7 days') as "newUsers",
                   (select count(*) from workspaces) as "workspaces",
                   (select count(*) from workspaces where status='ACTIVE') as "activeWorkspaces",
                   (select count(*) from projects) as "projects",
                   (select count(*) from tasks where deleted_at is null) as "tasks",
                   (select count(*) from tasks where deleted_at is null and status='DONE') as "completedTasks",
                   (select count(*) from auth_sessions where revoked_at is null and expires_at > now()) as "activeSessions"
            """, Map.of());
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Page list(long actor, String kind, String q, String filter, int page, int size) {
        checkAdmin(actor);
        if (page < 0 || page > 1000000 || size < 1 || size > 100 || q.length() > 254)
            throw bad("Invalid pagination or search");
        String from, fields, where, order;
        switch (kind) {
            case "users" -> {
                from = "users u";
                fields = """
                    u.id, u.email, u.full_name as "fullName", u.system_role as "systemRole", u.enabled,
                    u.created_at as "createdAt",
                    (select count(*) from workspace_members m where m.user_id=u.id) as "memberships",
                    (select count(*) from auth_sessions s where s.user_id=u.id and s.revoked_at is null and s.expires_at>now()) as "sessions"
                    """;
                where = " where (strpos(lower(u.full_name), lower(:q))>0 or strpos(u.email, lower(:q))>0 or :q='')";
                where += switch (filter) {
                    case "" -> "";
                    case "ACTIVE" -> " and u.enabled";
                    case "LOCKED" -> " and not u.enabled";
                    case "ADMIN" -> " and u.system_role='ADMIN'";
                    case "USER" -> " and u.system_role='USER'";
                    default -> throw bad("Invalid user filter");
                };
                order = "u.id desc";
            }
            case "workspaces" -> {
                from = "workspaces w join users u on u.id=w.created_by";
                fields = """
                    w.id, w.name, w.status, w.created_at as "createdAt", u.full_name as "createdBy",
                    (select count(*) from workspace_members m where m.workspace_id=w.id) as "members",
                    (select count(*) from projects p where p.workspace_id=w.id) as "projects"
                    """;
                where = " where (strpos(lower(w.name),lower(:q))>0 or :q='')" + lifecycle(filter,"w");
                order = "w.id desc";
            }
            case "projects" -> {
                from = "projects p join workspaces w on w.id=p.workspace_id";
                fields = """
                    p.id, p.name, p.status, p.created_at as "createdAt", w.name as "workspaceName",
                    (select count(*) from tasks t where t.project_id=p.id and t.deleted_at is null) as "tasks",
                    (select count(*) from tasks t where t.project_id=p.id and t.deleted_at is null and t.status='DONE') as "completedTasks"
                    """;
                where = " where (strpos(lower(p.name),lower(:q))>0 or strpos(lower(w.name),lower(:q))>0 or :q='')" + lifecycle(filter,"p");
                order = "p.id desc";
            }
            case "audit" -> {
                from = "admin_audit_logs a left join users actor on actor.id=a.actor_id join users target on target.id=a.target_user_id";
                fields = """
                    a.id, a.created_at as "createdAt", coalesce(actor.email,'DB bootstrap') as actor,
                    target.email as target, a.action, a.previous_value as "previousValue",
                    a.new_value as "newValue", a.reason
                    """;
                where = " where (strpos(lower(target.email),lower(:q))>0 or strpos(lower(coalesce(actor.email,'')),lower(:q))>0 or :q='')";
                if (!filter.isEmpty()) throw bad("Invalid audit filter");
                order = "a.created_at desc,a.id desc";
            }
            default -> throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        var params = Map.of("q", q.strip(), "size", size, "offset", (long) page * size);
        long total = jdbc.queryForObject("select count(*) from " + from + where, params, Long.class);
        var items = jdbc.queryForList("select " + fields + " from " + from + where + " order by " + order
                + " limit :size offset :offset", params);
        return new Page(items, page, size, total, (total + size - 1) / size);
    }

    private static String lifecycle(String filter,String alias) {
        return switch (filter) {
            case "" -> "";
            case "ACTIVE" -> " and " + alias + ".status='ACTIVE'";
            case "ARCHIVED" -> " and " + alias + ".status='ARCHIVED'";
            default -> throw bad("Invalid status");
        };
    }

    @Transactional
    public void change(long actor, long target, String action, String reason) {
        if (reason == null || reason.isBlank() || reason.length()>500) throw bad("Reason required (1–500 characters)");
        if (actor == target) throw bad("Cannot change your own administration account");
        // Serialize administration writes, including role changes; re-check actor AFTER locking.
        jdbc.query("select pg_advisory_xact_lock(771202601)", Map.of(), rs -> { });
        checkAdmin(actor);
        var rows = jdbc.queryForList("select system_role, enabled from users where id=:id for update",Map.of("id",target));
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var row = rows.get(0);
        String oldRole = (String) row.get("system_role");
        boolean enabled = (Boolean) row.get("enabled");
        String oldValue, newValue, auditAction;
        switch(action) {
            case "PROMOTE", "DEMOTE" -> {
                oldValue = oldRole; newValue = action.equals("PROMOTE") ? "ADMIN" : "USER";
                if (oldValue.equals(newValue)) throw bad("Role already set");
                if (!enabled && action.equals("PROMOTE")) throw bad("Unlock user first");
                jdbc.update("update users set system_role=:value, updated_at=now() where id=:id",Map.of("value",newValue,"id",target));
                auditAction="CHANGE_ROLE";
                sessions.revokeAllForUser(target, Instant.now());
            }
            case "LOCK", "UNLOCK" -> {
                boolean enable=action.equals("UNLOCK");
                if (enabled==enable) throw bad("Account status already set");
                oldValue=enabled?"ACTIVE":"LOCKED";newValue=enable?"ACTIVE":"LOCKED";
                jdbc.update("update users set enabled=:value, updated_at=now() where id=:id",Map.of("value",enable,"id",target));
                auditAction=enable?"UNLOCK_USER":"LOCK_USER";
                sessions.revokeAllForUser(target, Instant.now());
            }
            case "REVOKE" -> {
                int n=sessions.revokeAllForUser(target, Instant.now());
                oldValue=Integer.toString(n);newValue="0";auditAction="REVOKE_SESSIONS";
            }
            default -> throw bad("Unknown administrative action");
        }
        jdbc.update("""
            insert into admin_audit_logs(actor_id,target_user_id,action,previous_value,new_value,reason)
            values (:actor,:target,:action,:old,:next,:reason)
            """, Map.of("actor",actor,"target",target,"action",auditAction,"old",oldValue,"next",newValue,"reason",reason.strip()));
    }

    @Transactional(readOnly = true)
    public Map<String,Object> health(long actor) {
        checkAdmin(actor);
        return Map.of("backend","UP","database","UP","schemaVersion",
                client.sql("select version from flyway_schema_history where success and version is not null order by installed_rank desc limit 1")
                      .query(String.class).single());
    }

    private static ResponseStatusException bad(String reason) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,reason);
    }
}
