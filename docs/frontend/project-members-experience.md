# Project membership & assignment experience

- The Kanban/list header shows the actual project member count, not workspace size.
- Workspace OWNER/ADMIN can add existing workspace members without leaving the board,
  including from create-task and assignment forms. When exactly one person is added
  successfully, that person becomes the selected assignee; the task is still saved
  explicitly. Members cannot use the add/assignment controls.
- The searchable member picker matches Vietnamese names with or without accents.
  It displays initials and workspace roles, and supports keyboard Tab, Enter and Escape.
- Creating a project can optionally add multiple members. The project creation and
  membership calls are separate transactions. If a member add fails, retry failed
  entries or open the already-created project. The UI never creates a duplicate
  project simply to retry membership.
- Workspace invitations still use the separate existing Team flow. Adding someone
  to a project does not invite someone outside the workspace or change roles.
- Existing endpoints: GET /workspaces/{id}/members, GET/POST /projects/{id}/members,
  POST /workspaces/{id}/projects, POST /projects/{id}/tasks, PUT /tasks/{id}/assignee.
  Backend authorization, FK constraints, single-assignee model and archived-project
  protections remain unchanged. No Flyway migration needed.

## Verify

With the frontend dev server running: `npx playwright test tests/project-members.spec.mjs`
uses mocked API responses and does not register accounts or write to PostgreSQL.
For real integration, add a second workspace member to a project from the board,
assign a task to them, refresh, and check with a MEMBER account that assignment
and adding controls are not offered. Verify a project archive remains read-only.
