# Dashboard & App Shell

This revision is built on the existing TaskFlow React application, after the
Liquid Glass V4 authentication patch. No libraries or backend changes are
needed. Existing auth screens and the separate system administration portal
retain their own styling.

## Visual direction

Quiet slate and mineral-teal workspace surfaces, restrained frosted header,
typography and spacing hierarchy, a single connected statistic strip,
and one progress visualization driven by actual workspace data. Navigation
and application dialogs share the same tokens in light and dark mode.
On narrow viewports the desktop sidebar becomes the existing modal menu;
the metric strip becomes a 2-by-2 grid and the content stacks.

Design review informed by
[Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop)
and [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill).
These principles were applied manually; no external skill code or visual
assets are bundled. Use reduced-motion/transparency settings as appropriate.

## Interactions and scope

- Collapse the desktop sidebar; this preference persists in this browser.
- Star/unstar an active project to move it to the top of the sidebar. Pins are
  stored locally per account and workspace, not shared with the team.
- Open the workspace picker and filter by name with or without Vietnamese
  marks. Workspace navigation remains subject to the existing authenticated API.
- Ctrl+K / Cmd+K opens the palette. Typing searches destination names, supports
  Vietnamese without accents and ranks exact/phrase matches first. Arrow
  keys select, Enter opens, Esc dismisses. It searches available navigation
  destinations, workspaces and the current workspace's visible projects, not
  every task in the database. Create-project actions remain owner/admin-only
  and are unavailable in archived workspaces.
- The main dashboard shows personal open tasks, active visible projects, total
  completed visible tasks and overdue active-project tasks (including tasks
  assigned to other people). These scopes follow the backend dashboard
  response; charts do not generate invented historical trends.
- Personal work tabs show pending, due today, or overdue assigned tasks and
  carry their filter into the full task list with a URL parameter. Clicking
  an item opens the existing task detail URL. The today filter uses local
  calendar dates; server overdue calculations use UTC, as previously.
  Work-list searches filter loaded task pages; use Load more when available.
- Refresh invalidates the existing authenticated query cache.
- Existing workspace/project permissions, invitations, task operations and
  authentication routes are unchanged.

## Verification

From frontend:
```powershell
npm ci
npm run build
npm run dev
```

In a second frontend terminal:
```powershell
npm run test:e2e -- tests/dashboard.spec.mjs tests/auth-obsidian.spec.mjs tests/otp-ui.spec.mjs tests/password-recovery.spec.mjs
```

The tests use mocked API responses shaped according to the current backend
contracts. Perform a local end-to-end smoke check with your Spring Boot /
PostgreSQL instance before merging. The old live workflow and admin tests
require a configured development database and mail transport.
