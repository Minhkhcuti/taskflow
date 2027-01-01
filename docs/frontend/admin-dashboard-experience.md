# Admin dashboard experience

The admin portal reuses dashboardShell, workspaceAtmosphere and SidebarGlass including the shared sidebar preference, light/dark theme and graphics-quality controls. It retains all existing management screens and access checks. Mobile and tablet navigation uses an accessible dialog.

Overview has an interactive distribution chart (accounts, workspaces, tasks), status progress, and a selectable creation-count chart. GET /api/v1/admin/analytics?days=7|30|90 returns aggregate daily buckets in Vietnam local time (including zero-count days). The 90-day view groups up to seven days per column. Task counts exclude currently soft-deleted tasks; the current day can be incomplete. This is a creation-count chart, not historical snapshots of active users or task completion rates. No database migration is required.

Run the frontend build and `npx playwright test tests/admin-experience.spec.mjs` with Vite on port 5173. For actual auth/API verification in a disposable development database, run the existing extended `backend/scripts/test-admin.py` with the local admin credentials and mail test service.
