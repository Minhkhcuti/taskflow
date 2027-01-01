# Time Tracking & Timesheet

## Run locally

Apply this patch to the merged Reports & Advanced Analytics baseline (Flyway V1–V11).
Start the existing backend with your current dev configuration; Flyway adds V12 automatically.
No new environment variables, npm dependencies, mail settings or manual SQL are needed.
Build the frontend with `npm run build`, then `npm run dev`.

1. open an editable task, find **Theo dõi thời gian**, set an estimate in minutes (0 clears it).
2. Start the timer, close task details, navigate to other pages and reload. The header shows the server-owned timer and a stop button.
3. Stop the timer. Open the task again and inspect its total and history.
4. Record a past manual session and optionally edit or delete your own completed entry. Input times are Vietnam local time.
5. Open Timesheet in the workspace sidebar; change day/week/month or custom date range, project and multiple people.
6. Check the changing KPI cards, daily bars, member ranking and paginated log; export the selected daily totals to CSV.
7. Open Reports & Advanced Analytics and confirm the time analysis follows its selected date range, project and members.
8. Check Activity for estimate/timer/session changes.

## Data & access

- `task_time_estimates`: one estimate per task, minutes (0–60,000), optimistic version independent of the task version.
- `task_time_entries`: user, project, task, server timestamps, source TIMER/MANUAL, private note (240 characters), optimistic version.
- PostgreSQL partial unique index guarantees at most one open timer per account; account-scoped transaction advisory locks serialize write operations and check overlapping periods across all projects. Adjacent intervals are permitted.
- Server timestamps are TIMESTAMPTZ; reporting days and the manual-entry UI use Asia/Ho_Chi_Minh (UTC+7). A completed session crossing midnight is split into daily buckets; a report includes only the part in its date range.
- Task readers see completed durations from visible tasks. The user who logged a session is not necessarily the current assignee. Session notes are never exposed to other users (including workspace administrators) or put in the audit trail.
- Existing TaskAccess editor + writable-project rules govern starts, manual entries, estimate edits, and completed-entry changes. A user can only edit/delete their own entries. A user can always stop their own running timer after archive or access revocation; task metadata is suppressed when no longer visible.
- Timer survives refresh and logout; there is no automatic stop. Forgetting a timer means it continues until the user stops it. A recorded timer may exceed 24 hours; a manually created or changed interval may not exceed 24 hours or be in the future.
- Workspace reports follow existing visible-project scope. They include completed sessions on tasks not soft-deleted, including archived projects; no active timers in totals. Removed contributors may still appear if they logged time in the selected period on visible tasks.
- Estimates in reports are the **current** estimated minutes of all non-deleted tasks in scope, grouped by current assignee (including unassigned). They are not historical estimates tied to date filtering. Actuals are grouped by the person who logged time. Neither value alone measures individual productivity.
- Reports permit up to 90 calendar days per request. Task history shows the latest 30 sessions, workspace log is paginated (30 per UI page). Totals are computed by SQL across scope; CSV exports daily aggregates for **all** selected days/projects/people, not only the visible page. Durations are rounded down to whole seconds at the aggregation boundary.
- Timesheet's member picker includes current project members and historical contributors in range. Estimates for unassigned tasks are included with the all-members selection. Reports' own unassigned filter can select them explicitly.
- Project revision triggers integrate time changes with existing collaboration polling. The global active timer query also refetches periodically (30s), so cross-workspace activity is eventually reflected even if a workspace membership change prevents access.
- Per-second clock ticks are local to the displayed clock components; there is no per-second API request, and charts use CSS transitions and current dashboard glass quality, including reduced motion.

## Endpoints

All endpoints are authenticated under `/api/v1`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /time/active | Current user's timer and server clock |
| POST | /tasks/{taskId}/timer/start | Start timer |
| POST | /time/stop/{entryId} | Stop own active timer |
| GET | /tasks/{taskId}/time | Estimate, completed totals, recent history, edit flag |
| PUT | /tasks/{taskId}/time-estimate | Update estimate with version |
| POST | /tasks/{taskId}/time-entries | Record manual session |
| PUT | /tasks/{taskId}/time-entries/{entryId} | Edit own completed entry with version |
| DELETE | /tasks/{taskId}/time-entries/{entryId}?version=... | Delete own completed entry |
| GET | /workspaces/{id}/time-summary?from=...&to=... | Aggregated day/project/person and current estimates |
| GET | /workspaces/{id}/timesheet?from=...&to=...&projectId=...&memberIds=...&page=...&size=... | Filtered log, zero-based pagination |

Create/edit JSON uses startedAt, endedAt (ISO instant), optional note and version (required for edit). Both summary and log use inclusive Vietnam local dates.

## Regression tests

- `backend/scripts/test-time-tracking.py`: DEV only; creates users and workspaces. Use a disposable local PostgreSQL database and the same test mail inbox/configuration as test-memberships.py. Never run it on the production database.
- `frontend/tests/time-tracking.spec.mjs`: mocked API browser tests for versioned estimates, timer persistence, another-task blocking, manual record/edit/delete, time conversion, member filtering, chart updates, export, mobile and read-only controls.
- `frontend/tests/reports.spec.mjs`, `frontend/tests/organization.spec.mjs` include new endpoint fixtures for regression checks.
