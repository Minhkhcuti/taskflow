# Custom fields and project templates

Flyway V15 creates project-scoped custom field definitions, versioned values and workspace-private template snapshots. Composite foreign keys prevent cross-project references. The existing workspace → project write locks serialize writes; custom field operations use the existing TaskAccess permission rules. Only workspace owners/admins manage definitions or templates; project members read definitions and edit values only on tasks they can edit. Archived projects/workspaces remain read-only.

Use **Tùy chỉnh → Trường tùy chỉnh** to create, rename or delete up to 20 fields per project. Types: text, decimal (up to 12 integer and 6 fractional digits), date, single select (2–20 options), checkbox (unset/yes/no). Fields are optional; type and options are immutable after creation to avoid invalidating stored values. Deleting a definition deletes its values. Each task value has an independent optimistic version, including cleared values. Audit records field changes without storing raw values; collaboration revisions refresh clients.

Use **Tùy chỉnh → Mẫu dự án** to save an immutable snapshot. Choose it in **Tạo dự án**; name and description remain editable. Snapshot includes up to 100 non-deleted tasks, 1,000 checklist items, labels, label assignments and custom field definitions. All cloned tasks are TODO, unassigned and undated; checklist items are unchecked. Custom values, members, attachments, comments, dependency links, milestones, time entries, automation, and old history are intentionally excluded. Templates can be deleted without affecting existing projects. Limit: 30 templates per workspace. Creation and cloning are one transaction; the creator becomes a project member through the existing project service. No cross-workspace sharing.

## Test
- `npm run build` and `npx playwright test tests/customization.spec.mjs` with Vite running.
- Backend: `python scripts/test-customization.py` against a disposable development database with Mailpit (creates test accounts, tasks, workspaces).
- Restart Spring Boot to run V15 automatically; do not manually change migration history.
