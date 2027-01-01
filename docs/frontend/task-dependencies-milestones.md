# Task dependencies & milestones

## Local installation

Apply the patch on the merged Time Tracking & Timesheet baseline (V1–V12).
Restart the existing backend using its current configuration. Flyway installs V13
automatically; no manual DBeaver statements, credentials or npm packages are needed.
Run `npm run build` and `npm run dev` in frontend.

## Dependencies

- A Finish-to-Start link means the dependent task needs its prerequisite to reach DONE.
  In task details, **Cần hoàn thành trước** lists prerequisites, and **Việc phụ thuộc
  vào công việc này** lists successors. Add a same-project task by name or ID.
- Project-scoped write locks serialize dependency mutations with task status mutations.
  A recursive reachability query rejects direct and indirect cycles, including concurrent
  inverse links. Composite foreign keys prevent cross-project references.
- A task with an unfinished prerequisite cannot transition into IN_PROGRESS,
  IN_REVIEW or DONE through quick status, full edit or Kanban movement. Same-status
  edits and reorder, moving back to TODO/BACKLOG, comments and time logging remain
  available. Existing tasks are not automatically moved when a prerequisite is reopened
  or a dependency is added; a badge identifies the new condition and future forward
  transitions are checked. Dependencies are direct, not a transitive automatic status cascade.
- The user editing the **dependent** task may add/remove its prerequisites;
  a reader can open related tasks but cannot change them. No new system-admin bypass.
- Removing a link does not delete a task. Soft-deleting a task removes all its
  incoming/outgoing links and milestone association in the same transaction.
- Schedule warning is advisory: a prerequisite's due date later than the successor's
  start date is an overlap. Same-day handoff is allowed. Dates are not automatically shifted.
- Up to 50 prerequisites per task and 5,000 links per project. The selector displays
  at most 50 matching candidates; search by title or ID to narrow the list.
- The project planning view displays all live task metadata and links within the
  authorized project; the dependency list is paginated (25), and Gantt renders links
  only when both scheduled task bars appear on the current page and date range.
  Hidden/unscheduled links are still accessible in the planning view. Gantt arrows
  can be toggled to reduce visual clutter.

## Milestones

- Workspace OWNER/ADMIN may manage up to 100 milestones per writable project.
  Each has title, optional description and date. Other project readers can see them.
- Task editors assign/remove a single milestone for their own editable task.
  Assignment uses the expected existing milestone ID to detect stale updates.
- Milestone updates and deletes use optimistic version. Removing a milestone
  unlinks its tasks; no tasks are deleted.
- Progress is calculated from current, non-deleted linked tasks: done / total.
  A milestone is complete only if it has at least one linked task and all are DONE.
  An empty milestone remains open. An incomplete milestone whose due date is
  before today is overdue. Today is derived in Asia/Ho_Chi_Minh.
- Milestones are displayed in the project **Cột mốc** tab and as diamond markers
  on the Gantt date header. The page includes milestone filters, progress, linked task
  navigation, dependency search and blocked/schedule overlap filters.
- No automatically rescheduled dates, critical path calculation, milestone approval
  workflow or automatic notifications are added in this sprint.

## API

All endpoints are JWT authenticated, using the same ProjectAccess and TaskAccess policy.

| Method | Route | Description |
| --- | --- | --- |
| GET | /projects/{id}/planning | Live tasks (minimal metadata), dependency edges, milestones, canManage, Vietnam today |
| PUT | /tasks/{id}/dependencies/{predecessor} | Add prerequisite (idempotent) |
| DELETE | /tasks/{id}/dependencies/{predecessor} | Remove prerequisite (idempotent for existing visible tasks) |
| POST | /projects/{id}/milestones | Create milestone (title, description, dueDate) |
| PUT | /projects/{id}/milestones/{mid} | Edit milestone (title, description, dueDate, version) |
| DELETE | /projects/{id}/milestones/{mid}?version=... | Delete milestone, retaining tasks |
| PUT | /tasks/{id}/milestone | Assign or clear (expectedId, milestoneId; nullable) |

V13 creates task_dependencies, project_milestones, task_milestone_links,
indexes, constraints, project revision triggers and a soft-delete cleanup trigger.
Changes use transaction-local audit identity and existing collaboration revision
polling. No independent websocket connection or external service.

## Smoke test

1. Create two tasks A/B in one project. Set B's prerequisite to A.
2. Attempt B -> IN_PROGRESS and DONE (blocked). Attempt A -> B (cycle rejected).
3. Finish A, then move B to IN_PROGRESS. Check badge and Activity.
4. Create a milestone as project workspace admin. Assign A and B from task details.
5. Finish B; progress becomes 100%. Reopen a task; progress decreases.
6. Schedule A and B and view Gantt; dependency arrows and milestone diamond appear.
7. Delete milestone; tasks remain. Delete prerequisite; successor is no longer blocked.
8. Confirm a regular reader cannot edit others' links or create milestones.

`backend/scripts/test-planning.py` creates disposable dev accounts/workspaces
and exercises actual API permissions, guard, cycle/concurrency, audit and cleanup.
Do not run it on production. `frontend/tests/planning.spec.mjs` tests UI with
mocked responses, including existing time tracking, organization and schedule regression.
