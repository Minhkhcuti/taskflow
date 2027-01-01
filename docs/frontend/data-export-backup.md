# Export CSV, Excel and workspace backup

Sidebar → Xuất dữ liệu. All export endpoints require JWT. Task exports are scoped
to visible projects (workspace owner/admin can access all projects; members
only their project memberships). Archived projects can be exported read-only.
Filter by project, status, priority or accent-insensitive title. Deleted tasks
are excluded. CSV is UTF-8 with BOM, quoted fields, and formula-injection
defense. XLSX is a genuine OOXML workbook with inline text cells, frozen header
and autofilter. Text cells preserve identifiers and prevent formula execution.
Timestamps in the spreadsheet are in Asia/Ho_Chi_Minh; dates are ISO text.

## Logical workspace backup

Only the workspace OWNER can download the ZIP (including archived workspaces).
One repeatable-read transaction captures 23 datasets: workspace, projects,
membership, tasks including recoverable trash and purge tombstones, comments,
attachment metadata, labels, subtasks, time entries, dependencies, milestones,
custom field definitions/values, templates, automation, recurrence and activity.
Select "Kèm nội dung tệp đính kèm" to also include attachment bytes.
Use manifest.json and data/attachments.json to identify attachments/<id>.bin.
No password hashes, OTPs, Google credentials, sessions, private notifications,
user accounts, invitations, avatars, or other workspaces are included.

This is a **logical data export**, not a complete database image and not an
automated import/restore package. Keep it private: it includes business content
and historical information. No data is changed; no schema migration is needed.
Limits: 20,000 spreadsheet tasks, 100,000 rows per backup dataset, 48 MiB
uncompressed content per output, 2 concurrent generators per backend process;
large exports fail explicitly without partial files. Backup without attachment
bytes if the selected files exceed the limit. For larger/full recovery use the
operator backup below.

## Full PostgreSQL backup (operator, Windows)

Install the PostgreSQL command-line tools (matching PostgreSQL major version).
Run from the repository root, substituting the actual DB name and owner account.
The command prompts for its password and never stores it in the repo.

```powershell
.\backend\scripts\backup-postgres.ps1 -Database taskflow_dev -Username postgres
```

If PostgreSQL bin is not on PATH, pass `-PgBin "C:\Program Files\PostgreSQL\17\bin"`
(adjust actual version). Default output is %USERPROFILE%\TaskFlowBackups. Custom
dump format, verifies archive catalog using pg_restore --list, writes SHA-256.
Keep backups private/encrypted at rest and outside Git; full database dumps
contain authentication records. A catalog check is not a full restore test.
Restore tests should use a **new empty disposable database**, never overwrite
the running TaskFlow database. Use pg_restore with appropriate owner permissions
and compatible PostgreSQL version. Separately protect secrets/configuration and
database roles: pg_dump does not export cluster-wide roles or external config.

## Tests

- Backend: `python backend/scripts/test-exports.py` (DEV, Mailpit test setup).
- Java format tests: `backend\mvnw.cmd -f backend\pom.xml -Dtest=ExportFormatsTest test`.
- Frontend: `npx playwright test tests/data-exports.spec.mjs` (Vite running).

## System Admin exports

Available from all six administration sections and the analytics chart: overview,
accounts, workspaces, projects, admin audit, health and daily analytics. Each
supports genuine XLSX and CSV. List exports reuse the existing query, include all
matching rows (not just the active page), and use the selected search/filter.
Analytics preserves the selected 7/30/90-day range and exports daily values.
Only enabled System Admin accounts can access these endpoints, which use an
allowlist of the same fields as the corresponding administration views; no
password hashes, credentials, OTPs, tokens, attachment bytes, task contents or
private workspace backup data are exported. Account emails and administrative
history may be sensitive. Limit 20,000 rows and 48 MiB uncompressed per export.
No new migration is required.

The operator backup script also searches standard Windows PostgreSQL installation
directories if tools are missing from PATH. If multiple clients are found,
choose the matching directory with -PgBin; if no tools are installed, install
the PostgreSQL command-line tools. The admin website does not run pg_dump or
download an unrestricted database backup.
