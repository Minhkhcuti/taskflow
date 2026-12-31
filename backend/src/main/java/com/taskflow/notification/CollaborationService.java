package com.taskflow.notification;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.async.DeferredResult;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Authenticated bounded long-poll. No task contents or cross-workspace IDs are
 * pushed. Clients re-fetch through the existing permission-checked REST APIs.
 */
@Service
public class CollaborationService {
    private final JdbcTemplate db;
    private final Map<UUID, Waiter> pending = new ConcurrentHashMap<>();
    private static final int MAX_PENDING = 250, MAX_PER_USER = 5;
    private static final long WAIT_MS = 18_000;
    public record Revision(String dataRevision, String inboxRevision) {}
    private record Identity(long userId, UUID sessionId, Instant expiresAt) {}
    private record Waiter(Identity identity, Revision since, DeferredResult<ResponseEntity<Revision>> result) {}

    public CollaborationService(JdbcTemplate db) { this.db = db; }

    // Hash only the actor's visible scope. Includes additions/removals of membership,
    // even when the removed project itself no longer appears in the resulting hash.
    private static final String SNAPSHOT = """
        WITH principal AS (SELECT CAST(? AS bigint) uid),
        scopes AS (
          SELECT wm.workspace_id,wm.role FROM workspace_members wm, principal a WHERE wm.user_id=a.uid
        ),
        project_scope AS (
          SELECT p.id FROM projects p JOIN scopes s ON s.workspace_id=p.workspace_id
          WHERE s.role IN ('ADMIN','OWNER') OR EXISTS (
            SELECT 1 FROM project_members pm, principal a WHERE pm.project_id=p.id AND pm.user_id=a.uid)
        ),
        data_tokens AS (
          SELECT 'w:' || s.workspace_id || ':' || s.role || ':' || COALESCE(v.revision,0) t
          FROM scopes s LEFT JOIN collaboration_workspace_versions v ON v.workspace_id=s.workspace_id
          UNION ALL
          SELECT 'p:' || p.id || ':' || COALESCE(v.revision,0)
          FROM project_scope p LEFT JOIN collaboration_project_versions v ON v.project_id=p.id
          UNION ALL
          SELECT 'i:' || i.id || ':' || CASE WHEN i.status='PENDING' AND i.expires_at<=now()
             THEN 'EXPIRED' ELSE i.status END
          FROM workspace_invitations i, principal a
          WHERE i.recipient_id=a.uid OR EXISTS (SELECT 1 FROM scopes s
            WHERE s.workspace_id=i.workspace_id AND s.role IN ('OWNER','ADMIN'))
        )
        SELECT md5(COALESCE((SELECT string_agg(t,',' ORDER BY t) FROM data_tokens),'')) AS data_revision,
          md5((SELECT count(*) || ':' || count(read_at) || ':' || COALESCE(max(id),0)
               FROM notifications n WHERE n.recipient_id=a.uid)) AS inbox_revision
        FROM principal a JOIN users u ON u.id=a.uid
        WHERE u.enabled AND EXISTS (
          SELECT 1 FROM auth_sessions s WHERE s.id=? AND s.user_id=a.uid
             AND s.revoked_at IS NULL AND s.expires_at>now())
        """;

    private Revision snapshot(Identity person) {
        if (!person.expiresAt().isAfter(Instant.now())) return null;
        return db.query(SNAPSHOT, (rs, row) -> new Revision(rs.getString(1),rs.getString(2)),
                person.userId(), person.sessionId()).stream().findFirst().orElse(null);
    }

    public DeferredResult<ResponseEntity<Revision>> watch(Jwt jwt, String data, String inbox) {
        if (!valid(data) || !valid(inbox))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid collaboration revision");
        var person = new Identity(Long.parseLong(jwt.getSubject()),
                UUID.fromString(jwt.getClaimAsString("sid")), jwt.getExpiresAt());
        var result = new DeferredResult<ResponseEntity<Revision>>(WAIT_MS);
        var since = new Revision(data,inbox);
        var current = snapshot(person);
        if (current == null) { result.setResult(unauthorized()); return result; }
        if (!current.equals(since)) { result.setResult(ok(current)); return result; }
        UUID key = UUID.randomUUID();
        synchronized (pending) {
            if (pending.size() >= MAX_PENDING ||
                    pending.values().stream().filter(w -> w.identity().userId()==person.userId()).count() >= MAX_PER_USER)
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many collaboration connections");
            pending.put(key,new Waiter(person,since,result));
        }
        result.onTimeout(() -> {
            pending.remove(key);
            // On the next request authentication and both revision scopes are checked again.
            result.setResult(ok(since));
        });
        result.onError(error -> pending.remove(key));
        result.onCompletion(() -> pending.remove(key));
        return result;
    }

    @Scheduled(fixedDelay = 1500)
    public void check() {
        // Deduplicate identical session checks across tabs. Never block an HTTP worker.
        Map<Identity, Optional<Revision>> snapshots = new HashMap<>();
        for (var entry : pending.entrySet()) {
            var waiter = entry.getValue();
            if (waiter.result().isSetOrExpired()) { pending.remove(entry.getKey(),waiter); continue; }
            try {
                var current = snapshots.computeIfAbsent(waiter.identity(), id -> Optional.ofNullable(snapshot(id)));
                if (current.isEmpty()) finish(entry, unauthorized());
                else if (!current.get().equals(waiter.since())) finish(entry, ok(current.get()));
            } catch (RuntimeException error) {
                // Client backs off and retries; no stale authorization on DB failure.
                finish(entry, ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build());
            }
        }
    }

    private void finish(Map.Entry<UUID, Waiter> entry, ResponseEntity<Revision> response) {
        if (pending.remove(entry.getKey(),entry.getValue())) entry.getValue().result().setResult(response);
    }

    private static boolean valid(String s) { return s.isEmpty() || s.matches("[a-f0-9]{32}"); }
    private static ResponseEntity<Revision> ok(Revision r) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(r);
    }
    private static ResponseEntity<Revision> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).cacheControl(CacheControl.noStore()).build();
    }
}
