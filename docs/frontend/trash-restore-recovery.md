# Trash & task recovery

This feature is project-scoped and reuses existing project access checks. Workspace
OWNER/ADMIN may list deleted tasks; archived projects/workspaces are read-only.
Ordinary members and outsiders cannot access the trash.

- Delete a task via its existing delete action; it disappears from active views.
- Open project → Thùng rác. Search (Vietnamese accent-insensitive), filter expired
  items, paginate, or restore. Dates display in Vietnam time (UTC+7).
- Restore within 30 days; the original ID, status, remaining content, attachments,
  comments, labels, subtasks, estimates, custom values and completed time entries
  are retained. Position is appended to the original column; disabled assignee
  is cleared. Dependencies and milestone links were removed by existing V13 rules
  and must be re-created manually. Existing pending automation is cancelled;
  restoring is not treated as a new task.
- Existing pre-V17 soft-deleted tasks receive a fresh 30-day recovery window.
  Files or relationships already deleted by earlier versions cannot be recovered.
- Expired tasks remain stored until a workspace administrator explicitly confirms
  permanent deletion; no automatic purge. Deletion requires a current version.
- Permanent deletion removes recoverable content and attached bytes while retaining
  a minimal task record, audit trail, automation/recurrence history and completed
  time entries for referential integrity. Historical records may retain original
  names and metadata; this is not a privacy-erasure or disaster-recovery system.
- Attachments in the trash continue counting toward workspace storage quota.
- Stop active timers before deletion. No new timer can start on a deleted task.

## Migration and tests

Flyway V17 follows V16. Back up PostgreSQL before applying migrations; do not edit
existing migrations. Restart backend, then run frontend build. DEV-only API test:
`python backend/scripts/test-trash.py` (local verification mail test setup).
Frontend mocked integration test: `npx playwright test tests/trash.spec.mjs`
from frontend while Vite is serving port 5173.
