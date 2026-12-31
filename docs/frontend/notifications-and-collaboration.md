# Notification Center & collaboration

## Scope

Personal persistent inbox: unread count, all/unread filter, cursor pagination,
mark one/all read, direct task/project link, workspace invitation link.
Events: assignment/unassignment, status change (including board drag/drop),
new comment (creator and current assignee), project membership, new workspace
invitation/acceptance, deadline reminder (tomorrow/today or overdue within 30 days).
The actor does not receive their own event. Deadline reminders run every 5 minutes
using UTC calendar dates. They are idempotent per recipient/task/date/kind and
are hidden when the task becomes done, is reassigned or its due date changes.

## Backend

V6 adds notifications and transactional scope revision tables/triggers; V1–V5
are not touched. The startup Flyway migration creates the tables automatically.
Back up existing development data before startup. No old tasks are backfilled
except eligible deadline reminders. Notification work occurs in the originating
business transaction, so rolled-back mutations do not create notices.
Notifications are visible only to the authenticated recipient with current
project/workspace access (personal workspace invitation history is the exception).
Task titles are resolved on read; inaccessible/deleted tasks are not shown.

Endpoints (all require ordinary access JWT; no new permissions):
- GET /api/v1/notifications?size=20&unread=false&beforeId=...
- PUT /api/v1/notifications/{id}/read
- PUT /api/v1/notifications/read-all
- GET /api/v1/collaboration/watch?data=...&inbox=...

Collaboration uses authenticated bounded HTTP long-poll, not WebSocket.
The first call returns opaque scoped revisions. Later calls hold the request
for up to 18 seconds; a scheduled check (about every 1.5 seconds, subject to
load) responds early on change. Session/enablement is checked during the wait.
Scope revisions live in PostgreSQL, so restart does not lose state.
A cap of 5 waiting requests per user / 250 per process protects resources.
No bearer token in query strings; no cross-user payloads or broadcasts.
When a revision changes, React Query fetches the relevant authenticated REST
resources. Tab visibility aborts the client request; reconnect with backoff.
Remote board changes cannot overwrite a local drag snapshot; the original
backend version and revision checks reject concurrent conflicting writes.

Limitations: long-poll checks scale with connected identities; for many concurrent
users consider PostgreSQL LISTEN/NOTIFY or Redis-backed WebSockets/SSE with proper
session lifecycle controls. No presence, live typing or CRDT editing in this sprint.
No mobile push or email notification messages. Existing authentication OTP
delivery is unchanged. Notification retention policy is not implemented.

## Verify

Start the backend with the usual local script, confirm Flyway schema version 6.
Start frontend; visit a project as two different accounts, assign a task from
the owner to the member, and observe the bell and board change without reload.
Check unread filter, mark all, read item -> task, comments and status update.
Remove the member and verify old project notifications no longer appear and
direct access is blocked. Try two simultaneous edits and verify version conflict.

For development-only integration tests with Mailpit, run
`python backend/scripts/test-notifications.py`. Creates test accounts and data.
Optional fast reminder test: set TEST_FAST_REMINDERS=1 and start backend with
`--taskflow.notifications.reminder-interval-ms=1500` (development only).
Frontend mock integration: with Vite running,
`cd frontend && npx playwright test tests/notifications.spec.mjs`.
Mock tests do not write to PostgreSQL.
