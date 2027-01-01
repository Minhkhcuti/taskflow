# Workflow Automation (V14)

Open a project → **Tự động hóa**. Workspace OWNER/ADMIN can configure at most 30 non-deleted rules per project while both project and workspace are active. Other project readers see rules and history only. Each rule is one trigger, two optional AND filters (status/priority), and one action.

| Trigger | Event |
| --- | --- |
| TASK_CREATED | A new task is committed |
| STATUS_CHANGED | Any actual status transition, including Kanban |
| DUE_SOON | Unfinished task due today or tomorrow (Vietnam) |
| OVERDUE | Unfinished task due in the previous 30 days (Vietnam) |
| DEPENDENCY_READY | Completing the last unfinished prerequisite of a task |
| MILESTONE_COMPLETED | Completing the last unfinished linked task of a milestone |

Actions: assign an active explicit project member; set priority; notify an explicit active project member or current assignee. No arbitrary scripts, external webhooks, automatic status transitions or email. No replay for existing historical events except due scans. Links removed or reassigned do not produce dependency/milestone completion events. A reopened milestone can complete again. A due rule runs at most once per rule, task and due date; editing the rule does not reset deduplication.

## Safety and delivery

V14 creates rules, durable execution history and task event trigger; V1–V13 remain unchanged. Task events are inserted in the same database transaction, so rollbacks cannot enqueue phantom events. Scheduler scans at most 200 due events and processes up to 100 pending events per tick (default 10 seconds, configurable `taskflow.automation.delay-ms`). Each action and final execution state commit atomically. Concurrent workers coordinate through the existing workspace/project lock and event row lock. Rules use optimistic versions. A changed/disabled/deleted rule skips its queued events; rule deletion retains the execution ledger. Actions revalidate the last rule editor's current project-admin permission, active account, current task state, active membership of recipients and archive status. Assignment/priority updates increment task version, use existing audit and collaboration triggers. Notification center receives a dedicated AUTOMATION kind. Automation actions do not change status, preventing recursive chains. Failed runs remain visible (no automatic retry); history is retained without automatic pruning. Review storage retention before production.

## API

- GET /api/v1/projects/{pid}/automation?before={runId} (30 runs per page)
- POST /api/v1/projects/{pid}/automation
- PUT /api/v1/projects/{pid}/automation/{id} (version required)
- DELETE /api/v1/projects/{pid}/automation/{id}?version={version}

Fields: name, trigger, conditionStatus, conditionPriority, action, targetUserId, targetPriority, enabled, version (update). Null condition means all. Null notification recipient means current assignee.

## Verification

Run the existing backend and frontend startup scripts. Migration V14 applies automatically. In a development database only, run `python scripts/test-automation.py` from backend (creates test accounts/projects). Frontend: `npm run build`, `npx playwright test tests/automation.spec.mjs` with project browser configuration.
