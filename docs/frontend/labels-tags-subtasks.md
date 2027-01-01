# Labels, Tags & Subtasks

Project labels (tags) are a shared project-specific dictionary. Owner/Admin can create, rename, recolor and delete up to 50 labels; members may view the dictionary. Labels have eight fixed color tokens, normalized case/accent-insensitive uniqueness, and optimistic versions. Deleting a label unlinks it from every task in the project.

Open **Nhãn** in a project header to manage labels. In task details, **Chọn nhãn** adds/removes up to 12 labels. The **Công việc con** checklist accepts up to 100 one-level items per task; create, edit, mark complete and delete. Progress is separate from the parent task status and does not automatically move cards. Checklists do not have separate assignees/dates or nested children. Existing task-edit rights and archive rules apply. Board and list show labels/checklist progress; the label filter works on board, schedule and paginated list. Global search matches task label names and checklist titles. Search results open the parent task.

## API
- GET /projects/{id}/organization: labels, per-task label IDs and progress, canManage
- POST /projects/{id}/labels: name, color
- PUT /projects/{id}/labels/{labelId}: name, color, version
- DELETE /projects/{id}/labels/{labelId}?version=...
- GET /tasks/{id}/organization: labels, labelIds, subtasks, canEdit
- PUT or DELETE /tasks/{id}/labels/{labelId}: idempotent assignment/removal
- POST /tasks/{id}/subtasks: title
- PUT /tasks/{id}/subtasks/{subtaskId}: title, done, version
- DELETE /tasks/{id}/subtasks/{subtaskId}?version=...
- GET /projects/{id}/tasks?labelId=...: optional label filter

V10 adds three tables and a composite task key. Foreign keys forbid cross-project assignment. Soft-deleted tasks and their metadata are not returned; label deletion cascades links. Subtask/label version checks prevent stale overwrites without interfering with parent task version. The existing workspace-then-project lock order is reused. Audit and collaboration changes commit in the same transaction; label deletion is logged once at project level. No new npm/Maven dependencies.

## Verification
Restart backend to apply V10. Run `npm run build`. In a disposable dev DB with local Mailpit, run `python backend/scripts/test-organization.py`. For browser tests, run frontend at localhost:5173 and `npx playwright test tests/organization.spec.mjs`. The API test creates accounts and sample data.
